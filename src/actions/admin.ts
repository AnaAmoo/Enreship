"use server";

import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth-context";
import { generateInvoiceStatements } from "@/lib/invoice";
import { runWeeklyPayouts } from "@/lib/payout";
import { updateSystemSettings } from "@/lib/settings";
import { processUnusedLabels } from "@/lib/unused-labels";
import type { HandlingPctMap, FeeSplitKey } from "@/lib/pricing";
import { prisma } from "@/lib/prisma";

export async function adminRunUnusedLabels() {
  const user = await getSessionUser();
  if (!user || user.role !== "ADMIN") throw new Error("Admin only");
  await processUnusedLabels(new Date());
  revalidatePath("/admin");
}

export async function adminRunWeeklyPayout() {
  const user = await getSessionUser();
  if (!user || user.role !== "ADMIN") throw new Error("Admin only");
  await runWeeklyPayouts(new Date());
  revalidatePath("/admin");
  revalidatePath("/depo");
}

export async function adminRunWeeklyInvoices() {
  const user = await getSessionUser();
  if (!user || user.role !== "ADMIN") throw new Error("Admin only");
  const asOf = new Date();
  const periodEnd = asOf;
  const periodStart = new Date(asOf);
  periodStart.setUTCDate(periodStart.getUTCDate() - 7);
  await generateInvoiceStatements(periodStart, periodEnd);
  revalidatePath("/admin");
  revalidatePath("/seller");
  revalidatePath("/depo");
}

export async function adminUpdateSettingsAction(formData: FormData) {
  const user = await getSessionUser();
  if (!user || user.role !== "ADMIN") throw new Error("Admin only");
  const days = Number(formData.get("unusedLabelDays") ?? 14);
  await updateSystemSettings({ unusedLabelDays: days });
  revalidatePath("/admin");
}

export async function adminUpdateHandlingPctAction(formData: FormData) {
  const user = await getSessionUser();
  if (!user || user.role !== "ADMIN") throw new Error("Admin only");
  const keys: FeeSplitKey[] = [
    "baseCarrier", "platformMarkup", "perUnit", "prep", "box", "pallet", "manual",
  ];
  const map: HandlingPctMap = {};
  for (const key of keys) {
    const val = Number(formData.get(`pct_${key}`) ?? 0);
    map[key] = Math.min(100, Math.max(0, val));
  }
  await updateSystemSettings({ handlingDepoPctByFeeKey: map });
  revalidatePath("/admin");
}

export async function adminAddStoreAction(formData: FormData) {
  const user = await getSessionUser();
  if (!user || user.role !== "ADMIN") throw new Error("Admin only");
  const name = (formData.get("name") as string | null)?.trim();
  const sellerProfileId = formData.get("sellerProfileId") as string | null;
  if (!name || !sellerProfileId) throw new Error("Name and seller are required");
  await prisma.store.create({ data: { name, sellerProfileId } });
  revalidatePath("/admin/pricing/platform-markup");
}

export async function adminSavePlatformMarkupRuleAction(formData: FormData) {
  const user = await getSessionUser();
  if (!user || user.role !== "ADMIN") throw new Error("Admin only");
  const depoId = (formData.get("depoId") as string | null) || null;
  const sellerProfileId = (formData.get("sellerProfileId") as string | null) || null;
  const storeId = (formData.get("storeId") as string | null) || null;
  const markupPct = Math.min(100, Math.max(0, Number(formData.get("markupPct") ?? 0)));
  await prisma.platformMarkupRule.create({
    data: { depoId, sellerProfileId, storeId, markupPct },
  });
  revalidatePath("/admin/pricing/platform-markup");
}

export async function adminDeletePlatformMarkupRuleAction(formData: FormData) {
  const user = await getSessionUser();
  if (!user || user.role !== "ADMIN") throw new Error("Admin only");
  const id = formData.get("id") as string;
  if (!id) throw new Error("Rule id required");
  await prisma.platformMarkupRule.delete({ where: { id } });
  revalidatePath("/admin/pricing/platform-markup");
}
