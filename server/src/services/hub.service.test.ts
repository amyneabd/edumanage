import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../utils/prisma.js";
import { addComment, deleteComment, listComments } from "./comment.service.js";
import {
  countPupilUnread,
  countTeacherUnread,
  getPupilConversation,
  getTeacherConversation,
  listConversations,
  markPupilConversationRead,
  markTeacherConversationRead,
  sendPupilMessage,
  sendTeacherMessage,
} from "./message.service.js";
import { listNotificationsForPupil } from "./notification.service.js";
import { getChildHome, getChildPosts, listChildrenForParent, listOwnLinks, requestParentLink } from "./parent.service.js";
import { onlyEnabledLinks, setParentAccountsEnabled } from "./parentAccess.service.js";
import {
  countUnreadPosts,
  createPost,
  deletePost,
  gradeSubmission,
  isPostFileStillUsed,
  listPostsForClass,
  markClassPostsRead,
  setPostOptions,
  submitToExam,
  toPupilPost,
} from "./post.service.js";

const TAG = `hub-${Date.now()}`;
let teacherId: string;
let otherTeacherId: string;
let classId: string;
let secondClassId: string;
let pupilA: string;
let pupilB: string;
let outsider: string;
let parentId: string;

async function makeTeacher(name: string) {
  const user = await prisma.user.create({
    data: {
      email: `${TAG}-${name}@example.com`,
      supabaseId: randomUUID(),
      name,
      role: "TEACHER",
      status: "ACTIVE",
      teacherProfile: { create: { teacherCode: `${name}${Date.now()}` } },
    },
  });
  return user.id;
}

async function makePupil(name: string, teacher: string, klass: string) {
  const user = await prisma.user.create({
    data: {
      email: `${TAG}-${name}@example.com`,
      supabaseId: randomUUID(),
      name,
      role: "PUPIL",
      status: "ACTIVE",
      pupilProfile: {
        create: { requestedType: "ITALIEN", teacherId: teacher, classId: klass, parentCode: `${name}${Date.now()}`.toUpperCase() },
      },
    },
  });
  return user.id;
}

const teacher = () => ({ id: teacherId, role: "TEACHER" as const });
const pupil = (id: string) => ({ id, role: "PUPIL" as const });

beforeAll(async () => {
  teacherId = await makeTeacher("HubTeacher");
  otherTeacherId = await makeTeacher("HubOther");
  classId = (await prisma.class.create({ data: { teacherId, name: "Italien A1", type: "ITALIEN" } })).id;
  secondClassId = (await prisma.class.create({ data: { teacherId, name: "Allemand A1", type: "ALLEMAND" } })).id;
  const otherClass = await prisma.class.create({ data: { teacherId: otherTeacherId, name: "Autre", type: "ANGLAIS" } });
  pupilA = await makePupil("Alice", teacherId, classId);
  pupilB = await makePupil("Bruno", teacherId, classId);
  outsider = await makePupil("Zoe", otherTeacherId, otherClass.id);
  const parent = await prisma.user.create({
    data: {
      email: `${TAG}-parent@example.com`,
      supabaseId: randomUUID(),
      name: "Parent",
      role: "PARENT",
      status: "ACTIVE",
      parentProfile: { create: {} },
    },
  });
  parentId = parent.id;
  await prisma.parentLink.create({ data: { parentId, pupilId: pupilA, teacherId, status: "ACTIVE" } });
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: { startsWith: TAG } } });
  await prisma.$disconnect();
});

