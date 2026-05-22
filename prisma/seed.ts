import { PrismaClient, LedgerType, Role, ShipmentStatus } from "@prisma/client";
import { refreshDraftSnapshot } from "../src/lib/shipment-purchase";

const prisma = new PrismaClient();

async function main() {
  await prisma.payoutLine.deleteMany();
  await prisma.payoutBatch.deleteMany();
  await prisma.invoiceStatement.deleteMany();
  await prisma.walletLedgerEntry.deleteMany();
  await prisma.label.deleteMany();
  await prisma.shipmentLine.deleteMany();
  await prisma.shipment.deleteMany();
  await prisma.productFeeOverride.deleteMany();
  await prisma.product.deleteMany();
  await prisma.depoSellerAgreement.deleteMany();
  await prisma.depo.deleteMany();
  await prisma.sellerProfile.deleteMany();
  await prisma.user.deleteMany();
  await prisma.systemSettings.deleteMany();

  await prisma.systemSettings.create({
    data: {
      id: 1,
      unusedLabelDays: 14,
      handlingDepoPctByFeeKey: {
        baseCarrier: 0,
        platformMarkup: 0,
        perUnit: 100,
        prep: 100,
        box: 100,
        pallet: 100,
        manual: 100,
      },
    },
  });

  const admin = await prisma.user.create({
    data: {
      email: "admin@example.com",
      name: "Admin",
      role: Role.ADMIN,
    },
  });

  const depoOwner = await prisma.user.create({
    data: {
      email: "depo@example.com",
      name: "Depo Owner",
      role: Role.DEPO_OWNER,
    },
  });

  const seller1User = await prisma.user.create({
    data: {
      email: "seller1@example.com",
      name: "Seller One",
      role: Role.SELLER,
    },
  });

  const seller2User = await prisma.user.create({
    data: {
      email: "seller2@example.com",
      name: "Seller Two",
      role: Role.SELLER,
    },
  });

  const depo = await prisma.depo.create({
    data: {
      name: "Central Depo",
      ownerId: depoOwner.id,
      baseCarrierMinor: 500,
      platformMarkupMinor: 100,
      feePerUnitMinor: 25,
      feePrepPerProductMinor: 50,
      feeBoxMinor: 75,
      feePalletMinor: 200,
    },
  });

  const seller1 = await prisma.sellerProfile.create({
    data: { userId: seller1User.id },
  });

  const seller2 = await prisma.sellerProfile.create({
    data: { userId: seller2User.id },
  });

  await prisma.walletLedgerEntry.createMany({
    data: [
      {
        userId: seller1User.id,
        type: LedgerType.TOPUP,
        deltaMinor: 2500,
        note: "Seed balance",
      },
      {
        userId: seller2User.id,
        type: LedgerType.TOPUP,
        deltaMinor: 500,
        note: "Seed balance",
      },
    ],
  });

  await prisma.depoSellerAgreement.create({
    data: {
      depoId: depo.id,
      sellerProfileId: seller1.id,
      feePerUnitMinor: 40,
      feePrepPerProductMinor: null,
    },
  });

  const p1 = await prisma.product.create({
    data: {
      sellerProfileId: seller1.id,
      name: "Widget A",
      sku: "W-A",
    },
  });

  await prisma.productFeeOverride.create({
    data: {
      productId: p1.id,
      feePrepPerProductMinor: 99,
    },
  });

  await prisma.product.create({
    data: {
      sellerProfileId: seller1.id,
      name: "Widget B",
      sku: "W-B",
    },
  });

  await prisma.product.create({
    data: {
      sellerProfileId: seller2.id,
      name: "Gadget",
      sku: "G-1",
    },
  });

  const demoShipment = await prisma.shipment.create({
    data: {
      depoId: depo.id,
      sellerProfileId: seller1.id,
      status: ShipmentStatus.DRAFT,
      isPallet: false,
      manualFeeMinor: 0,
      lines: {
        create: [{ productId: p1.id, quantity: 1 }],
      },
    },
  });
  await refreshDraftSnapshot(demoShipment.id);

  console.log("Seed OK", { admin: admin.email, depo: depo.name, demoShipmentId: demoShipment.id });
}

main()
  .then(() => prisma.$disconnect())
  .catch((e) => {
    console.error(e);
    prisma.$disconnect();
    process.exit(1);
  });
