import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth-context";
import { prisma } from "@/lib/prisma";
import {
  adminAddStoreAction,
  adminSavePlatformMarkupRuleAction,
  adminDeletePlatformMarkupRuleAction,
} from "@/actions/admin";

export default async function PlatformMarkupPage() {
  const user = await getSessionUser();
  if (!user) redirect("/");
  if (user.role !== "ADMIN") redirect("/");

  const [depos, sellers, stores, rules] = await Promise.all([
    prisma.depo.findMany({ orderBy: { name: "asc" } }),
    prisma.sellerProfile.findMany({
      include: { user: { select: { email: true } } },
      orderBy: { id: "asc" },
    }),
    prisma.store.findMany({
      include: { sellerProfile: { include: { user: { select: { email: true } } } } },
      orderBy: { name: "asc" },
    }),
    prisma.platformMarkupRule.findMany({
      include: {
        depo: { select: { name: true } },
        sellerProfile: { include: { user: { select: { email: true } } } },
        store: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2 text-sm text-zinc-500">
          <Link href="/admin" className="text-blue-700 underline">Admin</Link>
          <span>/</span>
          <span>Pricing</span>
          <span>/</span>
          <span className="font-medium text-zinc-800">Platform Markup</span>
        </div>
        <h1 className="mt-2 text-2xl font-semibold">Platform Markup Rules</h1>
        <p className="text-sm text-zinc-500">
          Define per-depo, per-seller, or per-store platform markup percentages.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Add Markup Rule */}
        <section className="rounded border border-zinc-200 bg-white p-4">
          <h2 className="mb-4 text-base font-semibold text-zinc-800">Add Markup Rule</h2>
          <form action={adminSavePlatformMarkupRuleAction} className="space-y-4">
            {/* Depo */}
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-zinc-700">Depo</span>
              <select
                name="depoId"
                className="w-full rounded border border-zinc-300 bg-white px-2 py-1.5 text-sm"
              >
                <option value="">— Any depo —</option>
                {depos.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>

            {/* Seller */}
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-zinc-700">Seller</span>
              <select
                name="sellerProfileId"
                className="w-full rounded border border-zinc-300 bg-white px-2 py-1.5 text-sm"
              >
                <option value="">— Any seller —</option>
                {sellers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.user.email}
                  </option>
                ))}
              </select>
            </label>

            {/* Store */}
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-zinc-700">Store</span>
              <select
                name="storeId"
                className="w-full rounded border border-zinc-300 bg-white px-2 py-1.5 text-sm"
              >
                <option value="">— Any store —</option>
                {stores.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name} ({st.sellerProfile.user.email})
                  </option>
                ))}
              </select>
            </label>

            {/* Markup % */}
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-zinc-700">Markup %</span>
              <div className="flex items-center gap-2">
                <input
                  name="markupPct"
                  type="number"
                  min={0}
                  max={100}
                  step={0.01}
                  defaultValue={0}
                  required
                  className="w-28 rounded border border-zinc-300 px-2 py-1.5 text-sm"
                />
                <span className="text-sm text-zinc-500">%</span>
              </div>
            </label>

            <button
              type="submit"
              className="rounded bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700"
            >
              Save rule
            </button>
          </form>
        </section>

        {/* Add Store */}
        <section className="rounded border border-zinc-200 bg-white p-4">
          <h2 className="mb-4 text-base font-semibold text-zinc-800">Add Store</h2>
          <p className="mb-3 text-xs text-zinc-500">
            Stores belong to a seller and can be targeted by markup rules.
          </p>
          <form action={adminAddStoreAction} className="space-y-4">
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-zinc-700">Seller</span>
              <select
                name="sellerProfileId"
                required
                className="w-full rounded border border-zinc-300 bg-white px-2 py-1.5 text-sm"
              >
                <option value="">Select seller…</option>
                {sellers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.user.email}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-sm">
              <span className="mb-1 block font-medium text-zinc-700">Store name</span>
              <input
                name="name"
                type="text"
                placeholder="e.g. Amazon UK, eBay DE"
                required
                className="w-full rounded border border-zinc-300 px-2 py-1.5 text-sm"
              />
            </label>

            <button
              type="submit"
              className="rounded bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700"
            >
              Add store
            </button>
          </form>

          {stores.length > 0 && (
            <div className="mt-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-400">
                Existing stores
              </p>
              <ul className="divide-y divide-zinc-100 rounded border border-zinc-100 text-sm">
                {stores.map((st) => (
                  <li key={st.id} className="flex items-center justify-between px-3 py-1.5">
                    <span className="font-medium text-zinc-800">{st.name}</span>
                    <span className="text-xs text-zinc-400">{st.sellerProfile.user.email}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>

      {/* Existing Rules Table */}
      <section className="rounded border border-zinc-200 bg-white p-4">
        <h2 className="mb-4 text-base font-semibold text-zinc-800">
          Markup Rules{" "}
          <span className="ml-1 text-sm font-normal text-zinc-400">({rules.length})</span>
        </h2>
        {rules.length === 0 ? (
          <p className="text-sm text-zinc-400">No rules yet. Add one above.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-100 text-left text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  <th className="pb-2 pr-4">Depo</th>
                  <th className="pb-2 pr-4">Seller</th>
                  <th className="pb-2 pr-4">Store</th>
                  <th className="pb-2 pr-4">Markup %</th>
                  <th className="pb-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-50">
                {rules.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 pr-4 text-zinc-700">{r.depo?.name ?? <span className="text-zinc-400">Any</span>}</td>
                    <td className="py-2.5 pr-4 text-zinc-700">
                      {r.sellerProfile?.user.email ?? <span className="text-zinc-400">Any</span>}
                    </td>
                    <td className="py-2.5 pr-4 text-zinc-700">
                      {r.store?.name ?? <span className="text-zinc-400">Any</span>}
                    </td>
                    <td className="py-2.5 pr-4 font-semibold text-zinc-900">{r.markupPct}%</td>
                    <td className="py-2.5">
                      <form action={adminDeletePlatformMarkupRuleAction}>
                        <input type="hidden" name="id" value={r.id} />
                        <button
                          type="submit"
                          className="text-xs text-red-600 underline hover:text-red-800"
                        >
                          Delete
                        </button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
