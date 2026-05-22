import { prisma } from "./prisma";
import { isStripeDisabled } from "./stripe-mode";
import { getStripe } from "./stripe";

export async function ensureConnectAccount(depoId: string) {
  const depo = await prisma.depo.findUniqueOrThrow({
    where: { id: depoId },
    include: { owner: true },
  });

  if (isStripeDisabled()) {
    const base = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
    return { url: `${base}/depo?stripe=disabled` };
  }

  const stripe = getStripe();

  let stripeAccountId = depo.stripeAccountId;

  if (!stripeAccountId) {
    const account = await stripe.accounts.create({
      type: "express",
      country: "US",
      email: depo.owner.email,
      capabilities: {
        transfers: { requested: true },
      },
      metadata: { depoId },
    });
    await prisma.depo.update({
      where: { id: depoId },
      data: { stripeAccountId: account.id },
    });
    stripeAccountId = account.id;
  }

  const base = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const accountLink = await stripe.accountLinks.create({
    account: stripeAccountId,
    refresh_url: `${base}/depo/connect?refresh=1`,
    return_url: `${base}/depo/connect?return=1`,
    type: "account_onboarding",
  });

  return { url: accountLink.url };
}
