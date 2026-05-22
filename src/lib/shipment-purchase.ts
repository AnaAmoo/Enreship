import type { Prisma } from "@prisma/client";
import { LedgerType, ShipmentStatus } from "@prisma/client";
import { prisma } from "./prisma";
import {
  buildPricingQuote,
  quoteToSnapshot,
  type DepoFeeProfile,
  type ShipmentLineInput,
} from "./pricing";
import { getHandlingPctMap } from "./settings";
import { isStripeDisabled } from "./stripe-mode";
import { getStripe } from "./stripe";
import { getWalletBalanceMinor } from "./wallet";
import { handleWalletTopUpSucceeded } from "./wallet-topup";

export async function loadQuoteInputs(shipmentId: string) {
  const shipment = await prisma.shipment.findUniqueOrThrow({
    where: { id: shipmentId },
    include: {
      depo: true,
      sellerProfile: true,
      lines: { include: { product: { include: { override: true } } } },
    },
  });

  const agreement = await prisma.depoSellerAgreement.findUnique({
    where: {
      depoId_sellerProfileId: {
        depoId: shipment.depoId,
        sellerProfileId: shipment.sellerProfileId,
      },
    },
  });

  const depoProfile: DepoFeeProfile = {
    baseCarrierMinor: shipment.depo.baseCarrierMinor,
    platformMarkupMinor: shipment.depo.platformMarkupMinor,
    feePerUnitMinor: shipment.depo.feePerUnitMinor,
    feePrepPerProductMinor: shipment.depo.feePrepPerProductMinor,
    feeBoxMinor: shipment.depo.feeBoxMinor,
    feePalletMinor: shipment.depo.feePalletMinor,
  };

  const agreementOverrides = agreement
    ? {
        feePerUnitMinor: agreement.feePerUnitMinor,
        feePrepPerProductMinor: agreement.feePrepPerProductMinor,
        feeBoxMinor: agreement.feeBoxMinor,
        feePalletMinor: agreement.feePalletMinor,
      }
    : null;

  const lineInputs: ShipmentLineInput[] = shipment.lines.map((l) => ({
    productId: l.productId,
    productName: l.product.name,
    quantity: l.quantity,
    override: l.product.override
      ? {
          feePerUnitMinor: l.product.override.feePerUnitMinor,
          feePrepPerProductMinor: l.product.override.feePrepPerProductMinor,
          feeBoxMinor: l.product.override.feeBoxMinor,
          feePalletMinor: l.product.override.feePalletMinor,
        }
      : null,
  }));

  return {
    shipment,
    depoProfile,
    agreementOverrides,
    lineInputs,
    sellerUserId: shipment.sellerProfile.userId,
  };
}

export async function computeQuoteForShipmentId(shipmentId: string) {
  const { depoProfile, agreementOverrides, lineInputs, shipment } =
    await loadQuoteInputs(shipmentId);
  const handlingPct = await getHandlingPctMap();
  const quote = buildPricingQuote(depoProfile, agreementOverrides, lineInputs, {
    isPallet: shipment.isPallet,
    manualFeeMinor: shipment.manualFeeMinor,
    handlingPct,
  });
  return quote;
}

export async function refreshDraftSnapshot(shipmentId: string) {
  const quote = await computeQuoteForShipmentId(shipmentId);
  await prisma.shipment.update({
    where: { id: shipmentId },
    data: { pricingSnapshot: quoteToSnapshot(quote) as unknown as Prisma.InputJsonValue },
  });
  return quote;
}

async function ensureStripeCustomer(userId: string): Promise<string> {
  if (isStripeDisabled()) {
    return `demo_cus_${userId}`;
  }
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (user.stripeCustomerId) return user.stripeCustomerId;

  const stripe = getStripe();
  const customer = await stripe.customers.create({
    email: user.email,
    metadata: { userId },
  });

  await prisma.user.update({
    where: { id: userId },
    data: { stripeCustomerId: customer.id },
  });

  return customer.id;
}

export async function purchaseLabel(shipmentId: string): Promise<
  | { ok: true; paid: "wallet"; trackingCode: string }
  | { ok: true; paid: "stripe"; clientSecret: string }
  | { ok: false; error: string }
