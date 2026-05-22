import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth-context";
import { prisma } from "@/lib/prisma";

export default async function SellerInvoicesPage() {
  const user = await getSessionUser();
  if (!user) redirect("/");
  if (user.role !== "SELLER") redirect("/");

  const sp = await prisma.sellerProfile.findUnique({ where: { userId: user.id } });
  if (!sp) redirect("/");

  const invoices = await prisma.invoiceStatement.findMany({
    where: { sellerProfileId: sp.id },
    orderBy: { createdAt: "desc" },
    take: 20,
  });

  return (
    <div className="space-y-3">
      <Link href="/seller" className="text-sm text-blue-700 underline">
        Back
      </Link>
      <h1 className="text-2xl font-semibold">Invoices</h1>
      <ul className="divide-y divide-zinc-200 rounded border border-zinc-200 bg-white text-sm">
        {invoices.map((inv) => (
          <li key={inv.id} className="px-3 py-2">
            <div className="text-xs text-zinc-500">
              {inv.periodStart.toISOString().slice(0, 10)} → {inv.periodEnd.toISOString().slice(0, 10)}
            </div>
            <pre className="mt-2 max-h-48 overflow-auto rounded bg-zinc-950 p-2 text-xs text-zinc-100">
              {JSON.stringify(inv.lineItems, null, 2)}
            </pre>
          </li>
        ))}
      </ul>
    </div>
  );
}
