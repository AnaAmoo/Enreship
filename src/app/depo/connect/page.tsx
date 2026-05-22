import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth-context";

export default async function DepoConnectPage() {
  const user = await getSessionUser();
  if (!user) redirect("/");
  if (user.role !== "DEPO_OWNER") redirect("/");

  return (
    <div className="space-y-3">
      <Link href="/depo" className="text-sm text-blue-700 underline">
        Back
      </Link>
      <h1 className="text-2xl font-semibold">Stripe Connect</h1>
      <p className="text-sm text-zinc-600">
        After Stripe redirects you back here, your depo record stores the connected account id. Weekly payout cron uses
        that destination for transfers (test mode).
      </p>
    </div>
  );
}
