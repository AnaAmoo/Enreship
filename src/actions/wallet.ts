"use server";

import { revalidatePath } from "next/cache";
import { LedgerType } from "@prisma/client";
import { getSessionUser } from "@/lib/auth-context";
import { prisma } from "@/lib/prisma";
import { isStripeDisabled } from "@/lib/stripe-mode";
import { createWalletTopUpIntent } from "@/lib/wallet-topup";

export async function createWalletTopUpIntentAction(amountMinor: number) {
  const user = await getSessionUser();
  if (!user || user.role !== "SELLER") throw new Error("Seller only");
  return createWalletTopUpIntent(user.id, amountMinor);
}

export async function demoWalletTopUpAction(amountMinor: number) {
  const user = await getSessionUser();
  if (!user || user.role !== "SELLER") throw new Error("Seller only");
  if (!isStripeDisabled()) {
    throw new Error("Demo credit is only available when Stripe is disabled.");
  }
  if (!Number.isFinite(amountMinor) || amountMinor < 1 || amountMinor > 500_00) {
    throw new Error("Enter an amount between $0.01 and $500.00");
  }

  await prisma.walletLedgerEntry.create({
    data: {
      userId: user.id,
      type: LedgerType.TOPUP,
      deltaMinor: amountMinor,
      note: "Demo wallet credit (Stripe disabled)",
    },
  });
  revalidatePath("/seller");
  revalidatePath("/seller/wallet");
}
