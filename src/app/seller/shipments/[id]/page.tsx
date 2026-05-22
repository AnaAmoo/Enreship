import Link from "next/link";
import { redirect } from "next/navigation";
import { ShipmentStatus } from "@prisma/client";
import { getSessionUser } from "@/lib/auth-context";
import { prisma } from "@/lib/prisma";
import { computeQuoteForShipmentId } from "@/lib/shipment-purchase";
import { formatMinor } from "@/lib/money";
import { getWalletBalanceMinor } from "@/lib/wallet";
import { ShipmentStripePay } from "@/components/ShipmentStripePay";
import { SellerBuyControls } from "@/components/SellerBuyControls";
import {
  markLabelUsedFormAction,
  markShipmentCompletedFormAction,
  setForceFailLabelFormAction,
} from "@/actions/shipment";

export default async function ShipmentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getSessionUser();
  if (!user) redirect("/");

  const shipment = await prisma.shipment.findUnique({
    where: { id },
    include: { depo: true, sellerProfile: true, label: true },
  });
  if (!shipment) redirect("/seller");

  const isSeller = user.role === "SELLER" && shipment.sellerProfile.userId === user.id;
  const isAdmin = user.role === "ADMIN";
  if (!isSeller && !isAdmin) redirect("/");

  const quote = await computeQuoteForShipmentId(id);
  const balance = await getWalletBalanceMinor(shipment.sellerProfile.userId);

  return (
    <div className="space-y-6">
      <Link href="/seller" className="text-sm text-blue-700 underline">
        Back
      </Link>
      <div>
        <h1 className="text-2xl font-semibold">Shipment</h1>
        <p className="font-mono text-xs text-zinc-500">{shipment.id}</p>
        <p className="text-sm text-zinc-600">
          Status: <span className="font-medium text-zinc-900">{shipment.status}</span>
        </p>
      </div>

      {isAdmin ? (
        <form action={setForceFailLabelFormAction} className="rounded border border-amber-200 bg-amber-50 p-3 text-sm">
          <input type="hidden" name="shipmentId" value={id} />
          <label className="flex items-center gap-2">
            <input name="force" type="checkbox" defaultChecked={shipment.forceFailLabel} />
            Force label failure (demo)
          </label>
          <button className="mt-2 rounded bg-amber-900 px-3 py-1 text-white" type="submit">
            Save
          </button>
        </form>
      ) : null}

      <section className="rounded border border-zinc-200 bg-white p-4">
        <h2 className="text-lg font-medium">Live quote</h2>
        <p className="text-sm text-zinc-600">
          Wallet balance: <span className="font-medium">{formatMinor(balance)}</span>
        </p>
        <p className="mt-2 text-sm">
          Total: <span className="font-semibold">{formatMinor(quote.totalMinor)}</span> (handling to depo:{" "}
          {formatMinor(quote.handlingDepoMinor)})
        </p>
        <pre className="mt-3 max-h-80 overflow-auto rounded bg-zinc-950 p-3 text-xs text-zinc-100">
          {JSON.stringify(quote, null, 2)}
        </pre>
      </section>

      {shipment.status === ShipmentStatus.DRAFT ? (
        <section className="space-y-2">
          <h2 className="text-lg font-medium">Purchase</h2>
          <SellerBuyControls shipmentId={id} />
        </section>
      ) : null}

      {shipment.status === ShipmentStatus.PENDING_PAYMENT && shipment.stripeClientSecret ? (
        <section className="space-y-2">
          <h2 className="text-lg font-medium">Pay card portion</h2>
          <p className="text-sm text-zinc-600">
            Wallet applied: {formatMinor(shipment.walletAppliedMinor)}. Complete payment below; webhook finalizes the
            label.
          </p>
          <ShipmentStripePay clientSecret={shipment.stripeClientSecret} shipmentId={id} />
        </section>
      ) : null}

      {shipment.label?.trackingCode ? (
        <section className="rounded border border-emerald-200 bg-emerald-50 p-3 text-sm">
          Tracking: <span className="font-mono font-medium">{shipment.label.trackingCode}</span>
        </section>
      ) : null}

      {shipment.status === ShipmentStatus.LABEL_CREATED ? (
        <div className="flex flex-wrap gap-3">
          <form action={markLabelUsedFormAction}>
            <input type="hidden" name="shipmentId" value={id} />
            <button className="rounded bg-zinc-900 px-3 py-2 text-sm text-white" type="submit">
              Mark label used
            </button>
          </form>
          <form action={markShipmentCompletedFormAction}>
            <input type="hidden" name="shipmentId" value={id} />
            <button className="rounded bg-blue-700 px-3 py-2 text-sm text-white" type="submit">
              Mark completed (demo delivery)
            </button>
          </form>
        </div>
      ) : null}

      {shipment.status === ShipmentStatus.FAILED ? (
        <p className="text-sm text-red-700">This shipment failed (label error or payment). Balance was refunded.</p>
      ) : null}
    </div>
  );
}
