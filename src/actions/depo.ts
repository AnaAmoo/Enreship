"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth-context";
import { ensureConnectAccount } from "@/lib/connect";
import { prisma } from "@/lib/prisma";

export async function startConnectOnboardingAction() {
  const user = await getSessionUser();
  if (!user || user.role !== "DEPO_OWNER") throw new Error("Depo owner required");
  const depo = await prisma.depo.findUnique({ where: { ownerId: user.id } });
  if (!depo) throw new Error("Depo missing");
  const { url } = await ensureConnectAccount(depo.id);
  redirect(url);
}

export async function updateDepoFeesAction(formData: FormData) {
  const user = await getSessionUser();
  if (!user || user.role !== "DEPO_OWNER") throw new Error("Depo owner required");
  const depo = await prisma.depo.findUnique({ where: { ownerId: user.id } });
  if (!depo) throw new Error("Depo missing");

  const num = (k: string) => Number(formData.get(k) ?? 0);

  await prisma.depo.update({
    where: { id: depo.id },
    data: {
      baseCarrierMinor: num("baseCarrierMinor"),
      platformMarkupMinor: num("platformMarkupMinor"),
      feePerUnitMinor: num("feePerUnitMinor"),
      feePrepPerProductMinor: num("feePrepPerProductMinor"),
      feeBoxMinor: num("feeBoxMinor"),
      feePalletMinor: num("feePalletMinor"),
    },
  });
  revalidatePath("/depo");
}

export async function upsertAgreementAction(formData: FormData) {
  const user = await getSessionUser();
  if (!user || user.role !== "DEPO_OWNER") throw new Error("Depo owner required");
  const depo = await prisma.depo.findUnique({ where: { ownerId: user.id } });
  if (!depo) throw new Error("Depo missing");

  const sellerProfileId = String(formData.get("sellerProfileId") ?? "");
  if (!sellerProfileId) throw new Error("Seller required");

  const opt = (k: string) => {
    const v = formData.get(k);
    if (v === "" || v == null) return null;
    return Number(v);
  };

  await prisma.depoSellerAgreement.upsert({
    where: {
      depoId_sellerProfileId: { depoId: depo.id, sellerProfileId },
    },
    create: {
      depoId: depo.id,
      sellerProfileId,
      feePerUnitMinor: opt("feePerUnitMinor"),
      feePrepPerProductMinor: opt("feePrepPerProductMinor"),
      feeBoxMinor: opt("feeBoxMinor"),
      feePalletMinor: opt("feePalletMinor"),
    },
    update: {
      feePerUnitMinor: opt("feePerUnitMinor"),
      feePrepPerProductMinor: opt("feePrepPerProductMinor"),
      feeBoxMinor: opt("feeBoxMinor"),
      feePalletMinor: opt("feePalletMinor"),
    },
  });
  revalidatePath("/depo");
}
