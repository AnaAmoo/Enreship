"use client";

import { useState, useTransition } from "react";
import { PaymentElement, Elements, useElements, useStripe } from "@stripe/react-stripe-js";
import { loadStripe } from "@stripe/stripe-js";
import { createWalletTopUpIntentAction, demoWalletTopUpAction } from "@/actions/wallet";

const pk = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
const stripePromise = pk ? loadStripe(pk) : null;

function Inner() {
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
          confirmParams: { return_url: `${window.location.origin}/seller/wallet` },
        });
        if (error) setMsg(error.message ?? "Payment error");
      }}
    >
      <PaymentElement />
      {msg ? <p className="text-sm text-red-600">{msg}</p> : null}
      <button
        type="submit"
        className="rounded bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500"
      >
        Pay
      </button>
    </form>
  );
}

export function WalletTopUpClient({ demoMode }: { demoMode: boolean }) {
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [amount, setAmount] = useState("10");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (demoMode) {
    return (
      <div className="space-y-3 rounded border border-emerald-200 bg-emerald-50 p-4">
        <h2 className="text-sm font-semibold text-emerald-900">Demo credit</h2>
        <label className="block text-sm font-medium text-emerald-900">Amount (USD)</label>
        <input
          className="w-40 rounded border border-emerald-300 px-2 py-1"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
        {error ? <p className="text-sm text-red-600">{error}</p> : null}
        <button
          type="button"
          disabled={pending}
          className="rounded bg-emerald-700 px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
          onClick={() => {
            setError(null);
            startTransition(async () => {
              try {
                const minor = Math.round(Number(amount) * 100);
                await demoWalletTopUpAction(minor);
                window.location.reload();
              } catch (e) {
                setError(e instanceof Error ? e.message : "Failed");
              }
            });
          }}
        >
          Add demo funds
        </button>
      </div>
    );
  }

  if (!stripePromise) {
    return <p className="text-sm text-red-600">Missing NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY</p>;
  }

  if (clientSecret) {
    return (
      <Elements stripe={stripePromise} options={{ clientSecret }}>
        <Inner />
      </Elements>
    );
  }

  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium">Amount (USD)</label>
      <input
        className="w-40 rounded border border-zinc-300 px-2 py-1"
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
      />
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      <button
        type="button"
        className="rounded bg-zinc-900 px-3 py-1 text-sm text-white"
        onClick={async () => {
          setError(null);
          try {
            const minor = Math.round(Number(amount) * 100);
            const res = await createWalletTopUpIntentAction(minor);
            setClientSecret(res.clientSecret);
          } catch (e) {
            setError(e instanceof Error ? e.message : "Failed");
          }
        }}
      >
        Continue to card
      </button>
    </div>
  );
}
