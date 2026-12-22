import path from "node:path";
import type { Request, Response } from "express";
import { z } from "zod";
import { prisma } from "../utils/prisma.js";
import { saveFile, deleteFile } from "../utils/storage.js";
import {
  ClassError,
  assignPupilToClass,
  createClass,
  getClassDetail,
  listClassesForTeacher,
  listPupilRequests,
  rejectPupilRequest,
  removePupilFromClass,
  updateClassFee,
  updateClassType,
  updateSchedule,
} from "../services/class.service.js";
import {
  PaymentError,
  getLedger,
  getLedgerSummary,
  getPaymentSummary,
  getPupilLedger,
  getPupilPaymentHistory,
  setPaymentStatus,
} from "../services/payment.service.js";
import {
  PostError,
  createPost,
  deletePost,
  getGradebook,
  gradeSubmission,
  isPostFileStillUsed,
  listPostsForClass,
  setPostOptions,
  toTeacherPost,
  updatePost,
} from "../services/post.service.js";
import { SwapError, listSwapRequestsForTeacher, respondToSwapRequest } from "../services/swap.service.js";
import {
  ParentError,
  listAllParentRequests,
  listParentRequestsForClass,
  respondToParentLink,
} from "../services/parent.service.js";
import { setParentAccountsEnabled } from "../services/parentAccess.service.js";
import { getActiveVacationPeriod, getVacationScheduleEntries } from "../services/vacation.service.js";

function handleServiceError(err: unknown, res: Response) {
  if (
    err instanceof ClassError ||
    err instanceof PaymentError ||
    err instanceof PostError ||
    err instanceof SwapError ||
    err instanceof ParentError
  ) {
    res.status(err.status).json({ error: err.message });
    return true;
  }
  return false;
}

export async function overview(req: Request, res: Response) {
  const teacherId = req.user!.id;

  const [classes, pupilCount, teacherProfile] = await Promise.all([
    prisma.class.findMany({
      where: { teacherId },
      include: { _count: { select: { pupils: true } }, scheduleSlots: true },
    }),
    prisma.pupilProfile.count({ where: { teacherId, classId: { not: null }, user: { status: "ACTIVE" } } }),
    prisma.teacherProfile.findUnique({ where: { userId: teacherId } }),
  ]);

  const distribution = classes.map((c) => ({
    classId: c.id,
    name: c.name,
    type: c.type,
    pupilCount: c._count.pupils,
  }));

  const activeVacation = await getActiveVacationPeriod(teacherId);
  const schedule = activeVacation
    ? await getVacationScheduleEntries(teacherId)
    : classes.flatMap((c) =>
        c.scheduleSlots.map((s) => ({
          classId: c.id,
          className: c.name,
          classType: c.type,
          dayOfWeek: s.dayOfWeek,
          startTime: s.startTime,
          endTime: s.endTime,
        }))
      );

  const paymentSummary = await getPaymentSummary(teacherId);
  const pendingRequests = await prisma.pupilProfile.count({
    where: { teacherId, classId: null, user: { status: "PENDING" } },
  });

  res.json({
    teacherCode: teacherProfile?.teacherCode,
    pupilCount,
    classCount: classes.length,
    distribution,
    schedule,
    paymentSummary,
    pendingRequests,
  });
}

export async function listClasses(req: Request, res: Response) {
  const classes = await listClassesForTeacher(req.user!.id);
  res.json(classes);
}

const classTypeSchema = z.enum(["ITALIEN", "ALLEMAND", "ANGLAIS"]);

const createClassSchema = z.object({
  name: z.string().min(1),
  type: classTypeSchema,
  monthlyFee: z.number().min(0).max(100000).nullable().optional(),
});

export async function createClassHandler(req: Request, res: Response) {
  const parsed = createClassSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Entrée invalide" });
    return;
  }
  const klass = await createClass(req.user!.id, parsed.data.name, parsed.data.type, parsed.data.monthlyFee);
  res.status(201).json(klass);
}

const feeSchema = z.object({ monthlyFee: z.number().min(0).max(100000).nullable() });

