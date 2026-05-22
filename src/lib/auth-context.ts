import { cookies } from "next/headers";
import { prisma } from "./prisma";

const COOKIE = "prototype_user";

export async function getSessionUser() {
  const jar = await cookies();
  const id = jar.get(COOKIE)?.value;
  if (!id) return null;
  return prisma.user.findUnique({ where: { id } });
}

export async function listUsersForSwitcher() {
  return prisma.user.findMany({
    orderBy: { email: "asc" },
    select: { id: true, email: true, role: true, name: true },
  });
}
