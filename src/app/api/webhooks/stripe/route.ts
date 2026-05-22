import { headers } from "next/headers";
import { NextResponse } from "next/server";
import Stripe from "stripe";
import { handlePaymentIntentFailed, handlePaymentIntentSucceeded } from "@/lib/shipment-purchase";
import { isStripeDisabled } from "@/lib/stripe-mode";
import { getStripe, getWebhookSecret } from "@/lib/stripe";

export async function POST(req: Request) {
  if (isStripeDisabled()) {
    return NextResponse.json({ received: true, skipped: "stripe_disabled" });
  }

  const body = await req.text();
  const h = await headers();
  const signature = h.get("stripe-signature");
  if (!signature) {
    return NextResponse.json({ error: "Missing signature" }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(body, signature, getWebhookSecret());
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid payload";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  if (event.type === "payment_intent.succeeded") {
    const pi = event.data.object as Stripe.PaymentIntent;
    await handlePaymentIntentSucceeded(pi.id);
  } else if (event.type === "payment_intent.payment_failed") {
    const pi = event.data.object as Stripe.PaymentIntent;
    await handlePaymentIntentFailed(pi.id);
  }

  return NextResponse.json({ received: true });
}