> {
  try {
    const { shipment, depoProfile, agreementOverrides, lineInputs, sellerUserId } =
      await loadQuoteInputs(shipmentId);
    if (shipment.status !== ShipmentStatus.DRAFT) {
      return { ok: false, error: "Shipment not in draft" };
    }

    const handlingPct = await getHandlingPctMap();
    const quote = buildPricingQuote(depoProfile, agreementOverrides, lineInputs, {
      isPallet: shipment.isPallet,
      manualFeeMinor: shipment.manualFeeMinor,
      handlingPct,
    });

    const total = quote.totalMinor;
    const balance = await getWalletBalanceMinor(sellerUserId);
    const walletApplied = Math.min(balance, total);
    const cardPart = total - walletApplied;

    if (cardPart > 0 && isStripeDisabled()) {
      return await prisma.$transaction(async (tx) => {
        const locked = await tx.shipment.findUnique({
          where: { id: shipmentId },
        });
        if (!locked || locked.status !== ShipmentStatus.DRAFT) {
          return { ok: false, error: "Shipment not in draft" };
        }

        await tx.shipment.update({
          where: { id: shipmentId },
          data: {
            pricingSnapshot: quoteToSnapshot(quote) as unknown as Prisma.InputJsonValue,
            walletAppliedMinor: walletApplied,
            stripePaymentIntentId: "demo_label_no_stripe",
            stripeClientSecret: null,
          },
        });

        if (walletApplied > 0) {
          await tx.walletLedgerEntry.create({
            data: {
              userId: sellerUserId,
              type: LedgerType.LABEL_PURCHASE,
              deltaMinor: -walletApplied,
              shipmentId,
              note: "Wallet portion (demo mode; card shortfall not charged)",
            },
          });
        }

        await tx.shipment.update({
          where: { id: shipmentId },
          data: { status: ShipmentStatus.PAID },
        });

        try {
          await createLabelInTransaction(tx, shipmentId);
        } catch (e) {
          if (walletApplied > 0) {
            await tx.walletLedgerEntry.create({
              data: {
                userId: sellerUserId,
                type: LedgerType.LABEL_REFUND,
                deltaMinor: walletApplied,
                shipmentId,
                note: "Demo refund after label failure",
              },
            });
          }
          await tx.shipment.update({
            where: { id: shipmentId },
            data: { status: ShipmentStatus.FAILED },
          });
          return { ok: false, error: e instanceof Error ? e.message : "Label failed" };
        }

        const label = await tx.label.findUnique({ where: { shipmentId } });
        return { ok: true, paid: "wallet", trackingCode: label?.trackingCode ?? "" };
      });
    }

    if (cardPart <= 0) {
      return await prisma.$transaction(async (tx) => {
        const locked = await tx.shipment.findUnique({
          where: { id: shipmentId },
        });
        if (!locked || locked.status !== ShipmentStatus.DRAFT) {
          return { ok: false, error: "Shipment not in draft" };
        }

        await tx.shipment.update({
          where: { id: shipmentId },
          data: {
            pricingSnapshot: quoteToSnapshot(quote) as unknown as Prisma.InputJsonValue,
            walletAppliedMinor: walletApplied,
          },
        });

        await tx.walletLedgerEntry.create({
          data: {
            userId: sellerUserId,
            type: LedgerType.LABEL_PURCHASE,
            deltaMinor: -total,
            shipmentId,
            note: "Wallet-only label purchase",
          },
        });
        await tx.shipment.update({
          where: { id: shipmentId },
          data: { status: ShipmentStatus.PAID },
        });
        try {
          await createLabelInTransaction(tx, shipmentId);
        } catch (e) {
          await rollbackWalletPurchase(tx, shipmentId, sellerUserId, total);
          return { ok: false, error: e instanceof Error ? e.message : "Label failed" };
        }
        const label = await tx.label.findUnique({ where: { shipmentId } });
        return { ok: true, paid: "wallet", trackingCode: label?.trackingCode ?? "" };
      });
    }

    const customerId = await ensureStripeCustomer(sellerUserId);
    const stripe = getStripe();
    const pi = await stripe.paymentIntents.create(
      {
        amount: cardPart,
        currency: "usd",
        customer: customerId,
        metadata: { kind: "label", shipmentId },
        automatic_payment_methods: { enabled: true },
      },
      { idempotencyKey: `label-${shipmentId}` },
    );

    if (!pi.client_secret) {
      return { ok: false, error: "Missing PaymentIntent client secret" };
    }

    await prisma.$transaction(async (tx) => {
      const locked = await tx.shipment.findUnique({ where: { id: shipmentId } });
      if (!locked || locked.status !== ShipmentStatus.DRAFT) {
        throw new Error("Shipment not in draft");
      }
      await tx.shipment.update({
        where: { id: shipmentId },
        data: {
          pricingSnapshot: quoteToSnapshot(quote) as unknown as Prisma.InputJsonValue,
          walletAppliedMinor: walletApplied,
          status: ShipmentStatus.PENDING_PAYMENT,
          stripePaymentIntentId: pi.id,
          stripeClientSecret: pi.client_secret,
        },
      });
    });

    return { ok: true, paid: "stripe", clientSecret: pi.client_secret };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Purchase failed" };
  }
}

