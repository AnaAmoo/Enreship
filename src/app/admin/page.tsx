import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth-context";
import { prisma } from "@/lib/prisma";
import { formatMinor } from "@/lib/money";
import type { FeeSplitKey, HandlingPctMap } from "@/lib/pricing";
import {
  adminRunUnusedLabels,
  adminRunWeeklyInvoices,
  adminRunWeeklyPayout,
  adminUpdateSettingsAction,
  adminUpdateHandlingPctAction,
} from "@/actions/admin";

const STATUS_COLORS: Record<string, string> = {
  DRAFT: "bg-zinc-100 text-zinc-700",
  PENDING_PAYMENT: "bg-yellow-100 text-yellow-800",
  PAID: "bg-blue-100 text-blue-800",
  LABEL_CREATED: "bg-indigo-100 text-indigo-800",
  FAILED: "bg-red-100 text-red-800",
  CANCELLED: "bg-orange-100 text-orange-800",
  COMPLETED: "bg-green-100 text-green-800",
};

const ROLE_COLORS: Record<string, string> = {
  ADMIN: "bg-purple-100 text-purple-800",
  DEPO_OWNER: "bg-blue-100 text-blue-800",
  SELLER: "bg-green-100 text-green-800",
};

const FEE_KEYS: { key: FeeSplitKey; label: string; defaultPct: number }[] = [
  { key: "baseCarrier",    label: "Base carrier cost",  defaultPct: 0   },
  { key: "platformMarkup", label: "Platform markup",    defaultPct: 0   },
  { key: "perUnit",        label: "Per unit handling",  defaultPct: 100 },
  { key: "prep",           label: "Product prep",       defaultPct: 100 },
  { key: "box",            label: "Box fee",            defaultPct: 100 },
  { key: "pallet",         label: "Pallet fee",         defaultPct: 100 },
  { key: "manual",         label: "Manual fee",         defaultPct: 100 },
];

