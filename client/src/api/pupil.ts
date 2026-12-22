import { api } from "./client";
import type {
  AttendanceCalendar,
  NotificationsResponse,
  OtherClass,
  PaymentHistoryEntry,
  Post,
  PupilGrades,
  PupilHome,
  PupilSwapRequest,
  PushSubscriptionPayload,
  ScheduleViewResponse,
} from "./types";

export async function fetchPupilHome(): Promise<PupilHome> {
  const { data } = await api.get("/pupil/home");
  return data;
}

export async function fetchPupilSchedule(): Promise<{ className: string } & ScheduleViewResponse> {
  const { data } = await api.get("/pupil/schedule");
  return data;
}

export async function fetchPupilAttendance(period?: string): Promise<AttendanceCalendar> {
  const { data } = await api.get("/pupil/attendance", { params: period ? { period } : undefined });
  return data;
}

export async function fetchPupilPayments(): Promise<PaymentHistoryEntry[]> {
  const { data } = await api.get("/pupil/payments");
  return data;
}

export async function fetchPupilGrades(): Promise<PupilGrades> {
  const { data } = await api.get("/pupil/grades");
  return data;
}

export async function fetchPupilPosts(): Promise<Post[]> {
  const { data } = await api.get("/pupil/posts");
  return data;
}

export async function submitExam(postId: string, file: File) {
  const form = new FormData();
  form.append("file", file);
  const { data } = await api.post(`/pupil/posts/${postId}/submit`, form);
  return data;
}

export async function fetchOtherClasses(): Promise<OtherClass[]> {
  const { data } = await api.get("/pupil/classes/other");
  return data;
}

export async function fetchOwnSwapRequests(): Promise<PupilSwapRequest[]> {
  const { data } = await api.get("/pupil/swap-requests");
  return data;
}

export async function createSwapRequest(input: {
  originDate: string;
  targetClassId: string;
  targetDate: string;
  reason?: string;
}): Promise<PupilSwapRequest> {
  const { data } = await api.post("/pupil/swap-requests", input);
  return data;
}

export async function cancelSwapRequest(id: string): Promise<void> {
  await api.delete(`/pupil/swap-requests/${id}`);
}

export async function fetchPupilNotifications(): Promise<NotificationsResponse> {
  const { data } = await api.get("/pupil/notifications");
  return data;
}

export async function markPupilNotificationRead(id: string) {
  await api.post(`/pupil/notifications/${id}/read`);
}

export async function markAllPupilNotificationsRead() {
  await api.post("/pupil/notifications/read-all");
}

export async function subscribeToPush(payload: PushSubscriptionPayload): Promise<void> {
  await api.post("/pupil/push/subscribe", payload);
}

export async function unsubscribeFromPush(endpoint: string): Promise<void> {
  await api.delete("/pupil/push/subscribe", { data: { endpoint } });
}
