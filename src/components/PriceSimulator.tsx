"use client";

import { useState, useMemo } from "react";
import { buildPricingQuote } from "@/lib/pricing";
import type { HandlingPctMap } from "@/lib/pricing";
import { formatMinor } from "@/lib/money";

interface Props {
  handlingPct: HandlingPctMap;
}

interface Inputs {
  baseCarrier: string;
  platformMarkup: string;
  units: string;
  feePerUnit: string;
  feePrep: string;
  feeBox: string;
  feePallet: string;
  isPallet: boolean;
  manualFee: string;
}

function dollarsToCents(val: string): number {
  const n = parseFloat(val);
  return isNaN(n) ? 0 : Math.round(n * 100);
}

const DEFAULT: Inputs = {
  baseCarrier: "5.00",
  platformMarkup: "1.00",
  units: "10",
  feePerUnit: "0.50",
  feePrep: "0.25",
  feeBox: "2.00",
  feePallet: "10.00",
  isPallet: false,
  manualFee: "0.00",
};

function Field({
  label,
  name,
  value,
  onChange,
  prefix = "$",
}: {
  label: string;
  name: keyof Inputs;
  value: string;
  onChange: (name: keyof Inputs, val: string) => void;
  prefix?: string;
}) {
  return (
    <div>
      <label className="block text-xs font-medium text-zinc-600 mb-1">{label}</label>
      <div className="flex items-center gap-1">
        {prefix && <span className="text-xs text-zinc-400">{prefix}</span>}
        <input
          type="number"
          min={0}
          step={0.01}
          value={value}
          onChange={(e) => onChange(name, e.target.value)}
          className="w-full rounded border border-zinc-300 px-2 py-1 text-sm"
        />
      </div>
    </div>
  );
}

function ResultRow({
  label,
  amount,
  sub,
  bold,
}: {
  label: string;
  amount: number;
  sub?: string;
  bold?: boolean;
}) {
  return (
    <div className={`flex items-center justify-between py-1.5 border-b border-zinc-100 last:border-0 ${bold ? "font-semibold" : ""}`}>
      <div>
        <span className="text-sm text-zinc-700">{label}</span>
        {sub && <span className="ml-1.5 text-xs text-zinc-400">({sub})</span>}
      </div>
      <span className={`text-sm tabular-nums ${bold ? "text-zinc-900" : "text-zinc-600"}`}>
        {formatMinor(amount)}
      </span>
    </div>
  );
}

export function PriceSimulator({ handlingPct }: Props) {
  const [inputs, setInputs] = useState<Inputs>(DEFAULT);

  function set(name: keyof Inputs, val: string | boolean) {
    setInputs((prev) => ({ ...prev, [name]: val }));
  }

  const quote = useMemo(() => {
    const depo = {
      baseCarrierMinor: dollarsToCents(inputs.baseCarrier),
      platformMarkupMinor: dollarsToCents(inputs.platformMarkup),
      feePerUnitMinor: dollarsToCents(inputs.feePerUnit),
      feePrepPerProductMinor: dollarsToCents(inputs.feePrep),
      feeBoxMinor: dollarsToCents(inputs.feeBox),
      feePalletMinor: dollarsToCents(inputs.feePallet),
    };
    const qty = Math.max(1, parseInt(inputs.units) || 1);
    return buildPricingQuote(
      depo,
      null,
      [{ productId: "sim", productName: "Product", quantity: qty, override: null }],
      {
        isPallet: inputs.isPallet,
        manualFeeMinor: dollarsToCents(inputs.manualFee),
        handlingPct,
      },
    );
  }, [inputs, handlingPct]);

  return (
    <section className="rounded border border-zinc-200 bg-white p-4">
      <h2 className="mb-1 text-base font-semibold text-zinc-800">Price Simulator</h2>
      <p className="mb-4 text-xs text-zinc-500">
        Enter hypothetical fee values to preview the total charge and depo / platform split using
        the current handling-split settings.
      </p>

      <div className="grid gap-8 lg:grid-cols-2">
        {/* ── Inputs ── */}
        <div className="space-y-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-zinc-400">Depo Rates</p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Base carrier cost" name="baseCarrier" value={inputs.baseCarrier} onChange={set} />
            <Field label="Platform markup" name="platformMarkup" value={inputs.platformMarkup} onChange={set} />
            <Field label="Per-unit handling" name="feePerUnit" value={inputs.feePerUnit} onChange={set} />
            <Field label="Prep fee (per product)" name="feePrep" value={inputs.feePrep} onChange={set} />
            <Field label="Box fee" name="feeBox" value={inputs.feeBox} onChange={set} />
            <Field label="Pallet fee" name="feePallet" value={inputs.feePallet} onChange={set} />
          </div>

          <p className="text-xs font-semibold uppercase tracking-wide text-zinc-400 pt-2">Shipment</p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Units" name="units" value={inputs.units} onChange={set} prefix="" />
            <Field label="Manual fee" name="manualFee" value={inputs.manualFee} onChange={set} />
          </div>
          <label className="flex items-center gap-2 text-sm text-zinc-700 cursor-pointer">
            <input
              type="checkbox"
              checked={inputs.isPallet}
              onChange={(e) => set("isPallet", e.target.checked)}
              className="h-4 w-4 rounded border-zinc-300"
            />
            Pallet shipment
          </label>

          <button
            type="button"
            onClick={() => setInputs(DEFAULT)}
            className="text-xs text-zinc-400 underline hover:text-zinc-600"
          >
            Reset to defaults
          </button>
        </div>

        {/* ── Results ── */}
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-zinc-400 mb-3">
            Simulated Quote
          </p>

          <div className="rounded border border-zinc-100 bg-zinc-50 p-4 space-y-0">
            <ResultRow label="Base carrier" amount={quote.baseCarrier.amountMinor} />
            <ResultRow label="Platform markup" amount={quote.platformMarkup.amountMinor} />
            <ResultRow
              label={`Per-unit handling (×${parseInt(inputs.units) || 1})`}
              amount={quote.lines[0]?.perUnit.amountMinor * (parseInt(inputs.units) || 1)}
            />
            <ResultRow label="Prep fee" amount={quote.lines[0]?.prep.amountMinor ?? 0} />
            <ResultRow label="Box fee" amount={quote.box.amountMinor} />
            {inputs.isPallet && <ResultRow label="Pallet fee" amount={quote.pallet.amountMinor} />}
            {quote.manual.amountMinor > 0 && (
              <ResultRow label="Manual fee" amount={quote.manual.amountMinor} />
            )}
          </div>

          <div className="mt-3 rounded border border-zinc-200 bg-white p-4 space-y-0">
            <ResultRow label="Total charged to seller" amount={quote.totalMinor} bold />
            <ResultRow
              label="Depo payout"
              amount={quote.handlingDepoMinor}
              sub={`${Math.round((quote.handlingDepoMinor / (quote.totalMinor || 1)) * 100)}% of total`}
            />
            <ResultRow
              label="Platform retention"
              amount={quote.platformRetentionMinor}
              sub={`${Math.round((quote.platformRetentionMinor / (quote.totalMinor || 1)) * 100)}% of total`}
            />
          </div>

          <p className="mt-2 text-xs text-zinc-400">
            Split uses current &quot;Depo Handling Split&quot; settings. No agreement or product
            overrides applied.
          </p>
        </div>
      </div>
    </section>
  );
}
