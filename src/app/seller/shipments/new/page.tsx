import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth-context";
import { prisma } from "@/lib/prisma";
import { createShipmentFromWizardAction } from "@/actions/shipment";

export default async function NewShipmentPage() {
  const user = await getSessionUser();
  if (!user) redirect("/");
  if (user.role !== "SELLER") redirect("/");

  const sp = await prisma.sellerProfile.findUnique({
    where: { userId: user.id },
    include: { products: { orderBy: { name: "asc" } } },
  });
  const depos = await prisma.depo.findMany({ orderBy: { name: "asc" } });

  return (
    <div className="space-y-4">
      <Link href="/seller" className="text-sm text-blue-700 underline">
        Back
      </Link>
      <h1 className="text-2xl font-semibold">New shipment</h1>
      <form action={createShipmentFromWizardAction} className="space-y-4 rounded border border-zinc-200 bg-white p-4">
        <div>
          <label className="block text-sm font-medium">Depo</label>
          <select name="depoId" className="mt-1 w-full rounded border border-zinc-300 px-2 py-1" required>
            {depos.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <input id="pallet" name="isPallet" type="checkbox" className="h-4 w-4" />
          <label htmlFor="pallet">Pallet shipment</label>
        </div>
        <div>
          <label className="block text-sm font-medium">Manual fee (minor units / cents)</label>
          <input
            name="manualFeeMinor"
            type="number"
            min={0}
            defaultValue={0}
            className="mt-1 w-40 rounded border border-zinc-300 px-2 py-1"
          />
        </div>
        <div>
          <div className="text-sm font-medium">Products</div>
          <div className="mt-2 space-y-2">
            {(sp?.products ?? []).map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-3 text-sm">
                <div>
                  <div className="font-medium">{p.name}</div>
                  <div className="text-xs text-zinc-500">{p.sku}</div>
                </div>
                <input
                  name={`qty:${p.id}`}
                  type="number"
                  min={0}
                  defaultValue={0}
                  className="w-24 rounded border border-zinc-300 px-2 py-1"
                />
              </div>
            ))}
          </div>
        </div>
        <button type="submit" className="rounded bg-zinc-900 px-4 py-2 text-sm text-white">
          Create draft & quote
        </button>
      </form>
    </div>
  );
}
