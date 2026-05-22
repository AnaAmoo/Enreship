import { describe, expect, it } from "vitest";
import {
  buildPricingQuote,
  type AgreementOverrides,
  type DepoFeeProfile,
  type ShipmentLineInput,
} from "./pricing";

const depo: DepoFeeProfile = {
  baseCarrierMinor: 500,
  platformMarkupMinor: 100,
  feePerUnitMinor: 25,
  feePrepPerProductMinor: 50,
  feeBoxMinor: 75,
  feePalletMinor: 200,
};

describe("buildPricingQuote", () => {
  it("uses depo defaults when no agreement or overrides", () => {
    const lines: ShipmentLineInput[] = [
      {
        productId: "p1",
        productName: "A",
        quantity: 2,
        override: null,
      },
    ];
    const q = buildPricingQuote(depo, null, lines, {
      isPallet: false,
      manualFeeMinor: 0,
      handlingPct: { perUnit: 100, prep: 100, box: 100, pallet: 100, manual: 100 },
    });
    expect(q.lines[0].perUnit).toEqual({ amountMinor: 25, source: "DEPO_DEFAULT" });
    expect(q.lines[0].prep).toEqual({ amountMinor: 50, source: "DEPO_DEFAULT" });
    expect(q.box.amountMinor).toBe(75);
    expect(q.totalMinor).toBe(500 + 100 + 25 * 2 + 50 + 75);
  });

  it("applies agreement overrides below product", () => {
    const agreement: AgreementOverrides = {
      feePerUnitMinor: 40,
      feePrepPerProductMinor: null,
      feeBoxMinor: null,
      feePalletMinor: null,
    };
    const lines: ShipmentLineInput[] = [
      {
        productId: "p1",
        productName: "A",
        quantity: 1,
        override: { feePrepPerProductMinor: 99, feePerUnitMinor: null, feeBoxMinor: null, feePalletMinor: null },
      },
    ];
    const q = buildPricingQuote(depo, agreement, lines, {
      isPallet: false,
      manualFeeMinor: 0,
      handlingPct: {},
    });
    expect(q.lines[0].perUnit).toMatchObject({ amountMinor: 40, source: "AGREEMENT" });
    expect(q.lines[0].prep).toEqual({ amountMinor: 99, source: "PRODUCT_OVERRIDE" });
  });

  it("includes pallet and manual fees", () => {
    const q = buildPricingQuote(depo, null, [], {
      isPallet: true,
      manualFeeMinor: 300,
      handlingPct: {},
    });
    expect(q.pallet.amountMinor).toBe(200);
    expect(q.manual.amountMinor).toBe(300);
    expect(q.totalMinor).toBe(500 + 100 + 200 + 300);
  });

  it("computes handling split: base 0%, handling 100%", () => {
    const lines: ShipmentLineInput[] = [
      { productId: "p1", productName: "A", quantity: 1, override: null },
    ];
    const q = buildPricingQuote(depo, null, lines, {
      isPallet: false,
      manualFeeMinor: 0,
      handlingPct: {
        baseCarrier: 0,
        platformMarkup: 0,
        perUnit: 100,
        prep: 100,
        box: 100,
        pallet: 100,
        manual: 100,
      },
    });
    const lineFees = 25 + 50 + 75;
    expect(q.handlingDepoMinor).toBe(lineFees);
    expect(q.platformRetentionMinor).toBe(q.totalMinor - lineFees);
  });
});
