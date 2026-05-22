import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth-context";
import { prisma } from "@/lib/prisma";
import { getWalletBalanceMinor } from "@/lib/wallet";
import { formatMinor } from "@/lib/money";

export default async function SellerHome() {
  const user = await getSessionUser();
  if (!user) redirect("/");
  if (user.role !== "SELLER") redirect("/");

  const balance = await getWalletBalanceMinor(user.id);
  const sp = await prisma.sellerProfile.findUnique({
    where: { userId: user.id },
    include: {
      shipments: { orderBy: { createdAt: "desc" }, take: 20 },
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Seller</h1>
        <p className="text-zinc-600">
          Wallet balance: <span className="font-medium text-zinc-900">{formatMinor(balance)}</span>
        </p>
        <div className="mt-2 flex gap-3 text-sm">
          <Link className="text-blue-700 underline" href="/seller/wallet">
            Top up wallet
          </Link>
          <Link className="text-blue-700 underline" href="/seller/shipments/new">
            New shipment
          </Link>
          <Link className="text-blue-700 underline" href="/seller/invoices">
            Invoices
          </Link>
        </div>
      </div>

      <div>
        <h2 className="text-lg font-medium">Recent shipments</h2>
        <ul className="mt-2 divide-y divide-zinc-200 rounded border border-zinc-200 bg-white">
          {(sp?.shipments ?? []).map((s) => (
            <li key={s.id} className="flex items-center justify-between px-3 py-2 text-sm">
              <div>
                <div className="font-mono text-xs text-zinc-500">{s.id}</div>
                <div>{s.status}</div>
              </div>
              <Link className="text-blue-700 underline" href={`/seller/shipments/${s.id}`}>
                Open
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
