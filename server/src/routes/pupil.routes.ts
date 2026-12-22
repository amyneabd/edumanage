import { Router } from "express";
import { requireActive, requireAuth, requireRole } from "../middleware/auth.middleware.js";
import { upload, uploadAttachment } from "../middleware/upload.middleware.js";
import {
  attendanceCalendarHandler,
  cancelSwapRequestHandler,
  createSwapRequestHandler,
  gradesHandler,
  home,
  listSwapRequestsHandler,
  otherClassesHandler,
  paymentHistoryHandler,
  posts,
  schedule,
  submitExam,
} from "../controllers/pupil.controller.js";
import {
  addCommentHandler,
  deleteCommentHandler,
  listCommentsHandler,
  markPostsReadHandler,
  pupilConversationHandler,
  pupilUnreadHandler,
  readPupilConversationHandler,
  sendPupilMessageHandler,
} from "../controllers/hub.controller.js";
import {
  getPupilNotifications,
  readAllPupilNotificationsHandler,
  readPupilNotificationHandler,
} from "../controllers/notification.controller.js";
import { subscribePushHandler, unsubscribePushHandler } from "../controllers/push.controller.js";

export const pupilRouter = Router();

pupilRouter.use(requireAuth, requireRole("PUPIL"), requireActive);

pupilRouter.get("/home", home);
pupilRouter.get("/schedule", schedule);
pupilRouter.get("/attendance", attendanceCalendarHandler);
pupilRouter.get("/payments", paymentHistoryHandler);
pupilRouter.get("/grades", gradesHandler);
pupilRouter.get("/posts", posts);
pupilRouter.post("/posts/read-all", markPostsReadHandler);
pupilRouter.get("/posts/:postId/comments", listCommentsHandler);
pupilRouter.post("/posts/:postId/comments", uploadAttachment, addCommentHandler);
pupilRouter.delete("/comments/:commentId", deleteCommentHandler);
pupilRouter.post("/posts/:postId/submit", upload.single("file"), submitExam);

pupilRouter.get("/unread", pupilUnreadHandler);
pupilRouter.get("/conversation", pupilConversationHandler);
pupilRouter.post("/conversation", uploadAttachment, sendPupilMessageHandler);
pupilRouter.post("/conversation/read", readPupilConversationHandler);

pupilRouter.get("/notifications", getPupilNotifications);
pupilRouter.post("/notifications/:id/read", readPupilNotificationHandler);
pupilRouter.post("/notifications/read-all", readAllPupilNotificationsHandler);

pupilRouter.post("/push/subscribe", subscribePushHandler);
pupilRouter.delete("/push/subscribe", unsubscribePushHandler);

pupilRouter.get("/classes/other", otherClassesHandler);
pupilRouter.get("/swap-requests", listSwapRequestsHandler);
pupilRouter.post("/swap-requests", createSwapRequestHandler);
pupilRouter.delete("/swap-requests/:id", cancelSwapRequestHandler);
