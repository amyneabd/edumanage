export type Role = "ADMIN" | "TEACHER" | "PUPIL" | "PARENT";
export type UserStatus = "PENDING" | "ACTIVE" | "REJECTED";
export type ClassType = "ITALIEN" | "ALLEMAND" | "ANGLAIS";
export type PaymentStatus = "PAID" | "UNPAID" | "INCOMPLETE";
export type PostType = "TEXT" | "FILE" | "EXAM";
export type NotificationType =
  | "PUPIL_REQUEST"
  | "EXAM_SUBMISSION"
  | "PAYMENT_DUE"
  | "MONTHLY_RECAP"
  | "VISIT_REQUEST"
  | "SWAP_REQUEST"
  | "PARENT_REQUEST"
  | "POST_PUBLISHED"
  | "ABSENCE"
  | "SUBMISSION_MISSING"
  | "NEW_MESSAGE"
  | "NEW_COMMENT"
  | "EXAM_GRADED";
export type SwapRequestStatus = "PENDING" | "APPROVED" | "DECLINED";
export type ParentLinkStatus = "PENDING" | "ACTIVE" | "REJECTED";

export interface Me {
  id: string;
  name: string;
  email: string;
  role: Role;
  status: UserStatus;
  teacherCode: string | null;
  /** Null for non-pupils, and for pupils whose teacher doesn't use parent accounts. */
  parentCode: string | null;
  /** Teachers only; null for every other role. */
  parentAccountsEnabled: boolean | null;
}

export interface Attachment {
  attachmentUrl: string | null;
  attachmentName: string | null;
  attachmentKind: "IMAGE" | "FILE" | "AUDIO" | null;
}

export interface Message extends Attachment {
  id: string;
  fromTeacher: boolean;
  content: string | null;
  createdAt: string;
  readAt: string | null;
}

export interface ConversationPage {
  with: { id: string; name: string; className: string | null };
  hasMore: boolean;
  messages: Message[];
}

export interface ConversationSummary {
  pupilId: string;
  name: string;
  classId: string | null;
  className: string | null;
  unread: number;
  lastMessage: { preview: string; fromTeacher: boolean; createdAt: string } | null;
}

export interface PostComment extends Attachment {
  id: string;
  postId: string;
  content: string | null;
  createdAt: string;
  author: { id: string; name: string; role: Role };
}

export interface UnreadCounts {
  messages: number;
  posts: number;
}

export interface ScheduleSlot {
  id?: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
}

export type VacationStatus = "ACTIVE" | "ENDED";

export interface VacationPeriod {
  id: string;
  teacherId: string;
  startDate: string;
  endDate: string;
  status: VacationStatus;
  createdAt: string;
}

export interface VacationSessionEntry {
  id: string;
  vacationPeriodId: string;
  classId: string;
  date: string;
  startTime: string;
  endTime: string;
}

export type ScheduleViewResponse =
  | { mode: "weekly"; slots: ScheduleSlot[] }
  | { mode: "vacation"; sessions: { date: string; startTime: string; endTime: string }[] };

export interface PupilSummary {
  userId: string;
  requestedType: ClassType;
  classId: string | null;
  user: {
    id: string;
    name: string;
    email: string;
    status: UserStatus;
    createdAt: string;
  };
  payments?: { status: PaymentStatus; dueDate: string | null; period: string }[];
}

export interface ClassSwapVisitor {
  id: string;
  pupilId: string;
  targetDate: string;
  reason: string | null;
  pupil: { user: { name: string; email: string } };
}

export interface ClassSummary {
  id: string;
  teacherId: string;
  name: string;
  type: ClassType;
  monthlyFee: number | null;
  createdAt: string;
  pupils: PupilSummary[];
  scheduleSlots: ScheduleSlot[];
  swapVisitors?: ClassSwapVisitor[];
  _count?: { pupils: number };
}

export interface PupilRequest {
  pupilId: string;
  name: string;
  email: string;
  requestedType: ClassType;
  createdAt: string;
}

