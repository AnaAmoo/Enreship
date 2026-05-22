import { prisma } from "./prisma";

export async function getWalletBalanceMinor(userId: string): Promise<number> {
  const agg = await prisma.walletLedgerEntry.aggregate({
    where: { userId },
    _sum: { deltaMinor: true },
  });
  return agg._sum.deltaMinor ?? 0;
}
