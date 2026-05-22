import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth-context";
import { prisma } from "@/lib/prisma";
import { formatMinor } from "@/lib/money";
import {
  startConnectOnboardingAction,
  updateDepoFeesAction,
  upsertAgreementAction,
} from "@/actions/depo";

export default async function DepoPage({
  searchParams,
}: {
  searchParams: Promise<{ stripe?: string }>;
}) {
  const sp = await searchParams;
  const user = await getSessionUser();
  if (!user) redirect("/");
  if (user.role !== "DEPO_OWNER") redirect("/");

  const depo = await prisma.depo.findUnique({
    where: { ownerId: user.id },
    include: { payouts: { orderBy: { weekStart: "desc" }, take: 10 } },
  });
  if (!depo) redirect("/");

  const sellers = await prisma.sellerProfile.findMany({
    include: { user: true },
    orderBy: { id: "asc" },
  });

  return (
    <div className="space-y-8">
      {sp.stripe === "disabled" ? (
        <p className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Stripe is disabled in this environment, so Connect onboarding is skipped.
        </p>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Depo owner</h1>
          <p className="text-sm text-zinc-600">{depo.name}</p>
          <p className="text-xs text-zinc-500">
            Stripe Connect account: {depo.stripeAccountId ?? "not connected"}
          </p>
        </div>
        <div className="flex gap-2">
          <Link className="text-sm text-blue-700 underline" href="/depo/invoices">
            Invoices
          </Link>
          <Link className="text-sm text-blue-700 underline" href="/depo/connect">
            Connect onboarding
          </Link>
        </div>
      </div>

      <form action={startConnectOnboardingAction}>
        <button className="rounded bg-indigo-600 px-4 py-2 text-sm text-white" type="submit">
          Create / refresh Stripe Connect link
        </button>
      </form>

      <section className="rounded border border-zinc-200 bg-white p-4">
        <h2 className="text-lg font-medium">Default fees (minor units)</h2>
        <form action={updateDepoFeesAction} className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field label="Base carrier" name="baseCarrierMinor" defaultValue={depo.baseCarrierMinor} />
          <Field label="Platform markup" name="platformMarkupMinor" defaultValue={depo.platformMarkupMinor} />
          <Field label="Per unit" name="feePerUnitMinor" defaultValue={depo.feePerUnitMinor} />
          <Field label="Prep / product" name="feePrepPerProductMinor" defaultValue={depo.feePrepPerProductMinor} />
          <Field label="Box" name="feeBoxMinor" defaultValue={depo.feeBoxMinor} />
          <Field label="Pallet" name="feePalletMinor" defaultValue={depo.feePalletMinor} />
          <button className="sm:col-span-2 rounded bg-zinc-900 px-4 py-2 text-sm text-white" type="submit">
            Save fees
          </button>
        </form>
      </section>

      <section className="rounded border border-zinc-200 bg-white p-4">
        <h2 className="text-lg font-medium">Seller agreement overrides</h2>
        <p className="text-sm text-zinc-600">Leave a field empty to keep the merged depo default.</p>
        <form action={upsertAgreementAction} className="mt-3 space-y-3">
          <div>
            <label className="text-sm font-medium">Seller</label>
            <select name="sellerProfileId" className="mt-1 w-full rounded border border-zinc-300 px-2 py-1" required>
              {sellers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.user.email}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Per unit override" name="feePerUnitMinor" />
            <Field label="Prep override" name="feePrepPerProductMinor" />
            <Field label="Box override" name="feeBoxMinor" />
            <Field label="Pallet override" name="feePalletMinor" />
          </div>
          <button className="rounded bg-zinc-900 px-4 py-2 text-sm text-white" type="submit">
            Save agreement
          </button>
        </form>
      </section>

      <section>
        <h2 className="text-lg font-medium">Recent payout batches</h2>
        <ul className="mt-2 divide-y divide-zinc-200 rounded border border-zinc-200 bg-white text-sm">
          {depo.payouts.map((p) => (
            <li key={p.id} className="flex items-center justify-between px-3 py-2">
              <div>
                <div className="text-xs text-zinc-500">
                  {p.weekStart.toISOString().slice(0, 10)} → {p.weekEnd.toISOString().slice(0, 10)}
                </div>
                <div>{formatMinor(p.amountMinor)}</div>
              </div>
              <div className="font-mono text-xs text-zinc-500">{p.stripeTransferId ?? "—"}</div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Field({
  label,
  name,
  defaultValue,
}: {
  label: string;
  name: string;
  defaultValue?: number;
}) {
  return (
    <label className="block text-sm">
      <span className="font-medium">{label}</span>
      <input
        name={name}
        type="number"
        defaultValue={defaultValue}
        className="mt-1 w-full rounded border border-zinc-300 px-2 py-1"
      />
    </label>
  );
}