async function createLabelInTransaction(tx: Prisma.TransactionClient, shipmentId: string) {
  const s = await tx.shipment.findUniqueOrThrow({ where: { id: shipmentId } });
  if (s.forceFailLabel) {
    throw new Error("Label provider failure (demo)");
  }
  const tracking = `TRK-${shipmentId.slice(0, 8).toUpperCase()}`;
  await tx.label.create({
    data: { shipmentId, trackingCode: tracking },
  });
  await tx.shipment.update({
    where: { id: shipmentId },
    data: {
      status: ShipmentStatus.LABEL_CREATED,
      labelCreatedAt: new Date(),
    },
  });
}

async function rollbackWalletPurchase(
  tx: Prisma.TransactionClient,
  shipmentId: string,
  sellerUserId: string,
  total: number,
) {
  await tx.walletLedgerEntry.create({
    data: {
      userId: sellerUserId,
      type: LedgerType.LABEL_REFUND,
      deltaMinor: total,
      shipmentId,
      note: "Automatic refund after label failure",
    },
  });
  await tx.shipment.update({
    where: { id: shipmentId },
    data: { status: ShipmentStatus.FAILED },
  });
}

export async function handlePaymentIntentSucceeded(paymentIntentId: string) {
  if (isStripeDisabled()) return;
  const stripe = getStripe();
  const pi = await stripe.paymentIntents.retrieve(paymentIntentId);
  if (pi.metadata?.kind === "wallet_topup") {
    await handleWalletTopUpSucceeded(paymentIntentId);
    return;
  }

  const shipmentId = pi.metadata?.shipmentId;
  if (!shipmentId) return;

  let refundPaymentIntent = false;

  await prisma.$transaction(async (tx) => {
    const shipment = await tx.shipment.findUnique({
      where: { id: shipmentId },
      include: { sellerProfile: true },
    });
    if (!shipment || shipment.stripePaymentIntentId !== paymentIntentId) return;
    if (shipment.status !== ShipmentStatus.PENDING_PAYMENT) return;

    const total =
      shipment.pricingSnapshot &&
      typeof shipment.pricingSnapshot === "object" &&
      "totalMinor" in shipment.pricingSnapshot
        ? (shipment.pricingSnapshot as { totalMinor: number }).totalMinor
        : null;

    if (total == null) return;

    const cardPart = total - shipment.walletAppliedMinor;
    if (pi.amount !== cardPart) return;

    if (shipment.walletAppliedMinor > 0) {
      await tx.walletLedgerEntry.create({
        data: {
          userId: shipment.sellerProfile.userId,
          type: LedgerType.LABEL_PURCHASE,
          deltaMinor: -shipment.walletAppliedMinor,
          shipmentId,
          stripePaymentIntentId: paymentIntentId,
          note: "Wallet portion for label (card covers remainder)",
        },
      });
    }

    await tx.shipment.update({
      where: { id: shipmentId },
      data: { status: ShipmentStatus.PAID },
    });

    try {
      await createLabelInTransaction(tx, shipmentId);
    } catch {
      if (shipment.walletAppliedMinor > 0) {
        await tx.walletLedgerEntry.create({
          data: {
            userId: shipment.sellerProfile.userId,
            type: LedgerType.LABEL_REFUND,
            deltaMinor: shipment.walletAppliedMinor,
            shipmentId,
            stripePaymentIntentId: paymentIntentId,
            note: "Undo wallet debit after label failure",
          },
        });
      }
      await tx.shipment.update({
        where: { id: shipmentId },
        data: { status: ShipmentStatus.FAILED },
      });
      refundPaymentIntent = true;
    }
  });

  if (refundPaymentIntent) {
    await stripe.refunds.create({ payment_intent: paymentIntentId });
  }
}

export async function handlePaymentIntentFailed(paymentIntentId: string) {
  if (isStripeDisabled()) return;
  const pi = await getStripe().paymentIntents.retrieve(paymentIntentId);
  if (pi.metadata?.kind === "wallet_topup") return;
  const shipmentId = pi.metadata?.shipmentId;
  if (!shipmentId) return;

  await prisma.shipment.updateMany({
    where: {
      id: shipmentId,
      stripePaymentIntentId: paymentIntentId,
      status: ShipmentStatus.PENDING_PAYMENT,
    },
    data: { status: ShipmentStatus.FAILED },
  });
}
