import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth-context";
import { WalletTopUpClient } from "@/components/WalletTopUpClient";
import { isStripeDisabled } from "@/lib/stripe-mode";

export default async function SellerWalletPage() {
  const user = await getSessionUser();
  if (!user) redirect("/");
  if (user.role !== "SELLER") redirect("/");

  const demoMode = isStripeDisabled();

  return (
    <div className="space-y-4">
      <Link href="/seller" className="text-sm text-blue-700 underline">
        Back
      </Link>
      <h1 className="text-2xl font-semibold">Wallet top-up</h1>
      {demoMode ? (
        <p className="text-sm text-amber-800">
          Stripe is disabled (no keys / <code className="rounded bg-amber-100 px-1">SKIP_STRIPE</code>). Use demo
          credit below.
        </p>
      ) : (
        <p className="text-sm text-zinc-600">
          Uses Stripe test mode. After payment succeeds, webhook credits your wallet balance.
        </p>
      )}
      <WalletTopUpClient demoMode={demoMode} />
    </div>
  );
}
