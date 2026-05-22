import { NextResponse } from "next/server";
import { assertCronSecret } from "@/lib/cron-auth";
import { processUnusedLabels } from "@/lib/unused-labels";
import type { NextRequest } from "next/server";

export async function POST(req: NextRequest) {
  const unauthorized = assertCronSecret(req);
  if (unauthorized) return unauthorized;

  await processUnusedLabels(new Date());
  return NextResponse.json({ ok: true });
}
