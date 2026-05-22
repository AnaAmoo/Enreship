import { NextResponse } from "next/server";
import { assertCronSecret } from "@/lib/cron-auth";
import { generateInvoiceStatements } from "@/lib/invoice";
import type { NextRequest } from "next/server";

export async function POST(req: NextRequest) {
  const unauthorized = assertCronSecret(req);
  if (unauthorized) return unauthorized;

  const asOf = new Date();
  const periodEnd = asOf;
  const periodStart = new Date(asOf);
  periodStart.setUTCDate(periodStart.getUTCDate() - 7);

  await generateInvoiceStatements(periodStart, periodEnd);
  return NextResponse.json({ ok: true, periodStart, periodEnd });
}
