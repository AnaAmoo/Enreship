import { LedgerType, ShipmentStatus } from "@prisma/client";
import { prisma } from "./prisma";
import { getUnusedLabelDays } from "./settings";

function snapshotTotalMinor(snapshot: unknown): number | null {
  if (snapshot && typeof snapshot === "object" && "totalMinor" in snapshot) {
    return (snapshot as { totalMinor: number }).totalMinor;
  }
  return null;
}

export async function processUnusedLabels(asOf: Date) {
  const days = await getUnusedLabelDays();
  const cutoff = new Date(asOf);
  cutoff.setUTCDate(cutoff.getUTCDate() - days);

  const stale = await prisma.shipment.findMany({
    where: {
      status: ShipmentStatus.LABEL_CREATED,
      usedAt: null,
      labelCreatedAt: { lte: cutoff },
    },
    include: { sellerProfile: true },
  });

  for (const s of stale) {
    const total = snapshotTotalMinor(s.pricingSnapshot);
    if (total == null) continue;

    await prisma.$transaction(async (tx) => {
      const cur = await tx.shipment.findUnique({ where: { id: s.id } });
      if (!cur || cur.status !== ShipmentStatus.LABEL_CREATED || cur.usedAt) return;

      await tx.walletLedgerEntry.create({
        data: {
          userId: s.sellerProfile.userId,
          type: LedgerType.UNUSED_LABEL_REFUND,
          deltaMinor: total,
          shipmentId: s.id,
          note: `Refund unused label after ${days} days`,
        },
      });
      await tx.shipment.update({
        where: { id: s.id },
        data: { status: ShipmentStatus.CANCELLED },
      });
    });
  }
}
