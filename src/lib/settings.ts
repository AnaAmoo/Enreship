import type { HandlingPctMap } from "./pricing";
import { prisma } from "./prisma";

export async function getHandlingPctMap(): Promise<HandlingPctMap> {
  const row = await prisma.systemSettings.findUnique({ where: { id: 1 } });
  const raw = row?.handlingDepoPctByFeeKey;
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    return raw as HandlingPctMap;
  }
  return {};
}

export async function getUnusedLabelDays(): Promise<number> {
  const row = await prisma.systemSettings.findUnique({ where: { id: 1 } });
  return row?.unusedLabelDays ?? 14;
}

export async function updateSystemSettings(data: {
  unusedLabelDays?: number;
  handlingDepoPctByFeeKey?: HandlingPctMap;
}) {
  await prisma.systemSettings.upsert({
    where: { id: 1 },
    create: {
      id: 1,
      unusedLabelDays: data.unusedLabelDays ?? 14,
      handlingDepoPctByFeeKey: data.handlingDepoPctByFeeKey ?? {},
    },
    update: {
      ...(data.unusedLabelDays != null ? { unusedLabelDays: data.unusedLabelDays } : {}),
      ...(data.handlingDepoPctByFeeKey != null
        ? { handlingDepoPctByFeeKey: data.handlingDepoPctByFeeKey }
        : {}),
    },
  });
}