export default async function AdminPage() {
  const user = await getSessionUser();
  if (!user) redirect("/");
  if (user.role !== "ADMIN") redirect("/");

  const [
    users,
    shipmentGroups,
    recentShipments,
    payoutBatches,
    payoutTotal,
    settings,
  ] = await Promise.all([
    prisma.user.findMany({ orderBy: { createdAt: "desc" } }),
    prisma.shipment.groupBy({ by: ["status"], _count: { id: true } }),
    prisma.shipment.findMany({
      take: 15,
      orderBy: { createdAt: "desc" },
      include: {
        depo: { select: { name: true } },
        sellerProfile: { include: { user: { select: { email: true } } } },
      },
    }),
    prisma.payoutBatch.findMany({
      take: 10,
      orderBy: { createdAt: "desc" },
      include: { depo: { select: { name: true } } },
    }),
    prisma.payoutBatch.aggregate({ _sum: { amountMinor: true } }),
    prisma.systemSettings.findUnique({ where: { id: 1 } }),
  ]);

  const totalShipments = shipmentGroups.reduce((s, g) => s + g._count.id, 0);
  const handlingPct = (settings?.handlingDepoPctByFeeKey ?? {}) as HandlingPctMap;
  const totalPayoutMinor = payoutTotal._sum.amountMinor ?? 0;
  const completedCount = shipmentGroups.find((g) => g.status === "COMPLETED")?._count.id ?? 0;

  const sellerCount  = users.filter((u) => u.role === "SELLER").length;
  const depoCount    = users.filter((u) => u.role === "DEPO_OWNER").length;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <Link href="/" className="text-sm text-blue-700 underline">
          ← Home
        </Link>
        <h1 className="mt-2 text-2xl font-semibold">Admin Dashboard</h1>
        <p className="text-sm text-zinc-500">System overview, controls, and settings</p>
      </div>

      {/* Stats Row */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <StatCard
          label="Total Users"
          value={users.length}
          sub={`${sellerCount} sellers · ${depoCount} depos`}
        />
        <StatCard
          label="Shipments"
          value={totalShipments}
          sub={`${completedCount} completed`}
        />
        <StatCard
          label="Total Payouts"
          value={formatMinor(totalPayoutMinor)}
          sub={`${payoutBatches.length} batches`}
        />
        <StatCard
          label="Unused Label Days"
          value={settings?.unusedLabelDays ?? 14}
          sub="threshold for auto-refund"
        />
      </div>

      {/* Shipment Status Breakdown */}
      <section className="rounded border border-zinc-200 bg-white p-4">
        <h2 className="mb-3 text-base font-semibold text-zinc-800">Shipment Status Breakdown</h2>
        <div className="flex flex-wrap gap-2">
          {shipmentGroups.map((g) => (
            <span
              key={g.status}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${STATUS_COLORS[g.status] ?? "bg-zinc-100 text-zinc-700"}`}
            >
              {g.status}
              <span className="font-bold">{g._count.id}</span>
            </span>
          ))}
          {shipmentGroups.length === 0 && (
            <p className="text-sm text-zinc-400">No shipments yet.</p>
          )}
        </div>
      </section>

      {/* Pricing */}
      <section className="rounded border border-zinc-200 bg-white p-4">
        <h2 className="mb-4 text-base font-semibold text-zinc-800">Pricing</h2>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/admin/pricing/platform-markup"
            className="inline-flex items-center gap-2 rounded border border-zinc-200 bg-zinc-50 px-4 py-2.5 text-sm font-medium text-zinc-800 hover:bg-zinc-100"
          >
            <span className="text-base">🏷</span>
            Platform Markup
          </Link>
        </div>
      </section>

      {/* System Controls */}
      <section className="rounded border border-zinc-200 bg-white p-4">
        <h2 className="mb-4 text-base font-semibold text-zinc-800">System Controls</h2>
        <p className="mb-4 text-sm text-zinc-500">
          Manual triggers run the same services as scheduled cron jobs.
        </p>
        <div className="grid gap-4 sm:grid-cols-3">
          <CronCard
            title="Unused Label Refunds"
            description="Marks stale unused labels cancelled and credits seller wallets."
            action={adminRunUnusedLabels}
          />
          <CronCard
            title="Weekly Depo Payouts"
            description="Aggregates completed shipments and Stripe-transfers to depo connected accounts."
            action={adminRunWeeklyPayout}
          />
          <CronCard
            title="Weekly Invoices"
            description="Creates invoice statements for the last 7 days (rolling window)."
            action={adminRunWeeklyInvoices}
          />
        </div>
      </section>

      {/* Settings */}
      <section className="rounded border border-zinc-200 bg-white p-4">
        <h2 className="mb-4 text-base font-semibold text-zinc-800">Settings</h2>
        <div className="grid gap-8 sm:grid-cols-2">

          {/* Unused label threshold */}
          <div>
            <h3 className="mb-1 text-sm font-medium text-zinc-800">Unused Label Threshold</h3>
            <p className="mb-3 text-xs text-zinc-500">
              Labels not marked used after this many days are automatically refunded to the seller&apos;s wallet.
            </p>
            <form action={adminUpdateSettingsAction} className="flex items-end gap-3">
              <label className="text-sm">
                <span className="block font-medium text-zinc-700">Days</span>
                <input
                  name="unusedLabelDays"
                  type="number"
                  min={1}
                  defaultValue={settings?.unusedLabelDays ?? 14}
                  className="mt-1 w-24 rounded border border-zinc-300 px-2 py-1 text-sm"
                />
              </label>
              <button
                className="rounded bg-zinc-900 px-3 py-2 text-sm text-white hover:bg-zinc-700"
                type="submit"
              >
                Save
              </button>
            </form>
          </div>

          {/* Handling split percentages */}
          <div>
            <h3 className="mb-1 text-sm font-medium text-zinc-800">Depo Handling Split (%)</h3>
            <p className="mb-3 text-xs text-zinc-500">
              % of each fee component paid to the depo. Platform keeps the remainder.
            </p>
            <form action={adminUpdateHandlingPctAction} className="space-y-2">
              {FEE_KEYS.map(({ key, label, defaultPct }) => {
                const current = (handlingPct[key] as number | undefined) ?? defaultPct;
                return (
                  <div key={key} className="flex items-center gap-3">
                    <label className="w-40 text-xs text-zinc-600">{label}</label>
                    <input
                      name={`pct_${key}`}
                      type="number"
                      min={0}
                      max={100}
                      defaultValue={current}
                      className="w-20 rounded border border-zinc-300 px-2 py-1 text-sm"
                    />
                    <span className="text-xs text-zinc-400">%</span>
                  </div>
                );
              })}
              <button
                className="mt-2 rounded bg-zinc-900 px-3 py-2 text-sm text-white hover:bg-zinc-700"
                type="submit"
              >
                Save splits
              </button>
            </form>
          </div>

        </div>
      </section>

      {/* Users Table */}
      <section className="rounded border border-zinc-200 bg-white p-4">
        <h2 className="mb-4 text-base font-semibold text-zinc-800">
          Users <span className="ml-1 text-sm font-normal text-zinc-400">({users.length})</span>
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-zinc-100 text-left text-xs font-semibold uppercase tracking-wider text-zinc-400">
                <th className="pb-2 pr-6">Name / Email</th>
                <th className="pb-2 pr-6">Role</th>
                <th className="pb-2">Joined</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-50">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="py-2.5 pr-6">
                    <div className="font-medium text-zinc-900">{u.name ?? "—"}</div>
                    <div className="text-xs text-zinc-400">{u.email}</div>
                  </td>
                  <td className="py-2.5 pr-6">
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${ROLE_COLORS[u.role] ?? "bg-zinc-100 text-zinc-700"}`}
                    >
                      {u.role}
                    </span>
                  </td>
                  <td className="py-2.5 text-xs text-zinc-500">
                    {u.createdAt.toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Recent Shipments */}
      <section className="rounded border border-zinc-200 bg-white p-4">
        <h2 className="mb-4 text-base font-semibold text-zinc-800">Recent Shipments</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-zinc-100 text-left text-xs font-semibold uppercase tracking-wider text-zinc-400">
                <th className="pb-2 pr-4">ID</th>
                <th className="pb-2 pr-4">Status</th>
                <th className="pb-2 pr-4">Seller</th>
                <th className="pb-2 pr-4">Depo</th>
                <th className="pb-2 pr-4">Total</th>
                <th className="pb-2">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-50">
              {recentShipments.map((s) => {
                const snap = s.pricingSnapshot as { totalMinor?: number } | null;
                return (
                  <tr key={s.id}>
                    <td className="py-2.5 pr-4 font-mono text-xs text-zinc-400">
                      …{s.id.slice(-8)}
                    </td>
                    <td className="py-2.5 pr-4">
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_COLORS[s.status] ?? "bg-zinc-100 text-zinc-700"}`}
                      >
                        {s.status}
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 text-zinc-700">
                      {s.sellerProfile.user.email}
                    </td>
                    <td className="py-2.5 pr-4 text-zinc-700">{s.depo.name}</td>
                    <td className="py-2.5 pr-4 font-medium text-zinc-900">
                      {snap?.totalMinor != null ? formatMinor(snap.totalMinor) : "—"}
                    </td>
                    <td className="py-2.5 text-xs text-zinc-500">
                      {s.createdAt.toLocaleDateString()}
                    </td>
                  </tr>
                );
              })}
              {recentShipments.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-sm text-zinc-400">
                    No shipments yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Payout Batches */}
      <section className="rounded border border-zinc-200 bg-white p-4">
        <h2 className="mb-4 text-base font-semibold text-zinc-800">
          Payout Batches{" "}
          <span className="ml-1 text-sm font-normal text-zinc-400">({payoutBatches.length})</span>
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-zinc-100 text-left text-xs font-semibold uppercase tracking-wider text-zinc-400">
                <th className="pb-2 pr-6">Depo</th>
                <th className="pb-2 pr-6">Week</th>
                <th className="pb-2 pr-6">Amount</th>
                <th className="pb-2 pr-6">Status</th>
                <th className="pb-2">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-50">
              {payoutBatches.map((p) => (
                <tr key={p.id}>
                  <td className="py-2.5 pr-6 font-medium text-zinc-800">{p.depo.name}</td>
                  <td className="py-2.5 pr-6 text-xs text-zinc-500">
                    {p.weekStart.toLocaleDateString()} – {p.weekEnd.toLocaleDateString()}
                  </td>
                  <td className="py-2.5 pr-6 font-medium text-zinc-900">
                    {formatMinor(p.amountMinor)}
                  </td>
                  <td className="py-2.5 pr-6">
                    <span className="inline-block rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800">
                      {p.status}
                    </span>
                  </td>
                  <td className="py-2.5 text-xs text-zinc-500">
                    {p.createdAt.toLocaleDateString()}
                  </td>
                </tr>
              ))}
              {payoutBatches.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-sm text-zinc-400">
                    No payout batches yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function StatCard({
  label,
  value,
  sub,
}: {
  label: string;
  value: string | number;
  sub: string;
}) {
  return (
    <div className="rounded border border-zinc-200 bg-white p-4">
      <div className="text-xs font-semibold uppercase tracking-wide text-zinc-400">{label}</div>
      <div className="mt-1 text-2xl font-bold text-zinc-900">{value}</div>
      <div className="mt-0.5 text-xs text-zinc-400">{sub}</div>
    </div>
  );
}

function CronCard({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action: () => Promise<void>;
}) {
  return (
    <div className="rounded border border-zinc-100 bg-zinc-50 p-4">
      <div className="text-sm font-semibold text-zinc-800">{title}</div>
      <p className="mt-1 text-xs text-zinc-500">{description}</p>
      <form className="mt-3" action={action}>
        <button
          className="rounded bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-700"
          type="submit"
        >
          Run now
        </button>
      </form>
    </div>
  );
}
