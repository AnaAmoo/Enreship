import Stripe from "stripe";
import { isStripeDisabled } from "./stripe-mode";

let stripeSingleton: Stripe | null = null;

export function getStripe(): Stripe {
  if (isStripeDisabled()) {
    throw new Error("Stripe is disabled (SKIP_STRIPE or missing STRIPE_SECRET_KEY).");
  }
  if (!stripeSingleton) {
    const key = process.env.STRIPE_SECRET_KEY?.trim();
    if (!key) {
      throw new Error("Missing STRIPE_SECRET_KEY");
    }
    stripeSingleton = new Stripe(key, {
      typescript: true,
    });
  }
  return stripeSingleton;
}

export function getWebhookSecret(): string {
  if (isStripeDisabled()) {
    return "disabled";
  }
  const s = process.env.STRIPE_WEBHOOK_SECRET;
  if (!s) throw new Error("Missing STRIPE_WEBHOOK_SECRET");
  return s;
}
