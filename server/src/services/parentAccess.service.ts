import { prisma } from "../utils/prisma.js";

/** Whether this teacher uses parent accounts at all (chosen at sign-up, editable in Settings). */
export async function parentAccountsEnabled(teacherId: string): Promise<boolean> {
  const profile = await prisma.teacherProfile.findUnique({
    where: { userId: teacherId },
    select: { parentAccountsEnabled: true },
  });
  return profile?.parentAccountsEnabled ?? false;
}

/** Drops links whose teacher has turned parent accounts off. The links themselves are kept in the database. */
export async function onlyEnabledLinks<T extends { teacherId: string }>(links: T[]): Promise<T[]> {
  if (links.length === 0) return links;
  const enabled = await prisma.teacherProfile.findMany({
    where: { userId: { in: [...new Set(links.map((l) => l.teacherId))] }, parentAccountsEnabled: true },
    select: { userId: true },
  });
  const enabledIds = new Set(enabled.map((t) => t.userId));
  return links.filter((l) => enabledIds.has(l.teacherId));
}

export async function setParentAccountsEnabled(teacherId: string, enabled: boolean) {
  return prisma.teacherProfile.update({
    where: { userId: teacherId },
    data: { parentAccountsEnabled: enabled },
    select: { parentAccountsEnabled: true },
  });
}
