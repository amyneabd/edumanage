import { prisma } from "../utils/prisma.js";
import { createNotification, notifyParentsOfPupil } from "./notification.service.js";
import type { PostType } from "@prisma/client";

export class PostError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export function listPostsForClass(classId: string) {
  return prisma.post.findMany({
    where: { classId },
    include: {
      submissions: {
        include: { pupil: { include: { user: { select: { name: true, email: true } } } } },
        orderBy: { submittedAt: "desc" },
      },
      reads: { select: { pupilId: true, readAt: true } },
      _count: { select: { comments: true } },
    },
    orderBy: [{ pinnedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
  });
}

type ClassPost = Awaited<ReturnType<typeof listPostsForClass>>[number];

/** What a pupil sees of a post: their own submission only, and never who else has read it. */
export function toPupilPost({ submissions, reads, _count, ...post }: ClassPost, pupilId: string) {
  return {
    ...post,
    commentCount: _count.comments,
    readByMe: reads.some((r) => r.pupilId === pupilId),
    mySubmission: submissions.find((s) => s.pupilId === pupilId) ?? null,
  };
}

/** What a parent sees: the post and their child's submission, with no trace of class comments or reads. */
export function toParentPost({ submissions, reads: _reads, _count, ...post }: ClassPost, pupilId: string) {
  return { ...post, mySubmission: submissions.find((s) => s.pupilId === pupilId) ?? null };
}

/** What the class's teacher sees. */
export function toTeacherPost({ _count, ...post }: ClassPost) {
  return { ...post, commentCount: _count.comments };
}

/** Marks every post of the pupil's class as read. Called when the pupil opens the feed. */
export async function markClassPostsRead(pupilId: string) {
  const profile = await prisma.pupilProfile.findUnique({ where: { userId: pupilId }, select: { classId: true } });
  if (!profile?.classId) return;
  const unread = await prisma.post.findMany({
    where: { classId: profile.classId, reads: { none: { pupilId } } },
    select: { id: true },
  });
  if (unread.length === 0) return;
  await prisma.postRead.createMany({
    data: unread.map((p) => ({ postId: p.id, pupilId })),
    skipDuplicates: true,
  });
  // The bell shouldn't keep announcing posts the pupil has just seen.
  await prisma.notification.updateMany({
    where: { pupilId, type: "POST_PUBLISHED", read: false },
    data: { read: true },
  });
}

export async function countUnreadPosts(pupilId: string) {
  const profile = await prisma.pupilProfile.findUnique({ where: { userId: pupilId }, select: { classId: true } });
  if (!profile?.classId) return 0;
  return prisma.post.count({ where: { classId: profile.classId, reads: { none: { pupilId } } } });
}

export async function setPostOptions(
  postId: string,
  teacherId: string,
  input: { pinned?: boolean; commentsClosed?: boolean }
) {
  await getOwnedPost(postId, teacherId);
  return prisma.post.update({
    where: { id: postId },
    data: {
      pinnedAt: input.pinned === undefined ? undefined : input.pinned ? new Date() : null,
      commentsClosed: input.commentsClosed,
    },
  });
}

/** A file posted to several classes at once is stored once, so only delete it with its last post. */
export async function isPostFileStillUsed(fileUrl: string) {
  return (await prisma.post.count({ where: { fileUrl } })) > 0;
}

/** All posts across every class owned by this teacher, newest first (used by the admin dossier view). */
export function listPostsForTeacher(teacherId: string, take = 30) {
  return prisma.post.findMany({
    where: { class: { teacherId } },
    include: {
      class: { select: { id: true, name: true, type: true } },
      submissions: {
        include: { pupil: { include: { user: { select: { name: true, email: true } } } } },
        orderBy: { submittedAt: "desc" },
      },
    },
    orderBy: { createdAt: "desc" },
    take,
  });
}

async function getOwnedPost(postId: string, teacherId: string) {
  const post = await prisma.post.findUnique({ where: { id: postId }, include: { class: true } });
  if (!post || post.class.teacherId !== teacherId) throw new PostError("Publication introuvable.", 404);
  return post;
}

export async function updatePost(
  postId: string,
  teacherId: string,
  input: { content?: string; dueDate?: string; fileUrl?: string; fileName?: string; maxGrade?: number | null }
) {
  await getOwnedPost(postId, teacherId);

  const data: {
    content?: string | null;
    dueDate?: Date | null;
    fileUrl?: string;
    fileName?: string;
    maxGrade?: number | null;
    editedAt: Date;
  } = { editedAt: new Date() };

  if (input.content !== undefined) data.content = input.content === "" ? null : input.content;
  if (input.dueDate !== undefined) data.dueDate = input.dueDate === "" ? null : new Date(input.dueDate);
  if (input.fileUrl !== undefined) {
    data.fileUrl = input.fileUrl;
    data.fileName = input.fileName;
  }
  if (input.maxGrade !== undefined) data.maxGrade = input.maxGrade;

  return prisma.post.update({ where: { id: postId }, data });
}

export async function deletePost(postId: string, teacherId: string) {
  const post = await getOwnedPost(postId, teacherId);
  const attachments = await prisma.postComment.findMany({
    where: { postId, attachmentUrl: { not: null } },
    select: { attachmentUrl: true },
  });
  await prisma.post.delete({ where: { id: postId } });
  return { ...post, commentAttachmentUrls: attachments.map((a) => a.attachmentUrl!) };
}

export async function createPost(input: {
  classId: string;
  authorId: string;
  type: PostType;
  content?: string;
  fileUrl?: string;
  fileName?: string;
  dueDate?: string;
  maxGrade?: number | null;
}) {
  const post = await prisma.post.create({
    data: {
      classId: input.classId,
      authorId: input.authorId,
      type: input.type,
      content: input.content ?? null,
      fileUrl: input.fileUrl ?? null,
      fileName: input.fileName ?? null,
      dueDate: input.dueDate ? new Date(input.dueDate) : null,
      maxGrade: input.type === "EXAM" ? input.maxGrade ?? null : null,
    },
  });

  const pupils = await prisma.pupilProfile.findMany({
    where: { classId: input.classId, user: { status: "ACTIVE" } },
    include: { user: { select: { name: true } } },
  });
  const kind = input.type === "EXAM" ? "un nouvel examen" : input.type === "FILE" ? "un nouveau fichier" : "une nouvelle publication";
  for (const pupil of pupils) {
    await createNotification({
      pupilId: pupil.userId,
      type: "POST_PUBLISHED",
      title: input.type === "EXAM" ? "Nouvel examen" : "Nouvelle publication",
      body: `Votre enseignant a partagé ${kind}${input.content ? ` : "${input.content.slice(0, 60)}"` : "."}`,
      link: `/pupil/feed?post=${post.id}`,
      dedupeKey: `post-published:${post.id}`,
    });
    await notifyParentsOfPupil(pupil.userId, {
      type: "POST_PUBLISHED",
      title: "Nouvelle publication",
      body: `L'enseignant de ${pupil.user.name} a partagé ${kind}${input.content ? `: "${input.content.slice(0, 60)}"` : "."}`,
      link: "/parent/feed",
      dedupeKey: `post-published:${pupil.userId}:${post.id}`,
    });
  }

  return post;
}

export async function submitToExam(input: {
  postId: string;
  pupilId: string;
  fileUrl: string;
  fileName: string;
}) {
  const post = await prisma.post.findUnique({ where: { id: input.postId }, include: { class: true } });
  if (!post || post.type !== "EXAM") throw new PostError("Examen introuvable.", 404);

  const isResubmission = await prisma.postSubmission.findUnique({
    where: { postId_pupilId: { postId: input.postId, pupilId: input.pupilId } },
  });

  const submission = await prisma.postSubmission.upsert({
    where: { postId_pupilId: { postId: input.postId, pupilId: input.pupilId } },
    create: {
      postId: input.postId,
      pupilId: input.pupilId,
      fileUrl: input.fileUrl,
      fileName: input.fileName,
    },
    update: {
      fileUrl: input.fileUrl,
      fileName: input.fileName,
      submittedAt: new Date(),
      // A resubmitted file invalidates any prior grade until the teacher re-reviews it.
      grade: null,
      feedback: null,
      gradedAt: null,
    },
  });

  const pupil = await prisma.pupilProfile.findUnique({
    where: { userId: input.pupilId },
    include: { user: true },
  });

  await createNotification({
    teacherId: post.class.teacherId,
    type: "EXAM_SUBMISSION",
    title: isResubmission ? "Examen re-soumis" : "Examen soumis",
    body: `${pupil?.user.name ?? "Un élève"} a ${isResubmission ? "re-soumis" : "soumis"} "${
      post.content?.slice(0, 60) ?? "un examen"
    }".`,
    link: "/teacher/feed",
  });

  return submission;
}

export async function gradeSubmission(
  teacherId: string,
  submissionId: string,
  input: { grade: number | null; feedback?: string | null }
) {
  const submission = await prisma.postSubmission.findUnique({
    where: { id: submissionId },
    include: { post: { include: { class: true } }, pupil: { include: { user: true } } },
  });
  if (!submission || submission.post.class.teacherId !== teacherId) {
    throw new PostError("Soumission introuvable.", 404);
  }
  if (submission.post.type !== "EXAM") throw new PostError("Seules les soumissions d'examen peuvent être notées.", 400);

  if (input.grade !== null) {
    if (Number.isNaN(input.grade) || input.grade < 0) {
      throw new PostError("La note doit être un nombre positif ou nul.", 400);
    }
    if (submission.post.maxGrade !== null && input.grade > submission.post.maxGrade) {
      throw new PostError(`La note ne peut pas dépasser le maximum de ${submission.post.maxGrade}.`, 400);
    }
  }

  const graded = await prisma.postSubmission.update({
    where: { id: submissionId },
    data: {
      grade: input.grade,
      feedback: input.feedback === undefined ? undefined : input.feedback === "" ? null : input.feedback,
      gradedAt: input.grade === null ? null : new Date(),
    },
  });

  if (input.grade !== null) {
    const outOf = submission.post.maxGrade !== null ? `/${submission.post.maxGrade}` : "";
    await createNotification({
      pupilId: submission.pupilId,
      type: "EXAM_GRADED",
      title: "Examen noté",
      body: `${submission.post.content?.slice(0, 60) ?? "Examen"} : ${input.grade}${outOf}`,
      link: "/pupil/grades",
      dedupeKey: `exam-graded:${submissionId}`,
      collapse: true,
    });
  }
  return graded;
}

export async function getGradebook(teacherId: string, classId: string) {
  const klass = await prisma.class.findFirst({ where: { id: classId, teacherId } });
  if (!klass) throw new PostError("Classe introuvable.", 404);

  const [exams, pupils] = await Promise.all([
    prisma.post.findMany({
      where: { classId, type: "EXAM" },
      include: { submissions: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.pupilProfile.findMany({
      where: { classId, user: { status: "ACTIVE" } },
      include: { user: true },
      orderBy: { user: { name: "asc" } },
    }),
  ]);

  const examSummaries = exams.map((e) => {
    const graded = e.submissions.filter((s) => s.grade !== null);
    const average =
      graded.length > 0 ? graded.reduce((sum, s) => sum + (s.grade ?? 0), 0) / graded.length : null;
    return {
      id: e.id,
      content: e.content,
      dueDate: e.dueDate,
      maxGrade: e.maxGrade,
      submissionCount: e.submissions.length,
      gradedCount: graded.length,
      average,
    };
  });

  const rows = pupils.map((p) => {
    const grades = exams.map((e) => {
      const submission = e.submissions.find((s) => s.pupilId === p.userId);
      return {
        postId: e.id,
        maxGrade: e.maxGrade,
        submitted: !!submission,
        submissionId: submission?.id ?? null,
        grade: submission?.grade ?? null,
        feedback: submission?.feedback ?? null,
        gradedAt: submission?.gradedAt ?? null,
        submittedAt: submission?.submittedAt ?? null,
      };
    });

    const gradedEntries = grades.filter((g) => g.grade !== null && g.maxGrade);
    const percentAverage =
      gradedEntries.length > 0
        ? (gradedEntries.reduce((sum, g) => sum + (g.grade! / g.maxGrade!) * 100, 0) / gradedEntries.length)
        : null;

    return {
      pupilId: p.userId,
      name: p.user.name,
      email: p.user.email,
      grades,
      gradedCount: grades.filter((g) => g.grade !== null).length,
      percentAverage,
    };
  });

  return {
    classId,
    className: klass.name,
    exams: examSummaries,
    pupils: rows,
  };
}

export async function getOwnGrades(pupilId: string) {
  const submissions = await prisma.postSubmission.findMany({
    where: { pupilId, grade: { not: null } },
    include: { post: { include: { class: true } } },
    orderBy: { gradedAt: "desc" },
  });

  const graded = submissions.map((s) => ({
    submissionId: s.id,
    postId: s.postId,
    classId: s.post.classId,
    className: s.post.class.name,
    examTitle: s.post.content,
    dueDate: s.post.dueDate,
    grade: s.grade,
    maxGrade: s.post.maxGrade,
    percent: s.grade !== null && s.post.maxGrade ? (s.grade / s.post.maxGrade) * 100 : null,
    feedback: s.feedback,
    gradedAt: s.gradedAt,
    submittedAt: s.submittedAt,
  }));

  const withPercent = graded.filter((g) => g.percent !== null);
  const average = withPercent.length > 0 ? withPercent.reduce((sum, g) => sum + g.percent!, 0) / withPercent.length : null;

  const pendingCount = await prisma.postSubmission.count({
    where: { pupilId, grade: null },
  });

  return {
    average,
    gradedCount: graded.length,
    pendingCount,
    grades: graded,
  };
}
