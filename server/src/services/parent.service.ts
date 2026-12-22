import { prisma } from "../utils/prisma.js";
import { createNotification } from "./notification.service.js";
import { getOwnAttendanceCalendar } from "./attendance.service.js";
import { getOwnLedger, getOwnPaymentHistory } from "./payment.service.js";
import { getOwnGrades, listPostsForClass, toParentPost } from "./post.service.js";
import { onlyEnabledLinks, parentAccountsEnabled } from "./parentAccess.service.js";
import { getHomeSnapshot, getPupilProfileWithClass } from "./pupil.service.js";
import { getClassScheduleView } from "./vacation.service.js";

export class ParentError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

const safeUserSelect = {
  id: true,
  name: true,
  email: true,
  status: true,
  createdAt: true,
} as const;

export async function requestParentLink(parentId: string, parentCode: string) {
  const pupil = await prisma.pupilProfile.findUnique({
    where: { parentCode: parentCode.toUpperCase() },
    include: { user: true },
  });
  if (!pupil) throw new ParentError("Aucun élève trouvé avec ce code parent.", 404);
  if (!(await parentAccountsEnabled(pupil.teacherId))) {
    throw new ParentError("L'enseignant de cet élève n'utilise pas les comptes parents.", 403);
  }

  const existing = await prisma.parentLink.findUnique({
    where: { parentId_pupilId: { parentId, pupilId: pupil.userId } },
  });
  if (existing) {
    if (existing.status === "PENDING") {
      throw new ParentError("Vous avez déjà une demande en attente pour cet élève.", 409);
    }
    if (existing.status === "ACTIVE") {
      throw new ParentError("Cet élève est déjà lié à votre compte.", 409);
    }
  }

  const link = existing
    ? await prisma.parentLink.update({
        where: { id: existing.id },
        data: { status: "PENDING", requestedAt: new Date(), respondedAt: null },
      })
    : await prisma.parentLink.create({
        data: { parentId, pupilId: pupil.userId, teacherId: pupil.teacherId },
      });

  const parent = await prisma.user.findUnique({ where: { id: parentId } });

  await createNotification({
    teacherId: pupil.teacherId,
    type: "PARENT_REQUEST",
    title: "Nouvelle demande de lien parent",
    body: `${parent?.name ?? "Un parent"} souhaite être associé à ${pupil.user.name}.`,
    link: pupil.classId ? `/teacher/classes/${pupil.classId}` : "/teacher/classes",
    dedupeKey: `parent-request:${link.id}`,
  });

  return link;
}

export async function listChildrenForParent(parentId: string) {
  const links = await prisma.parentLink.findMany({
    where: { parentId, status: "ACTIVE" },
    include: {
      pupil: {
        include: { user: { select: safeUserSelect }, class: true },
      },
    },
    orderBy: { requestedAt: "asc" },
  });
  return onlyEnabledLinks(links);
}

/** `paused` marks links whose teacher has turned parent accounts off. */
export async function listOwnLinks(parentId: string) {
  const links = await prisma.parentLink.findMany({
    where: { parentId },
    include: {
      pupil: { include: { user: { select: safeUserSelect } } },
    },
    orderBy: { requestedAt: "desc" },
  });
  const enabled = new Set((await onlyEnabledLinks(links)).map((l) => l.id));
  return links.map((l) => ({ ...l, paused: !enabled.has(l.id) }));
}

async function assertActiveLink(parentId: string, pupilId: string) {
  const link = await prisma.parentLink.findUnique({
    where: { parentId_pupilId: { parentId, pupilId } },
  });
  if (!link || link.status !== "ACTIVE") {
    throw new ParentError("Vous n'avez pas accès à cet élève.", 403);
  }
  if (!(await parentAccountsEnabled(link.teacherId))) {
    throw new ParentError("L'enseignant de cet élève n'utilise pas les comptes parents.", 403);
  }
}

export async function getChildHome(parentId: string, pupilId: string) {
  await assertActiveLink(parentId, pupilId);
  return getHomeSnapshot(pupilId);
}

export async function getChildSchedule(parentId: string, pupilId: string) {
  await assertActiveLink(parentId, pupilId);
  const profile = await getPupilProfileWithClass(pupilId);
  if (!profile?.class) throw new ParentError("L'élève n'est pas encore assigné à une classe.", 404);
  const view = await getClassScheduleView(profile.classId!, profile.class.teacher.userId);
  return { className: profile.class.name, ...view };
}

export async function getChildAttendance(parentId: string, pupilId: string, period?: string) {
  await assertActiveLink(parentId, pupilId);
  return getOwnAttendanceCalendar(pupilId, period);
}

export async function getChildPayments(parentId: string, pupilId: string) {
  await assertActiveLink(parentId, pupilId);
  return getOwnPaymentHistory(pupilId);
}

export async function getChildLedger(parentId: string, pupilId: string) {
  await assertActiveLink(parentId, pupilId);
  return getOwnLedger(pupilId);
}

export async function getChildGrades(parentId: string, pupilId: string) {
  await assertActiveLink(parentId, pupilId);
  return getOwnGrades(pupilId);
}

export async function getChildPosts(parentId: string, pupilId: string) {
  await assertActiveLink(parentId, pupilId);
  const profile = await getPupilProfileWithClass(pupilId);
  if (!profile?.classId) throw new ParentError("L'élève n'est pas encore assigné à une classe.", 404);
  const items = await listPostsForClass(profile.classId);
  return items.map((p) => toParentPost(p, pupilId));
}

// --- Teacher-side approval ---

export async function listParentRequestsForClass(teacherId: string, classId: string) {
  if (!(await parentAccountsEnabled(teacherId))) return [];
  return prisma.parentLink.findMany({
    where: { teacherId, status: "PENDING", pupil: { classId } },
    include: {
      parent: { include: { user: { select: safeUserSelect } } },
      pupil: { include: { user: { select: safeUserSelect } } },
    },
    orderBy: { requestedAt: "asc" },
  });
}

// All pending parent-link requests for this teacher, regardless of whether the
// pupil has been assigned to a class yet. listParentRequestsForClass alone would
// leave requests for not-yet-assigned pupils with nowhere to be approved.
export async function listAllParentRequests(teacherId: string) {
  if (!(await parentAccountsEnabled(teacherId))) return [];
  return prisma.parentLink.findMany({
    where: { teacherId, status: "PENDING" },
    include: {
      parent: { include: { user: { select: safeUserSelect } } },
      pupil: { include: { user: { select: safeUserSelect }, class: true } },
    },
    orderBy: { requestedAt: "asc" },
  });
}

export async function respondToParentLink(teacherId: string, linkId: string, approve: boolean) {
  const link = await prisma.parentLink.findFirst({ where: { id: linkId, teacherId } });
  if (!link) throw new ParentError("Demande introuvable.", 404);
  if (link.status !== "PENDING") throw new ParentError("Cette demande a déjà été traitée.", 400);
  if (!(await parentAccountsEnabled(teacherId))) throw new ParentError("Les comptes parents sont désactivés.", 403);

  return prisma.parentLink.update({
    where: { id: linkId },
    data: { status: approve ? "ACTIVE" : "REJECTED", respondedAt: new Date() },
  });
}
