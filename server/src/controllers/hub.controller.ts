import path from "node:path";
import type { Request, Response } from "express";
import { z } from "zod";
import { MESSAGE_MIME_EXTENSIONS } from "../middleware/upload.middleware.js";
import {
  addComment,
  assertCanComment,
  deleteComment,
  listComments,
  type CommentViewer,
} from "../services/comment.service.js";
import {
  MessageError,
  assertTeacherCanMessage,
  countPupilUnread,
  countTeacherUnread,
  getPupilConversation,
  getTeacherConversation,
  listConversations,
  markPupilConversationRead,
  markTeacherConversationRead,
  sendPupilMessage,
  sendTeacherMessage,
  type AttachmentInput,
} from "../services/message.service.js";
import { PostError, countUnreadPosts, markClassPostsRead } from "../services/post.service.js";
import { deleteFile, saveFile } from "../utils/storage.js";

/** Wraps a handler so expected service errors become JSON responses. */
function handle(fn: (req: Request, res: Response) => Promise<void>) {
  return async (req: Request, res: Response) => {
    try {
      await fn(req, res);
    } catch (err) {
      if (err instanceof MessageError || err instanceof PostError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      throw err;
    }
  };
}

const contentSchema = z.string().max(4000).optional();

function readContent(req: Request): string | undefined {
  const parsed = contentSchema.safeParse(req.body?.content);
  if (!parsed.success) throw new MessageError("Le texte est trop long (4000 caractères maximum).");
  return parsed.data;
}

async function storeAttachment(file: Express.Multer.File | undefined): Promise<AttachmentInput | null> {
  if (!file) return null;
  const extension = MESSAGE_MIME_EXTENSIONS[file.mimetype] ?? "";
  const saved = await saveFile(file.buffer, `attachment${extension}`, file.mimetype);
  const kind = file.mimetype.startsWith("audio/") ? "AUDIO" : file.mimetype.startsWith("image/") ? "IMAGE" : "FILE";
  return { url: saved.url, name: path.basename(file.originalname).slice(0, 200), kind };
}

function requestedLimit(req: Request): number {
  const limit = Number(req.query.limit);
  return Number.isInteger(limit) && limit > 0 ? limit : 50;
}

function viewer(req: Request): CommentViewer {
  return { id: req.user!.id, role: req.user!.role };
}

// --- Private messages: teacher ---

export const conversationsHandler = handle(async (req, res) => {
  res.json(await listConversations(req.user!.id));
});

export const teacherConversationHandler = handle(async (req, res) => {
  res.json(await getTeacherConversation(req.user!.id, req.params.pupilId as string, requestedLimit(req)));
});

export const sendTeacherMessageHandler = handle(async (req, res) => {
  const pupilId = req.params.pupilId as string;
  const content = readContent(req);
  await assertTeacherCanMessage(req.user!.id, pupilId);
  const attachment = await storeAttachment(req.file);
  res.status(201).json(await sendTeacherMessage(req.user!.id, pupilId, { content, attachment }));
});

export const readTeacherConversationHandler = handle(async (req, res) => {
  await markTeacherConversationRead(req.user!.id, req.params.pupilId as string);
  res.status(204).send();
});

export const teacherUnreadHandler = handle(async (req, res) => {
  res.json({ messages: await countTeacherUnread(req.user!.id), posts: 0 });
});

// --- Private messages: pupil ---

export const pupilConversationHandler = handle(async (req, res) => {
  res.json(await getPupilConversation(req.user!.id, requestedLimit(req)));
});

export const sendPupilMessageHandler = handle(async (req, res) => {
  const content = readContent(req);
  const attachment = await storeAttachment(req.file);
  res.status(201).json(await sendPupilMessage(req.user!.id, { content, attachment }));
});

export const readPupilConversationHandler = handle(async (req, res) => {
  await markPupilConversationRead(req.user!.id);
  res.status(204).send();
});

export const pupilUnreadHandler = handle(async (req, res) => {
  const [messages, posts] = await Promise.all([countPupilUnread(req.user!.id), countUnreadPosts(req.user!.id)]);
  res.json({ messages, posts });
});

export const markPostsReadHandler = handle(async (req, res) => {
  await markClassPostsRead(req.user!.id);
  res.status(204).send();
});

// --- Comments: shared by teacher and pupil routers ---

export const listCommentsHandler = handle(async (req, res) => {
  res.json(await listComments(viewer(req), req.params.postId as string));
});

export const addCommentHandler = handle(async (req, res) => {
  const postId = req.params.postId as string;
  const content = readContent(req);
  await assertCanComment(viewer(req), postId);
  const attachment = await storeAttachment(req.file);
  res.status(201).json(await addComment(viewer(req), postId, { content, attachment }));
});

export const deleteCommentHandler = handle(async (req, res) => {
  const comment = await deleteComment(viewer(req), req.params.commentId as string);
  if (comment.attachmentUrl) await deleteFile(path.basename(comment.attachmentUrl));
  res.status(204).send();
});
