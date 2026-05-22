import { prisma } from "./prisma";
import { isStripeDisabled } from "./stripe-mode";
import { getStripe } from "./stripe";

function startOfWeekMonday(d: Date) {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = x.getUTCDay();
  const diff = (day + 6) % 7; // Monday=0
  x.setUTCDate(x.getUTCDate() - diff);
  x.setUTCHours(0, 0, 0, 0);
  return x;
}

function addDays(d: Date, n: number) {
  const x = new Date(d);
  x.setUTCDate(x.getUTCDate() + n);
  return x;
}

/**
 * Previous ISO week (Mon 00:00 UTC .. next Mon 00:00 exclusive), relative to `asOf`.
 */
export function previousWeekWindow(asOf: Date) {
  const thisMonday = startOfWeekMonday(asOf);
  const prevMonday = addDays(thisMonday, -7);
  const thisMondayEnd = thisMonday;
  return { weekStart: prevMonday, weekEnd: thisMondayEnd };
}

export async function runWeeklyPayouts(asOf: Date) {
  if (isStripeDisabled()) {
    return;
  }
  const { weekStart, weekEnd } = previousWeekWindow(asOf);
  const stripe = getStripe();

  const completed = await prisma.shipment.findMany({
    where: {
      status: "COMPLETED",
      completedAt: { gte: weekStart, lt: weekEnd },
    },
  });

  const byDepo = new Map<string, { lines: { shipmentId: string; amountMinor: number }[] }>();
  for (const s of completed) {
    const snap = s.pricingSnapshot;
    const handling =
      snap && typeof snap === "object" && "handlingDepoMinor" in snap
        ? (snap as { handlingDepoMinor: number }).handlingDepoMinor
        : 0;
    if (handling <= 0) continue;
    const cur = byDepo.get(s.depoId) ?? { lines: [] };
    cur.lines.push({ shipmentId: s.id, amountMinor: handling });
    byDepo.set(s.depoId, cur);
  }

  for (const [depoId, agg] of byDepo) {
    const total = agg.lines.reduce((a, l) => a + l.amountMinor, 0);
    if (total <= 0) continue;
    const depo = await prisma.depo.findUnique({ where: { id: depoId } });
    if (!depo?.stripeAccountId) continue;

    const existing = await prisma.payoutBatch.findUnique({
      where: { depoId_weekStart: { depoId, weekStart } },
    });
    if (existing) continue;

    const transfer = await stripe.transfers.create({
      amount: total,
      currency: "usd",
      destination: depo.stripeAccountId,
      transfer_group: `week-${weekStart.toISOString()}`,
      metadata: { depoId, weekStart: weekStart.toISOString() },
    });

    await prisma.payoutBatch.create({
      data: {
        depoId,
        weekStart,
        weekEnd,
        amountMinor: total,
        stripeTransferId: transfer.id,
        lines: {
          create: agg.lines.map((l) => ({
            shipmentId: l.shipmentId,
            amountMinor: l.amountMinor,
          })),
        },
      },
    });
  }
}
