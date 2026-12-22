import { api } from "./client";
import type { ConversationPage, ConversationSummary, Post, PostComment, UnreadCounts } from "./types";

/** The two roles that use the communication hub. Doubles as the API prefix. */
export type HubRole = "teacher" | "pupil";

export interface OutgoingMessage {
  content: string;
  file: File | null;
}

function toForm({ content, file }: OutgoingMessage): FormData {
  const form = new FormData();
  if (content.trim()) form.append("content", content.trim());
  if (file) form.append("file", file);
  return form;
}

export async function fetchUnread(role: HubRole): Promise<UnreadCounts> {
  const { data } = await api.get(`/${role}/unread`);
  return data;
}

// --- Private messages ---

export async function fetchConversations(): Promise<ConversationSummary[]> {
  const { data } = await api.get("/teacher/conversations");
  return data;
}

/** A pupil has a single conversation, so only teachers pass a pupilId. */
function conversationPath(role: HubRole, pupilId: string | null) {
  return role === "teacher" ? `/teacher/conversations/${pupilId}` : "/pupil/conversation";
}

export async function fetchConversation(role: HubRole, pupilId: string | null, limit: number): Promise<ConversationPage> {
  const { data } = await api.get(conversationPath(role, pupilId), { params: { limit } });
  return data;
}

export async function sendMessage(role: HubRole, pupilId: string | null, message: OutgoingMessage): Promise<void> {
  await api.post(conversationPath(role, pupilId), toForm(message));
}

export async function markConversationRead(role: HubRole, pupilId: string | null): Promise<void> {
  await api.post(`${conversationPath(role, pupilId)}/read`);
}

// --- Class feed ---

export async function fetchComments(role: HubRole, postId: string): Promise<PostComment[]> {
  const { data } = await api.get(`/${role}/posts/${postId}/comments`);
  return data;
}

export async function addComment(role: HubRole, postId: string, message: OutgoingMessage): Promise<void> {
  await api.post(`/${role}/posts/${postId}/comments`, toForm(message));
}

export async function deleteComment(role: HubRole, commentId: string): Promise<void> {
  await api.delete(`/${role}/comments/${commentId}`);
}

export async function setPostOptions(
  postId: string,
  options: { pinned?: boolean; commentsClosed?: boolean }
): Promise<Post> {
  const { data } = await api.patch(`/teacher/posts/${postId}/options`, options);
  return data;
}

export async function markPostsRead(): Promise<void> {
  await api.post("/pupil/posts/read-all");
}