export async function updateClassFeeHandler(req: Request, res: Response) {
  const parsed = feeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Entrée invalide" });
    return;
  }
  try {
    const klass = await updateClassFee(req.user!.id, req.params.id as string, parsed.data.monthlyFee);
    res.json(klass);
  } catch (err) {
    if (!handleServiceError(err, res)) throw err;
  }
}

const typeSchema = z.object({ type: classTypeSchema });

export async function updateClassTypeHandler(req: Request, res: Response) {
  const parsed = typeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Entrée invalide" });
    return;
  }
  try {
    res.json(await updateClassType(req.user!.id, req.params.id as string, parsed.data.type));
  } catch (err) {
    if (!handleServiceError(err, res)) throw err;
  }
}

const settingsSchema = z.object({ parentAccountsEnabled: z.boolean() });

export async function updateSettingsHandler(req: Request, res: Response) {
  const parsed = settingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Entrée invalide" });
    return;
  }
  res.json(await setParentAccountsEnabled(req.user!.id, parsed.data.parentAccountsEnabled));
}

export async function classDetail(req: Request, res: Response) {
  try {
    const klass = await getClassDetail(req.user!.id, req.params.id as string);
    res.json(klass);
  } catch (err) {
    if (!handleServiceError(err, res)) throw err;
  }
}

const scheduleSchema = z.object({
  slots: z.array(
    z.object({
      dayOfWeek: z.number().min(0).max(6),
      startTime: z.string(),
      endTime: z.string(),
    })
  ),
});

export async function updateScheduleHandler(req: Request, res: Response) {
  const parsed = scheduleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Entrée invalide" });
    return;
  }
  try {
    const klass = await updateSchedule(req.user!.id, req.params.id as string, parsed.data.slots);
    res.json(klass);
  } catch (err) {
    if (!handleServiceError(err, res)) throw err;
  }
}

export async function deletePupilFromClass(req: Request, res: Response) {
  try {
    await removePupilFromClass(req.user!.id, req.params.id as string, req.params.pupilId as string);
    res.status(204).send();
  } catch (err) {
    if (!handleServiceError(err, res)) throw err;
  }
}

export async function pupilRequests(req: Request, res: Response) {
  const requests = await listPupilRequests(req.user!.id);
  res.json(
    requests.map((r) => ({
      pupilId: r.userId,
      name: r.user.name,
      email: r.user.email,
      requestedType: r.requestedType,
      createdAt: r.user.createdAt,
    }))
  );
}

const assignSchema = z.object({ classId: z.string().min(1) });

export async function assignPupilRequest(req: Request, res: Response) {
  const parsed = assignSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Entrée invalide" });
    return;
  }
  try {
    await assignPupilToClass(req.user!.id, req.params.pupilId as string, parsed.data.classId);
    res.status(204).send();
  } catch (err) {
    if (!handleServiceError(err, res)) throw err;
  }
}

export async function rejectPupilRequestHandler(req: Request, res: Response) {
  try {
    await rejectPupilRequest(req.user!.id, req.params.pupilId as string);
    res.status(204).send();
  } catch (err) {
    if (!handleServiceError(err, res)) throw err;
  }
}

export async function ledger(req: Request, res: Response) {
  const { search, status, classId, period } = req.query;
  const rows = await getLedger(req.user!.id, {
    search: typeof search === "string" ? search : undefined,
    status: typeof status === "string" ? (status as any) : undefined,
    classId: typeof classId === "string" ? classId : undefined,
    period: typeof period === "string" ? period : undefined,
  });
  res.json(rows);
}

export async function ledgerSummary(req: Request, res: Response) {
  const period = req.query.period;
  const summary = await getLedgerSummary(req.user!.id, typeof period === "string" ? period : undefined);
  res.json(summary);
}

const paymentSchema = z.object({
  status: z.enum(["PAID", "UNPAID", "INCOMPLETE"]).optional(),
  period: z.string().optional(),
  dueDate: z.string().nullable().optional(),
  amountDue: z.number().min(0).max(100000).nullable().optional(),
  amountPaid: z.number().min(0).max(100000).optional(),
});

export async function updatePayment(req: Request, res: Response) {
  const parsed = paymentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Entrée invalide" });
    return;
  }
  try {
    const record = await setPaymentStatus(req.user!.id, req.params.pupilId as string, parsed.data);
    res.json(record);
  } catch (err) {
    if (!handleServiceError(err, res)) throw err;
  }
}