describe("private messages", () => {
  it("delivers both ways, tracks unread, and collapses notifications to one row", async () => {
    await sendPupilMessage(pupilA, { content: "Bonjour" });
    await sendPupilMessage(pupilA, {
      attachment: { url: "/uploads/x.webm", name: "x.webm", kind: "AUDIO" },
    });
    expect(await countTeacherUnread(teacherId)).toBe(2);

    const inbox = await listConversations(teacherId);
    expect(inbox.map((c) => c.pupilId)).toEqual([pupilA, pupilB]);
    expect(inbox[0]).toMatchObject({ unread: 2, lastMessage: { preview: "Message vocal", fromTeacher: false } });

    const rows = await prisma.notification.findMany({ where: { teacherId, type: "NEW_MESSAGE" } });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ body: "Message vocal", read: false });

    await markTeacherConversationRead(teacherId, pupilA);
    expect(await countTeacherUnread(teacherId)).toBe(0);
    expect((await prisma.notification.findUnique({ where: { id: rows[0]!.id } }))!.read).toBe(true);

    await sendTeacherMessage(teacherId, pupilA, { content: "Ciao" });
    expect(await countPupilUnread(pupilA)).toBe(1);
    expect((await listNotificationsForPupil(pupilA)).unreadCount).toBe(1);
    await markPupilConversationRead(pupilA);
    expect(await countPupilUnread(pupilA)).toBe(0);
    expect((await listNotificationsForPupil(pupilA)).unreadCount).toBe(0);

    const conversation = await getPupilConversation(pupilA);
    expect(conversation.messages.map((m) => m.content)).toEqual(["Bonjour", null, "Ciao"]);
    expect(conversation.messages[2]!.readAt).not.toBeNull();
  });

  it("pages from the newest message", async () => {
    const page = await getTeacherConversation(teacherId, pupilA, 1);
    expect(page.hasMore).toBe(true);
    expect(page.messages.map((m) => m.content)).toEqual(["Ciao"]);
  });

  it("refuses empty messages and other teachers' pupils", async () => {
    await expect(sendPupilMessage(pupilA, { content: "   " })).rejects.toThrow("vide");
    await expect(sendTeacherMessage(teacherId, outsider, { content: "x" })).rejects.toMatchObject({ status: 404 });
    await expect(getTeacherConversation(otherTeacherId, pupilA)).rejects.toMatchObject({ status: 404 });
  });
});

