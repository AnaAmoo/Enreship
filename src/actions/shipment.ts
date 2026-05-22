"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ShipmentStatus } from "@prisma/client";
import { getSessionUser } from "@/lib/auth-context";
import { prisma } from "@/lib/prisma";
import { purchaseLabel, refreshDraftSnapshot } from "@/lib/shipment-purchase";

export async function createShipmentFromWizardAction(formData: FormData) {
  const depoId = String(formData.get("depoId"));
  const isPallet = formData.get("isPallet") === "on";
  const manual = Number(formData.get("manualFeeMinor") ?? 0);
  const lines: { productId: string; quantity: number }[] = [];
  for (const [key, value] of formData.entries()) {
    if (!key.startsWith("qty:")) continue;
    const productId = key.slice("qty:".length);
    const qty = Number(value);
    if (Number.isFinite(qty) && qty > 0) lines.push({ productId, quantity: qty });
  }
  if (!lines.length) {
    throw new Error("Select at least one product with quantity > 0");
  }
  const id = await createShipmentDraft({ depoId, lines, isPallet, manualFeeMinor: manual });
  redirect(`/seller/shipments/${id}`);
}

export async function createShipmentDraft(input: {
  depoId: string;
  lines: { productId: string; quantity: number }[];
  isPallet: boolean;
  manualFeeMinor: number;
}) {
  const user = await getSessionUser();
  if (!user || user.role !== "SELLER") throw new Error("Seller session required");
  const sp = await prisma.sellerProfile.findUnique({ where: { userId: user.id } });
  if (!sp) throw new Error("Seller profile missing");

  if (!input.lines.length) {
    throw new Error("Select at least one product with quantity > 0");
  }

  const shipment = await prisma.shipment.create({
    data: {
      depoId: input.depoId,
      sellerProfileId: sp.id,
      status: ShipmentStatus.DRAFT,
      isPallet: input.isPallet,
      manualFeeMinor: input.manualFeeMinor,
      lines: {
        create: input.lines.map((l) => ({
          productId: l.productId,
          quantity: l.quantity,
        })),
      },
    },
  });
  await refreshDraftSnapshot(shipment.id);
  revalidatePath("/seller");
  return shipment.id;
}

export async function buyLabelAction(shipmentId: string) {
  const res = await purchaseLabel(shipmentId);
  revalidatePath(`/seller/shipments/${shipmentId}`);
  revalidatePath("/seller");
  return res;
}

export async function markLabelUsedAction(shipmentId: string) {
  const user = await getSessionUser();
  if (!user || user.role !== "SELLER") throw new Error("Seller session required");
  const s = await prisma.shipment.findUnique({
    where: { id: shipmentId },
    include: { sellerProfile: true },
  });
  if (!s || s.sellerProfile.userId !== user.id) throw new Error("Not found");
  await prisma.shipment.update({
    where: { id: shipmentId },
    data: { usedAt: new Date() },
  });
  revalidatePath(`/seller/shipments/${shipmentId}`);
}

export async function markShipmentCompletedAction(shipmentId: string) {
  const user = await getSessionUser();
  if (!user) throw new Error("Session required");
  const s = await prisma.shipment.findUnique({
    where: { id: shipmentId },
    include: { sellerProfile: true, depo: true },
  });
  if (!s) throw new Error("Not found");
  const allowed =
    user.role === "ADMIN" ||
    user.role === "DEPO_OWNER" ||
    (user.role === "SELLER" && s.sellerProfile.userId === user.id);
  if (!allowed) throw new Error("Not allowed");
  if (s.status !== ShipmentStatus.LABEL_CREATED) {
    throw new Error("Shipment must have label created");
  }
  await prisma.shipment.update({
    where: { id: shipmentId },
    data: { status: ShipmentStatus.COMPLETED, completedAt: new Date() },
  });
  revalidatePath(`/seller/shipments/${shipmentId}`);
  revalidatePath("/depo");
}

export async function setForceFailLabelAction(shipmentId: string, value: boolean) {
  const user = await getSessionUser();
  if (!user || user.role !== "ADMIN") throw new Error("Admin only");
  await prisma.shipment.update({
    where: { id: shipmentId },
    data: { forceFailLabel: value },
  });
  revalidatePath(`/seller/shipments/${shipmentId}`);
}

export async function markLabelUsedFormAction(formData: FormData) {
  const id = String(formData.get("shipmentId") ?? "");
  await markLabelUsedAction(id);
}

export async function markShipmentCompletedFormAction(formData: FormData) {
  const id = String(formData.get("shipmentId") ?? "");
  await markShipmentCompletedAction(id);
}

export async function setForceFailLabelFormAction(formData: FormData) {
  const id = String(formData.get("shipmentId") ?? "");
  await setForceFailLabelAction(id, formData.get("force") === "on");
}
