import { LedgerType } from "@prisma/client";
import { prisma } from "./prisma";
import { isStripeDisabled } from "./stripe-mode";
import { getStripe } from "./stripe";

export async function createWalletTopUpIntent(userId: string, amountMinor: number) {
  if (isStripeDisabled()) {
    throw new Error(
      "Stripe is disabled. Use “Demo credit” on this page to add funds without a card.",
    );
  }
  if (amountMinor < 100 || amountMinor > 500_00) {
    throw new Error("Amount must be between $1.00 and $500.00");
  }
  const stripe = getStripe();
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });

  let customerId = user.stripeCustomerId;
  if (!customerId) {
    const c = await stripe.customers.create({
      email: user.email,
      metadata: { userId },
    });
    customerId = c.id;
    await prisma.user.update({
      where: { id: userId },
      data: { stripeCustomerId: customerId },
    });
  }

  const pi = await stripe.paymentIntents.create(
    {
      amount: amountMinor,
      currency: "usd",
      customer: customerId,
      metadata: { kind: "wallet_topup", userId },
      automatic_payment_methods: { enabled: true },
    },
    { idempotencyKey: `topup-${userId}-${amountMinor}` },
  );

  if (!pi.client_secret) throw new Error("Missing client secret");
  return { clientSecret: pi.client_secret, paymentIntentId: pi.id };
}

export async function handleWalletTopUpSucceeded(paymentIntentId: string) {
  if (isStripeDisabled()) return;
  const stripe = getStripe();
  const pi = await stripe.paymentIntents.retrieve(paymentIntentId);
  if (pi.metadata?.kind !== "wallet_topup") return;
  const userId = pi.metadata.userId;
  if (!userId) return;

  await prisma.$transaction(async (tx) => {
    const existing = await tx.walletLedgerEntry.findFirst({
      where: { stripePaymentIntentId: paymentIntentId, type: LedgerType.TOPUP },
    });
    if (existing) return;

    await tx.walletLedgerEntry.create({
      data: {
        userId,
        type: LedgerType.TOPUP,
        deltaMinor: pi.amount_received || pi.amount,
        stripePaymentIntentId: paymentIntentId,
        note: "Wallet top-up",
      },
    });
  });
}
