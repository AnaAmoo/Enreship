import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

export async function generateInvoiceStatements(periodStart: Date, periodEnd: Date) {
  const sellers = await prisma.sellerProfile.findMany({ include: { user: true } });
  for (const sp of sellers) {
    const entries = await prisma.walletLedgerEntry.findMany({
      where: {
        userId: sp.userId,
        createdAt: { gte: periodStart, lte: periodEnd },
      },
      orderBy: { createdAt: "asc" },
    });
    const lineItems = entries.map((e) => ({
      at: e.createdAt.toISOString(),
      type: e.type,
      deltaMinor: e.deltaMinor,
      note: e.note,
      shipmentId: e.shipmentId,
    }));
    await prisma.invoiceStatement.create({
      data: {
        periodStart,
        periodEnd,
        sellerProfileId: sp.id,
        lineItems: lineItems as unknown as Prisma.InputJsonValue,
      },
    });
  }

  const depos = await prisma.depo.findMany({ include: { owner: true } });
  for (const depo of depos) {
    const payouts = await prisma.payoutBatch.findMany({
      where: {
        depoId: depo.id,
        createdAt: { gte: periodStart, lte: periodEnd },
      },
    });
    const shipments = await prisma.shipment.findMany({
      where: {
        depoId: depo.id,
        completedAt: { gte: periodStart, lte: periodEnd },
      },
    });
    const lineItems = [
      ...payouts.map((p) => ({
        kind: "payout" as const,
        at: p.createdAt.toISOString(),
        amountMinor: p.amountMinor,
        stripeTransferId: p.stripeTransferId,
      })),
      ...shipments.map((s) => ({
        kind: "shipment" as const,
        id: s.id,
        completedAt: s.completedAt?.toISOString(),
        handlingDepoMinor:
          s.pricingSnapshot &&
          typeof s.pricingSnapshot === "object" &&
          "handlingDepoMinor" in s.pricingSnapshot
            ? (s.pricingSnapshot as { handlingDepoMinor: number }).handlingDepoMinor
            : null,
      })),
    ];
    await prisma.invoiceStatement.create({
      data: {
        periodStart,
        periodEnd,
        depoOwnerUserId: depo.ownerId,
        lineItems: lineItems as unknown as Prisma.InputJsonValue,
      },
    });
  }
}
