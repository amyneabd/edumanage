import { prisma } from "../utils/prisma.js";
import type { AttachmentKind } from "@prisma/client";
import { createNotification } from "./notification.service.js";

export class MessageError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export interface AttachmentInput {
  url: string;
  name: string;
  kind: AttachmentKind;
}

export interface MessageInput {
  content?: string | null;
  attachment?: AttachmentInput | null;
}

const MAX_PAGE = 500;

/** One-line summary of a message for notifications and the inbox list. */
export function previewOf(input: { content?: string | null; attachmentKind?: AttachmentKind | null }): string {
  const text = input.content?.trim();
  if (text) return text.length > 80 ? `${text.slice(0, 80)}…` : text;
  if (input.attachmentKind === "AUDIO") return "Message vocal";
  if (input.attachmentKind === "IMAGE") return "Photo";
  return "Fichier";
}

async function getTeacherPupil(teacherId: string, pupilId: string) {
  const pupil = await prisma.pupilProfile.findFirst({
    where: { userId: pupilId, teacherId, user: { status: "ACTIVE" } },
    include: { user: { select: { name: true } }, class: { select: { name: true, type: true } } },
  });
  if (!pupil) throw new MessageError("Élève introuvable.", 404);
  return pupil;
}

async function getPupilTeacher(pupilId: string) {
  const pupil = await prisma.pupilProfile.findUnique({
    where: { userId: pupilId },
    include: { user: { select: { name: true } } },
  });
  const teacher = pupil
    ? await prisma.user.findUnique({ where: { id: pupil.teacherId }, select: { id: true, name: true } })
    : null;
  if (!pupil || !teacher) throw new MessageError("Enseignant introuvable.", 404);
  return { pupil, teacher };
}

async function loadMessages(teacherId: string, pupilId: string, limit: number) {
  const take = Math.min(Math.max(1, limit), MAX_PAGE);
  // One extra row tells the client whether older messages exist.
  const rows = await prisma.message.findMany({
    where: { teacherId, pupilId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: take + 1,
  });
  return { hasMore: rows.length > take, messages: rows.slice(0, take).reverse() };
}

function toMessageData(input: MessageInput) {
  const content = input.content?.trim() || null;
  if (!content && !input.attachment) throw new MessageError("Le message est vide.");
  return {
    content,
    attachmentUrl: input.attachment?.url ?? null,
    attachmentName: input.attachment?.name ?? null,
    attachmentKind: input.attachment?.kind ?? null,
  };
}

// --- Teacher side ---

/** Every active pupil of this teacher, most recent conversation first, then alphabetically. */
export async function listConversations(teacherId: string) {
  const [pupils, latest, unread] = await Promise.all([
    prisma.pupilProfile.findMany({
      where: { teacherId, user: { status: "ACTIVE" } },
      include: { user: { select: { name: true } }, class: { select: { id: true, name: true, type: true } } },
    }),
    prisma.message.findMany({
      where: { teacherId },
      distinct: ["pupilId"],
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    }),
    prisma.message.groupBy({
      by: ["pupilId"],
      where: { teacherId, fromTeacher: false, readAt: null },
      _count: { _all: true },
    }),
  ]);
  const latestByPupil = new Map(latest.map((m) => [m.pupilId, m]));
  const unreadByPupil = new Map(unread.map((u) => [u.pupilId, u._count._all]));

  return pupils
    .map((p) => {
      const last = latestByPupil.get(p.userId);
      return {
        pupilId: p.userId,
        name: p.user.name,
        classId: p.class?.id ?? null,
        className: p.class?.name ?? null,
        unread: unreadByPupil.get(p.userId) ?? 0,
        lastMessage: last
          ? { preview: previewOf(last), fromTeacher: last.fromTeacher, createdAt: last.createdAt }
          : null,
      };
    })
    .sort((a, b) => {
      const at = a.lastMessage?.createdAt.getTime() ?? 0;
      const bt = b.lastMessage?.createdAt.getTime() ?? 0;
      return bt - at || a.name.localeCompare(b.name, "fr");
    });
}

export async function getTeacherConversation(teacherId: string, pupilId: string, limit = 50) {
  const pupil = await getTeacherPupil(teacherId, pupilId);
  const page = await loadMessages(teacherId, pupilId, limit);
  return { with: { id: pupilId, name: pupil.user.name, className: pupil.class?.name ?? null }, ...page };
}

/** Throws unless this teacher may write to this pupil. Call before storing an upload. */
export async function assertTeacherCanMessage(teacherId: string, pupilId: string) {
  await getTeacherPupil(teacherId, pupilId);
}

export async function sendTeacherMessage(teacherId: string, pupilId: string, input: MessageInput) {
  await getTeacherPupil(teacherId, pupilId);
  const message = await prisma.message.create({
    data: { teacherId, pupilId, fromTeacher: true, ...toMessageData(input) },
  });
  const teacher = await prisma.user.findUnique({ where: { id: teacherId }, select: { name: true } });
  await createNotification({
    pupilId,
    type: "NEW_MESSAGE",
    title: `Message de ${teacher?.name ?? "votre enseignant"}`,
    body: previewOf(message),
    link: "/pupil/feed?tab=messages",
    dedupeKey: "messages",
    collapse: true,
  });
  return message;
}

export async function markTeacherConversationRead(teacherId: string, pupilId: string) {
  await prisma.$transaction([
    prisma.message.updateMany({
      where: { teacherId, pupilId, fromTeacher: false, readAt: null },
      data: { readAt: new Date() },
    }),
    prisma.notification.updateMany({
      where: { teacherId, dedupeKey: `messages:${pupilId}`, read: false },
      data: { read: true },
    }),
  ]);
}

export function countTeacherUnread(teacherId: string) {
  return prisma.message.count({
    where: { teacherId, fromTeacher: false, readAt: null, pupil: { user: { status: "ACTIVE" } } },
  });
}

// --- Pupil side ---

export async function getPupilConversation(pupilId: string, limit = 50) {
  const { teacher } = await getPupilTeacher(pupilId);
  const page = await loadMessages(teacher.id, pupilId, limit);
  return { with: { id: teacher.id, name: teacher.name, className: null }, ...page };
}

export async function sendPupilMessage(pupilId: string, input: MessageInput) {
  const { pupil, teacher } = await getPupilTeacher(pupilId);
  const message = await prisma.message.create({
    data: { teacherId: teacher.id, pupilId, fromTeacher: false, ...toMessageData(input) },
  });
  await createNotification({
    teacherId: teacher.id,
    type: "NEW_MESSAGE",
    title: `Message de ${pupil.user.name}`,
    body: previewOf(message),
    link: `/teacher/feed?tab=messages&pupil=${pupilId}`,
    dedupeKey: `messages:${pupilId}`,
    collapse: true,
  });
  return message;
}

export async function markPupilConversationRead(pupilId: string) {
  await prisma.$transaction([
    prisma.message.updateMany({
      where: { pupilId, fromTeacher: true, readAt: null },
      data: { readAt: new Date() },
    }),
    prisma.notification.updateMany({
      where: { pupilId, dedupeKey: "messages", read: false },
      data: { read: true },
    }),
  ]);
}

export function countPupilUnread(pupilId: string) {
  return prisma.message.count({ where: { pupilId, fromTeacher: true, readAt: null } });
}
