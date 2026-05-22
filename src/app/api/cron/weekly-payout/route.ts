import { NextResponse } from "next/server";
import { assertCronSecret } from "@/lib/cron-auth";
import { runWeeklyPayouts } from "@/lib/payout";
import type { NextRequest } from "next/server";

export async function POST(req: NextRequest) {
  const unauthorized = assertCronSecret(req);
  if (unauthorized) return unauthorized;

  await runWeeklyPayouts(new Date());
  return NextResponse.json({ ok: true });
}
