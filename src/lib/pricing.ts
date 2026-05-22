export type FeeSource = "DEPO_DEFAULT" | "AGREEMENT" | "PRODUCT_OVERRIDE";

export type FeeSplitKey =
  | "baseCarrier"
  | "platformMarkup"
  | "perUnit"
  | "prep"
  | "box"
  | "pallet"
  | "manual";

export interface ResolvedFee {
  amountMinor: number;
  source: FeeSource;
}

export interface DepoFeeProfile {
  baseCarrierMinor: number;
  platformMarkupMinor: number;
  feePerUnitMinor: number;
  feePrepPerProductMinor: number;
  feeBoxMinor: number;
  feePalletMinor: number;
}

export interface AgreementOverrides {
  feePerUnitMinor: number | null;
  feePrepPerProductMinor: number | null;
  feeBoxMinor: number | null;
  feePalletMinor: number | null;
}

export interface ProductOverrides {
  feePerUnitMinor: number | null;
  feePrepPerProductMinor: number | null;
  feeBoxMinor: number | null;
  feePalletMinor: number | null;
}

export interface ShipmentLineInput {
  productId: string;
  productName: string;
  quantity: number;
  override: ProductOverrides | null;
}

export interface QuoteLine {
  productId: string;
  productName: string;
  quantity: number;
  perUnit: ResolvedFee;
  prep: ResolvedFee;
}

export interface PricingQuote {
  lines: QuoteLine[];
  baseCarrier: ResolvedFee;
  platformMarkup: ResolvedFee;
  box: ResolvedFee;
  pallet: ResolvedFee;
  manual: ResolvedFee;
  totalMinor: number;
  /// Portion of this quote attributed to depo handling (for payouts)
  handlingDepoMinor: number;
  /// Remainder of fees (platform share of handling + all base/markup platform parts)
  platformRetentionMinor: number;
}

export type HandlingPctMap = Partial<Record<FeeSplitKey, number>>;

function pickThree(
  depoValue: number,
  agreementValue: number | null | undefined,
  productValue: number | null | undefined,
): ResolvedFee {
  if (productValue != null) {
    return { amountMinor: productValue, source: "PRODUCT_OVERRIDE" };
  }
  if (agreementValue != null) {
    return { amountMinor: agreementValue, source: "AGREEMENT" };
  }
  return { amountMinor: depoValue, source: "DEPO_DEFAULT" };
}

function resolveLine(
  depo: DepoFeeProfile,
  agreement: AgreementOverrides | null,
  line: ShipmentLineInput,
): QuoteLine {
  const o = line.override;
  const perUnit = pickThree(
    depo.feePerUnitMinor,
    agreement?.feePerUnitMinor,
    o?.feePerUnitMinor ?? null,
  );
  const prep = pickThree(
    depo.feePrepPerProductMinor,
    agreement?.feePrepPerProductMinor,
    o?.feePrepPerProductMinor ?? null,
  );
  return {
    productId: line.productId,
    productName: line.productName,
    quantity: line.quantity,
    perUnit,
    prep,
  };
}

/**
 * Box fee: agreement overrides depo; each product may override feeBox.
 * If multiple products specify a box override, use the maximum amount (demo rule).
 */
function resolveBox(
  depo: DepoFeeProfile,
  agreement: AgreementOverrides | null,
  lines: ShipmentLineInput[],
): ResolvedFee {
  const agreementBox = agreement?.feeBoxMinor;
  const baseResolved = pickThree(depo.feeBoxMinor, agreementBox, null);
  let best = baseResolved;
  for (const line of lines) {
    const v = line.override?.feeBoxMinor;
    if (v != null && v >= best.amountMinor) {
      best = { amountMinor: v, source: "PRODUCT_OVERRIDE" };
    }
  }
  return best;
}

function resolvePallet(
  depo: DepoFeeProfile,
  agreement: AgreementOverrides | null,
  isPallet: boolean,
): ResolvedFee {
  if (!isPallet) return { amountMinor: 0, source: "DEPO_DEFAULT" };
  return pickThree(depo.feePalletMinor, agreement?.feePalletMinor, null);
}

function depoPctOrDefault(map: HandlingPctMap | null | undefined, key: FeeSplitKey): number {
  const v = map?.[key];
  if (typeof v === "number" && Number.isFinite(v)) {
    return Math.min(100, Math.max(0, v));
  }
  if (key === "baseCarrier" || key === "platformMarkup") return 0;
  return 100;
}

export function buildPricingQuote(
  depo: DepoFeeProfile,
  agreement: AgreementOverrides | null,
  lines: ShipmentLineInput[],
  opts: { isPallet: boolean; manualFeeMinor: number; handlingPct: HandlingPctMap | null },
): PricingQuote {
  const quoteLines = lines.map((l) => resolveLine(depo, agreement, l));

  const baseCarrier: ResolvedFee = {
    amountMinor: depo.baseCarrierMinor,
    source: "DEPO_DEFAULT",
  };
  const platformMarkup: ResolvedFee = {
    amountMinor: depo.platformMarkupMinor,
    source: "DEPO_DEFAULT",
  };

  const box = resolveBox(depo, agreement, lines);
  const pallet = resolvePallet(depo, agreement, opts.isPallet);
  const manual: ResolvedFee = {
    amountMinor: Math.max(0, opts.manualFeeMinor),
    source: "DEPO_DEFAULT",
  };

  let lineSubtotal = 0;
  for (const ql of quoteLines) {
    lineSubtotal += ql.perUnit.amountMinor * ql.quantity;
    lineSubtotal += ql.prep.amountMinor;
  }

  const totalMinor =
    baseCarrier.amountMinor +
    platformMarkup.amountMinor +
    lineSubtotal +
    box.amountMinor +
    pallet.amountMinor +
    manual.amountMinor;

  const pct = opts.handlingPct;
  let handlingDepoMinor = 0;

  handlingDepoMinor +=
    (baseCarrier.amountMinor * depoPctOrDefault(pct, "baseCarrier")) / 100;
  handlingDepoMinor +=
    (platformMarkup.amountMinor * depoPctOrDefault(pct, "platformMarkup")) / 100;
  handlingDepoMinor += (lineSubtotal * depoPctOrDefault(pct, "perUnit")) / 100;
  handlingDepoMinor += (box.amountMinor * depoPctOrDefault(pct, "box")) / 100;
  handlingDepoMinor += (pallet.amountMinor * depoPctOrDefault(pct, "pallet")) / 100;
  handlingDepoMinor += (manual.amountMinor * depoPctOrDefault(pct, "manual")) / 100;

  /// For per-line prep/perUnit we applied same pct as aggregate "perUnit" bucket to lineSubtotal — split prep uses same depoPct as perUnit in map for simplicity.
  handlingDepoMinor = Math.round(handlingDepoMinor);

  const platformRetentionMinor = totalMinor - handlingDepoMinor;

  return {
    lines: quoteLines,
    baseCarrier,
    platformMarkup,
    box,
    pallet,
    manual,
    totalMinor,
    handlingDepoMinor,
    platformRetentionMinor,
  };
}

export function quoteToSnapshot(quote: PricingQuote) {
  return {
    version: 1 as const,
    totalMinor: quote.totalMinor,
    handlingDepoMinor: quote.handlingDepoMinor,
    platformRetentionMinor: quote.platformRetentionMinor,
    lines: quote.lines,
    baseCarrier: quote.baseCarrier,
    platformMarkup: quote.platformMarkup,
    box: quote.box,
    pallet: quote.pallet,
    manual: quote.manual,
  };
}
