import { prisma } from "../utils/prisma.js";
import type { Role } from "@prisma/client";
import { createNotification } from "./notification.service.js";
import { previewOf, type MessageInput } from "./message.service.js";
import { PostError } from "./post.service.js";

export interface CommentViewer {
  id: string;
  role: Role;
}

const authorSelect = { select: { id: true, name: true, role: true } } as const;

/** Loads a post only if the viewer is its teacher or a pupil of its class. Parents never see comments. */
export async function getCommentablePost(viewer: CommentViewer, postId: string) {
  const post = await prisma.post.findUnique({
    where: { id: postId },
    include: { class: { select: { teacherId: true } } },
  });
  if (!post) throw new PostError("Publication introuvable.", 404);
  if (viewer.role === "TEACHER" && post.class.teacherId === viewer.id) return post;
  if (viewer.role === "PUPIL") {
    const inClass = await prisma.pupilProfile.findFirst({ where: { userId: viewer.id, classId: post.classId } });
    if (inClass) return post;
  }
  throw new PostError("Publication introuvable.", 404);
}

/** Throws unless the viewer may comment. Call before storing an upload. */
export async function assertCanComment(viewer: CommentViewer, postId: string) {
  const post = await getCommentablePost(viewer, postId);
  if (post.commentsClosed && viewer.role !== "TEACHER") {
    throw new PostError("Les commentaires sont fermés pour cette publication.", 403);
  }
  return post;
}

export async function listComments(viewer: CommentViewer, postId: string) {
  await getCommentablePost(viewer, postId);
  return prisma.postComment.findMany({
    where: { postId },
    include: { author: authorSelect },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
}

export async function addComment(viewer: CommentViewer, postId: string, input: MessageInput) {
  const post = await assertCanComment(viewer, postId);
  const content = input.content?.trim() || null;
  if (!content && !input.attachment) throw new PostError("Le commentaire est vide.");

  const comment = await prisma.postComment.create({
    data: {
      postId,
      authorId: viewer.id,
      content,
      attachmentUrl: input.attachment?.url ?? null,
      attachmentName: input.attachment?.name ?? null,
      attachmentKind: input.attachment?.kind ?? null,
    },
    include: { author: authorSelect },
  });

  const base = {
    type: "NEW_COMMENT" as const,
    title: `${comment.author.name} a commenté`,
    body: previewOf(comment),
    dedupeKey: `comments:${postId}`,
    collapse: true,
  };

  if (viewer.role === "PUPIL") {
    await createNotification({
      ...base,
      teacherId: post.class.teacherId,
      link: `/teacher/feed?class=${post.classId}&post=${postId}`,
    });
  } else {
    // A teacher's reply goes to the pupils already in the thread, not the whole class.
    const participants = await prisma.postComment.findMany({
      where: { postId, author: { role: "PUPIL", pupilProfile: { classId: post.classId } } },
      distinct: ["authorId"],
      select: { authorId: true },
    });
    for (const { authorId } of participants) {
      await createNotification({ ...base, pupilId: authorId, link: `/pupil/feed?post=${postId}` });
    }
  }
  return comment;
}

/** Pupils may delete their own comments; the class's teacher may delete any. */
export async function deleteComment(viewer: CommentViewer, commentId: string) {
  const comment = await prisma.postComment.findUnique({
    where: { id: commentId },
    include: { post: { include: { class: { select: { teacherId: true } } } } },
  });
  const allowed =
    comment &&
    (viewer.role === "TEACHER" ? comment.post.class.teacherId === viewer.id : comment.authorId === viewer.id);
  if (!allowed) throw new PostError("Commentaire introuvable.", 404);
  await prisma.postComment.delete({ where: { id: commentId } });
  return comment;
}