export type AttendanceStatus = "PRESENT" | "ABSENT" | "EXCUSED";
export type AttendanceDisplay = "FUTURE" | "TODAY" | "PRESENT" | "ABSENT" | "EXCUSED" | "UNMARKED";

export interface PupilDetail {
  userId: string;
  name: string;
  email: string;
  phone: string;
  parentPhone: string;
  parentName: string | null;
  status: UserStatus;
  classId: string | null;
  className: string | null;
  classType: ClassType | null;
  scheduleSlots: ScheduleSlot[];
}

export interface AttendanceDay {
  date: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  display: AttendanceDisplay;
  record: AttendanceStatus | null;
}

export interface AttendanceCalendar {
  period: string;
  className: string | null;
  classType: ClassType | null;
  days: AttendanceDay[];
}

export interface ScheduleEntry {
  classId: string;
  className: string;
  classType: ClassType;
  startTime: string;
  endTime: string;
  dayOfWeek?: number;
  date?: string;
}

export interface OverviewData {
  teacherCode: string;
  pupilCount: number;
  classCount: number;
  distribution: { classId: string; name: string; type: ClassType; pupilCount: number }[];
  schedule: ScheduleEntry[];
  paymentSummary: Record<PaymentStatus, number>;
  pendingRequests: number;
}

export interface Goal {
  id: string;
  teacherId: string;
  period: string;
  title: string;
  targetCount: number | null;
  currentCount: number;
  achieved: boolean;
  achievedAt: string | null;
  createdAt: string;
}

export interface GoalsResponse {
  period: string;
  isCurrent: boolean;
  goals: Goal[];
  total: number;
  achieved: number;
}

export interface LedgerRow {
  pupilId: string;
  name: string;
  email: string;
  classId: string | null;
  className: string | null;
  classType: ClassType | null;
  status: PaymentStatus;
  amountDue: number | null;
  amountPaid: number;
  dueDate: string | null;
  period: string;
  isOverdue: boolean;
}

export interface LedgerSummary {
  period: string;
  pupilCount: number;
  expected: number;
  collected: number;
  outstanding: number;
  overdueCount: number;
  overdueAmount: number;
  counts: Record<PaymentStatus, number>;
}

export interface PaymentHistoryEntry {
  period: string;
  status: PaymentStatus;
  amountDue: number | null;
  amountPaid: number;
  dueDate: string | null;
  paidAt: string | null;
  isOverdue: boolean;
}

export interface PupilLedgerRow {
  period: string;
  status: PaymentStatus;
  amountDue: number | null;
  amountPaid: number;
  dueDate: string | null;
  present: number;
  absent: number;
}

export interface PupilLedger {
  balance: number;
  rows: PupilLedgerRow[];
  sessionsInAdvance: number;
}

export interface PostSubmissionEntry {
  id: string;
  pupilId: string;
  fileUrl: string;
  fileName: string;
  submittedAt: string;
  grade: number | null;
  feedback: string | null;
  gradedAt: string | null;
  pupil?: { user: { name: string; email: string } };
}

export interface Post {
  id: string;
  classId: string;
  authorId: string;
  type: PostType;
  content: string | null;
  fileUrl: string | null;
  fileName: string | null;
  dueDate: string | null;
  maxGrade: number | null;
  createdAt: string;
  editedAt: string | null;
  pinnedAt: string | null;
  commentsClosed: boolean;
  /** Absent for parents, who don't see comments. */
  commentCount?: number;
  /** Pupil view only. */
  readByMe?: boolean;
  /** Teacher view only. */
  reads?: { pupilId: string; readAt: string }[];
  class?: { id: string; name: string; type: ClassType };
  submissions?: PostSubmissionEntry[];
  mySubmission?: {
    pupilId: string;
    fileUrl: string;
    fileName: string;
    submittedAt: string;
    grade: number | null;
    feedback: string | null;
    gradedAt: string | null;
  } | null;
}

export interface PendingTeacher {
  id: string;
  name: string;
  email: string;
  teacherCode: string;
  createdAt: string;
}

export interface AdminTeacherSummary {
  id: string;
  name: string;
  email: string;
  status: UserStatus;
  createdAt: string;
  teacherCode: string | null;
  classCount: number;
  pupilCount: number;
  pendingPupilRequests: number;
  expected: number;
  collected: number;
  outstanding: number;
  overdueCount: number;
}