export async function pupilPaymentHistoryHandler(req: Request, res: Response) {
  try {
    const history = await getPupilPaymentHistory(req.user!.id, req.params.pupilId as string);
    res.json(history);
  } catch (err) {
    if (!handleServiceError(err, res)) throw err;
  }
}

export async function pupilLedgerHandler(req: Request, res: Response) {
  try {
    const ledger = await getPupilLedger(req.user!.id, req.params.pupilId as string);
    res.json(ledger);
  } catch (err) {
    if (!handleServiceError(err, res)) throw err;
  }
}

export async function listPosts(req: Request, res: Response) {
  const classId = req.query.classId;
  if (typeof classId !== "string") {
    res.status(400).json({ error: "classId est requis" });
    return;
  }
  const owns = await prisma.class.findFirst({ where: { id: classId, teacherId: req.user!.id } });
  if (!owns) {
    res.status(404).json({ error: "Classe introuvable." });
    return;
  }
  const posts = await listPostsForClass(classId);
  res.json(posts.map(toTeacherPost));
}

export async function createPostHandler(req: Request, res: Response) {
  const { type, content, dueDate, maxGrade } = req.body;
  // Multipart sends one classId as a string and several as an array.
  const parsedClassIds = z
    .preprocess((v) => (typeof v === "string" ? [v] : v), z.array(z.string().min(1)).min(1).max(50))
    .safeParse(req.body.classId);
  if (!parsedClassIds.success || !["TEXT", "FILE", "EXAM"].includes(type)) {
    res.status(400).json({ error: "classId et type sont requis" });
    return;
  }
  const classIds = [...new Set(parsedClassIds.data)];
  const owned = await prisma.class.count({ where: { id: { in: classIds }, teacherId: req.user!.id } });
  if (owned !== classIds.length) {
    res.status(404).json({ error: "Classe introuvable." });
    return;
  }

  const file = req.file;
  const saved = file ? await saveFile(file.buffer, file.originalname, file.mimetype) : null;
  const parsedMaxGrade =
    maxGrade !== undefined && maxGrade !== "" ? Number(maxGrade) : null;
  const posts = [];
  for (const classId of classIds) {
    posts.push(
      await createPost({
        classId,
        authorId: req.user!.id,
        type,
        content: content || undefined,
        fileUrl: saved?.url,
        fileName: file ? file.originalname : undefined,
        dueDate: dueDate || undefined,
        maxGrade: parsedMaxGrade !== null && !Number.isNaN(parsedMaxGrade) ? parsedMaxGrade : null,
      })
    );
  }
  res.status(201).json(posts);
}

export async function updatePostHandler(req: Request, res: Response) {
  const { content, dueDate, maxGrade } = req.body;
  const file = req.file;
  try {
    const previous = file ? await prisma.post.findUnique({ where: { id: req.params.id as string } }) : null;
    const saved = file ? await saveFile(file.buffer, file.originalname, file.mimetype) : null;
    const post = await updatePost(req.params.id as string, req.user!.id, {
      content: content !== undefined ? content : undefined,
      dueDate: dueDate !== undefined ? dueDate : undefined,
      fileUrl: saved?.url,
      fileName: file ? file.originalname : undefined,
      maxGrade: maxGrade !== undefined ? (maxGrade === "" ? null : Number(maxGrade)) : undefined,
    });
    if (file && previous?.fileUrl && previous.fileUrl !== post.fileUrl && !(await isPostFileStillUsed(previous.fileUrl))) {
      await deleteFile(path.basename(previous.fileUrl));
    }
    res.json(post);
  } catch (err) {
    if (!handleServiceError(err, res)) throw err;
  }
}

export async function deletePostHandler(req: Request, res: Response) {
  try {
    const post = await deletePost(req.params.id as string, req.user!.id);
    if (post.fileUrl && !(await isPostFileStillUsed(post.fileUrl))) {
      await deleteFile(path.basename(post.fileUrl));
    }
    for (const url of post.commentAttachmentUrls) await deleteFile(path.basename(url));
    res.status(204).send();
  } catch (err) {
    if (!handleServiceError(err, res)) throw err;
  }
}

const postOptionsSchema = z.object({ pinned: z.boolean().optional(), commentsClosed: z.boolean().optional() });

