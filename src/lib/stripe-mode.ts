/**
 * When true, no Stripe API calls are made: card shortfall is simulated, wallet demo top-up is used,
 * Connect/payout transfers are skipped, and the webhook handler is a no-op.
 */
export function isStripeDisabled(): boolean {
  if (process.env.SKIP_STRIPE === "1" || process.env.SKIP_STRIPE === "true") {
    return true;
  }
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key || key === "sk_test_..." || key === "dummy") {
    return true;
  }
  return false;
}
