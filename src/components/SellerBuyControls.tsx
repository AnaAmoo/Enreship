"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { buyLabelAction } from "@/actions/shipment";

export function SellerBuyControls({ shipmentId }: { shipmentId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="space-y-2">
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      <button
        type="button"
        disabled={pending}
        className="rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50"
        onClick={() => {
          setError(null);
          startTransition(async () => {
            const res = await buyLabelAction(shipmentId);
            if (!res.ok) setError(res.error);
            router.refresh();
          });
        }}
      >
        Buy label
      </button>
    </div>
  );
}
