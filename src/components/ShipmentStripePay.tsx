"use client";

import { useState } from "react";
import { PaymentElement, Elements, useElements, useStripe } from "@stripe/react-stripe-js";
import { loadStripe } from "@stripe/stripe-js";

const pk = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
const stripePromise = pk ? loadStripe(pk) : null;

function Inner({ shipmentId }: { shipmentId: string }) {
  const stripe = useStripe();
  const elements = useElements();
  const [msg, setMsg] = useState<string | null>(null);

  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!stripe || !elements) return;
        setMsg(null);
        const { error } = await stripe.confirmPayment({
          elements,
          confirmParams: {
            return_url: `${window.location.origin}/seller/shipments/${shipmentId}`,
          },
        });
        if (error) setMsg(error.message ?? "Payment error");
      }}
    >
      <PaymentElement />
      {msg ? <p className="text-sm text-red-600">{msg}</p> : null}
      <button
        type="submit"
        className="rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500"
      >
        Pay and create label
      </button>
    </form>
  );
}

export function ShipmentStripePay({
  clientSecret,
  shipmentId,
}: {
  clientSecret: string;
  shipmentId: string;
}) {
  if (!stripePromise) {
    return <p className="text-sm text-red-600">Missing NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY</p>;
  }
  return (
    <Elements stripe={stripePromise} options={{ clientSecret }}>
      <Inner shipmentId={shipmentId} />
    </Elements>
  );
}