describe("posts, comments and reads", () => {
  it("notifies pupils, records reads, and hides classmates' reads from pupils", async () => {
    const post = await createPost({ classId, authorId: teacherId, type: "TEXT", content: "Devoir" });
    expect(await countUnreadPosts(pupilA)).toBe(1);
    expect((await listNotificationsForPupil(pupilB)).items[0]).toMatchObject({ type: "POST_PUBLISHED" });

    await markClassPostsRead(pupilA);
    await markClassPostsRead(pupilA);
    expect(await countUnreadPosts(pupilA)).toBe(0);
    expect((await listNotificationsForPupil(pupilA)).items[0]).toMatchObject({ type: "POST_PUBLISHED", read: true });
    expect(await countUnreadPosts(pupilB)).toBe(1);

    const [row] = await listPostsForClass(classId);
    expect(row!.reads.map((r) => r.pupilId)).toEqual([pupilA]);
    const asB = toPupilPost(row!, pupilB);
    expect(asB.readByMe).toBe(false);
    expect(asB).not.toHaveProperty("reads");
    expect(asB).not.toHaveProperty("submissions");
    await deletePost(post.id, teacherId);
  });

  it("lets the class comment, and replies notify only pupils in the thread", async () => {
    const post = await createPost({ classId, authorId: teacherId, type: "TEXT", content: "Question ?" });
    const mine = await addComment(pupil(pupilA), post.id, { content: "Je n'ai pas compris" });
    await addComment(teacher(), post.id, { content: "Voici" });

    const commentNotifs = await prisma.notification.findMany({ where: { dedupeKey: `comments:${post.id}` } });
    expect(commentNotifs.map((n) => n.pupilId ?? n.teacherId).sort()).toEqual([pupilA, teacherId].sort());

    const comments = await listComments(pupil(pupilB), post.id);
    expect(comments.map((c) => c.content)).toEqual(["Je n'ai pas compris", "Voici"]);
    expect(comments[0]!.author).not.toHaveProperty("email");

    await expect(listComments(pupil(outsider), post.id)).rejects.toMatchObject({ status: 404 });
    await expect(listComments({ id: otherTeacherId, role: "TEACHER" }, post.id)).rejects.toMatchObject({ status: 404 });
    await expect(listComments({ id: parentId, role: "PARENT" }, post.id)).rejects.toMatchObject({ status: 404 });
    await expect(deleteComment(pupil(pupilB), mine.id)).rejects.toMatchObject({ status: 404 });
    await deleteComment(teacher(), mine.id);

    await setPostOptions(post.id, teacherId, { commentsClosed: true });
    await expect(addComment(pupil(pupilB), post.id, { content: "?" })).rejects.toMatchObject({ status: 403 });
    await expect(setPostOptions(post.id, otherTeacherId, { pinned: true })).rejects.toMatchObject({ status: 404 });
    await deletePost(post.id, teacherId);
  });

  it("puts pinned posts first and keeps a shared file until its last post is gone", async () => {
    const file = { fileUrl: `/uploads/${TAG}.pdf`, fileName: "a.pdf" };
    const older = await createPost({ classId, authorId: teacherId, type: "FILE", ...file });
    const copy = await createPost({ classId: secondClassId, authorId: teacherId, type: "FILE", ...file });
    const newer = await createPost({ classId, authorId: teacherId, type: "TEXT", content: "Récent" });
    await setPostOptions(older.id, teacherId, { pinned: true });
    expect((await listPostsForClass(classId)).map((p) => p.id)).toEqual([older.id, newer.id]);

    await deletePost(older.id, teacherId);
    expect(await isPostFileStillUsed(file.fileUrl)).toBe(true);
    await deletePost(copy.id, teacherId);
    expect(await isPostFileStillUsed(file.fileUrl)).toBe(false);
  });

  it("tells the pupil when an exam is graded", async () => {
    const exam = await createPost({ classId, authorId: teacherId, type: "EXAM", content: "Test 1", maxGrade: 20 });
    const submission = await submitToExam({ postId: exam.id, pupilId: pupilA, fileUrl: "/u", fileName: "u.pdf" });
    await gradeSubmission(teacherId, submission.id, { grade: 15 });
    const { items } = await listNotificationsForPupil(pupilA);
    expect(items.find((n) => n.type === "EXAM_GRADED")?.body).toBe("Test 1 : 15/20");
  });
});

describe("parent accounts switch", () => {
  it("never shows parents comments or reads", async () => {
    const posts = await getChildPosts(parentId, pupilA);
    expect(posts.length).toBeGreaterThan(0);
    for (const key of ["comments", "commentCount", "reads", "_count", "submissions"]) {
      expect(posts[0]).not.toHaveProperty(key);
    }
  });

  it("pauses access, requests and notifications when off, and restores them when back on", async () => {
    const code = (await prisma.pupilProfile.findUnique({ where: { userId: pupilB } }))!.parentCode;
    await setParentAccountsEnabled(teacherId, false);

    expect(await listChildrenForParent(parentId)).toEqual([]);
    expect((await listOwnLinks(parentId))[0]).toMatchObject({ status: "ACTIVE", paused: true });
    await expect(getChildHome(parentId, pupilA)).rejects.toMatchObject({ status: 403 });
    await expect(requestParentLink(parentId, code)).rejects.toMatchObject({ status: 403 });

    const before = await prisma.notification.count({ where: { parentId } });
    await createPost({ classId, authorId: teacherId, type: "TEXT", content: "Sans parents" });
    expect(await prisma.notification.count({ where: { parentId } })).toBe(before);

    await setParentAccountsEnabled(teacherId, true);
    expect(await listChildrenForParent(parentId)).toHaveLength(1);
    expect(await onlyEnabledLinks([{ teacherId }, { teacherId: "missing" }])).toHaveLength(1);
    await createPost({ classId, authorId: teacherId, type: "TEXT", content: "Avec parents" });
    expect(await prisma.notification.count({ where: { parentId } })).toBe(before + 1);
  });
});