export async function updatePostOptionsHandler(req: Request, res: Response) {
  const parsed = postOptionsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Entrée invalide" });
    return;
  }
  try {
    res.json(await setPostOptions(req.params.id as string, req.user!.id, parsed.data));
  } catch (err) {
    if (!handleServiceError(err, res)) throw err;
  }
}

const gradeSchema = z.object({
  grade: z.number().min(0).max(100000).nullable(),
  feedback: z.string().max(4000).nullable().optional(),
});

export async function gradeSubmissionHandler(req: Request, res: Response) {
  const parsed = gradeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Entrée invalide" });
    return;
  }
  try {
    const submission = await gradeSubmission(req.user!.id, req.params.id as string, parsed.data);
    res.json(submission);
  } catch (err) {
    if (!handleServiceError(err, res)) throw err;
  }
}

export async function gradebookHandler(req: Request, res: Response) {
  const classId = req.query.classId;
  if (typeof classId !== "string") {
    res.status(400).json({ error: "classId est requis" });
    return;
  }
  try {
    const gradebook = await getGradebook(req.user!.id, classId);
    res.json(gradebook);
  } catch (err) {
    if (!handleServiceError(err, res)) throw err;
  }
}

export async function swapRequestsHandler(req: Request, res: Response) {
  const status = req.query.status;
  const requests = await listSwapRequestsForTeacher(
    req.user!.id,
    status === "PENDING" || status === "APPROVED" || status === "DECLINED" ? status : undefined
  );
  res.json(
    requests.map((r) => ({
      id: r.id,
      pupilId: r.pupilId,
      pupilName: r.pupil.user.name,
      originClassId: r.originClassId,
      originClassName: r.originClass.name,
      originDate: r.originDate,
      targetClassId: r.targetClassId,
      targetClassName: r.targetClass.name,
      targetDate: r.targetDate,
      reason: r.reason,
      status: r.status,
      createdAt: r.createdAt,
    }))
  );
}

export async function approveSwapRequestHandler(req: Request, res: Response) {
  try {
    const request = await respondToSwapRequest(req.user!.id, req.params.id as string, "APPROVED");
    res.json(request);
  } catch (err) {
    if (!handleServiceError(err, res)) throw err;
  }
}

export async function declineSwapRequestHandler(req: Request, res: Response) {
  try {
    const request = await respondToSwapRequest(req.user!.id, req.params.id as string, "DECLINED");
    res.json(request);
  } catch (err) {
    if (!handleServiceError(err, res)) throw err;
  }
}

export async function parentRequestsHandler(req: Request, res: Response) {
  const owns = await prisma.class.findFirst({ where: { id: req.params.id as string, teacherId: req.user!.id } });
  if (!owns) {
    res.status(404).json({ error: "Classe introuvable." });
    return;
  }
  const requests = await listParentRequestsForClass(req.user!.id, req.params.id as string);
  res.json(
    requests.map((r) => ({
      id: r.id,
      parentId: r.parentId,
      parentName: r.parent.user.name,
      parentEmail: r.parent.user.email,
      pupilId: r.pupilId,
      pupilName: r.pupil.user.name,
      requestedAt: r.requestedAt,
    }))
  );
}

export async function allParentRequestsHandler(req: Request, res: Response) {
  const requests = await listAllParentRequests(req.user!.id);
  res.json(
    requests.map((r) => ({
      id: r.id,
      parentId: r.parentId,
      parentName: r.parent.user.name,
      parentEmail: r.parent.user.email,
      pupilId: r.pupilId,
      pupilName: r.pupil.user.name,
      className: r.pupil.class?.name ?? null,
      requestedAt: r.requestedAt,
    }))
  );
}

export async function approveParentRequestHandler(req: Request, res: Response) {
  try {
    const link = await respondToParentLink(req.user!.id, req.params.id as string, true);
    res.json(link);
  } catch (err) {
    if (!handleServiceError(err, res)) throw err;
  }
}

export async function declineParentRequestHandler(req: Request, res: Response) {
  try {
    const link = await respondToParentLink(req.user!.id, req.params.id as string, false);
    res.json(link);
  } catch (err) {
    if (!handleServiceError(err, res)) throw err;
  }
}