export interface AdminAttendanceOverview {
  period: string;
  present: number;
  absent: number;
  total: number;
  rate: number | null;
}

export interface AdminTeacherDetail {
  id: string;
  name: string;
  email: string;
  status: UserStatus;
  createdAt: string;
  teacherCode: string;
  classes: ClassSummary[];
  ledger: LedgerRow[];
  ledgerSummary: LedgerSummary;
  posts: Post[];
  attendance: AdminAttendanceOverview;
  pendingPupilRequests: number;
  pendingSwapRequests: number;
}

export interface NotificationItem {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  link: string | null;
  read: boolean;
  createdAt: string;
}

export interface NotificationsResponse {
  items: NotificationItem[];
  unreadCount: number;
}

export interface PushSubscriptionPayload {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export interface PupilHome {
  className: string;
  classType: ClassType;
  teacherName: string;
  scheduleSlots: ScheduleSlot[];
  payment: {
    status: PaymentStatus;
    dueDate: string | null;
    period: string;
    amountDue: number | null;
    amountPaid: number;
  };
  nextSession: { dayOfWeek: number; startTime: string; endTime: string; daysUntil: number } | null;
  attendance: { present: number; absent: number; unmarked: number; rate: number | null; period: string };
  upcomingExams: { id: string; content: string | null; dueDate: string | null; isOverdue: boolean }[];
  recentPosts: Post[];
}

export interface GradeEntry {
  postId: string;
  maxGrade: number | null;
  submitted: boolean;
  submissionId: string | null;
  grade: number | null;
  feedback: string | null;
  gradedAt: string | null;
  submittedAt: string | null;
}

export interface GradebookExam {
  id: string;
  content: string | null;
  dueDate: string | null;
  maxGrade: number | null;
  submissionCount: number;
  gradedCount: number;
  average: number | null;
}

export interface GradebookPupilRow {
  pupilId: string;
  name: string;
  email: string;
  grades: GradeEntry[];
  gradedCount: number;
  percentAverage: number | null;
}

export interface Gradebook {
  classId: string;
  className: string;
  exams: GradebookExam[];
  pupils: GradebookPupilRow[];
}

export interface PupilGradeEntry {
  submissionId: string;
  postId: string;
  classId: string;
  className: string;
  examTitle: string | null;
  dueDate: string | null;
  grade: number | null;
  maxGrade: number | null;
  percent: number | null;
  feedback: string | null;
  gradedAt: string | null;
  submittedAt: string;
}

export interface PupilGrades {
  average: number | null;
  gradedCount: number;
  pendingCount: number;
  grades: PupilGradeEntry[];
}

export interface OtherClass {
  id: string;
  name: string;
  type: ClassType;
  scheduleSlots: ScheduleSlot[];
}

export interface PupilSwapRequest {
  id: string;
  originClassId: string;
  originClassName: string;
  originDate: string;
  targetClassId: string;
  targetClassName: string;
  targetDate: string;
  reason: string | null;
  status: SwapRequestStatus;
  createdAt: string;
}

export interface TeacherSwapRequest {
  id: string;
  pupilId: string;
  pupilName: string;
  originClassId: string;
  originClassName: string;
  originDate: string;
  targetClassId: string;
  targetClassName: string;
  targetDate: string;
  reason: string | null;
  status: SwapRequestStatus;
  createdAt: string;
}

export interface ParentChild {
  pupilId: string;
  name: string;
  className: string | null;
  classType: ClassType;
}

export interface ParentLink {
  id: string;
  pupilId: string;
  pupilName: string;
  status: ParentLinkStatus;
  requestedAt: string;
  respondedAt: string | null;
  /** The teacher has turned parent accounts off, so access is suspended. */
  paused: boolean;
}

export interface TeacherParentRequest {
  id: string;
  parentId: string;
  parentName: string;
  parentEmail: string;
  pupilId: string;
  pupilName: string;
  className?: string | null;
  requestedAt: string;
}
