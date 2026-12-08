export const SESSION_TYPES = ["CLASS", "LAB", "WORKSHOP", "REVIEW", "EXAM", "OTHER"] as const;
export type SessionType = (typeof SESSION_TYPES)[number];

export type SessionPhase = "UPCOMING" | "ONGOING" | "ENDED" | "CANCELLED";
export type SessionSource = "SELF" | "ADMIN" | "TRAINER";
export type EditScope = "SINGLE" | "GROUP";

export interface CalendarSession {
  id: string;
  batchId: string;
  batchName: string;
  batchCode: string;
  courseId: string;
  courseName: string;
  institutionId: string;
  institutionName: string;
  groupId: string | null;
  groupSize: number;
  title: string;
  description: string | null;
  sessionType: SessionType | string;
  venue: string | null;
  meetingLink: string | null;
  sessionDate: string;
  startTime: string;
  endTime: string | null;
  status: "OPEN" | "CLOSED" | "CANCELLED" | string;
  phase: SessionPhase;
  cancelledAt: string | null;
  cancelReason: string | null;
  markedCount: number;
  createdBy: string | null;
  createdByName: string | null;
  createdByRole: string | null;
  source: SessionSource;
  createdAt: string;
  canEdit: boolean;
  canCancel: boolean;
  canDelete: boolean;
}

export interface CalendarSessionDetail {
  session: CalendarSession;
  group: CalendarSession[];
}

export interface CalendarRangeParams {
  startDate: string;
  endDate: string;
  institutionId?: string;
  courseId?: string;
  batchId?: string;
  sessionType?: string;
}

export interface SessionFormPayload {
  title: string;
  sessionType: SessionType;
  description?: string;
  venue?: string;
  meetingLink?: string;
  sessionDate: string;
  startTime: string;
  endTime: string;
}

export interface CreateSessionPayload extends SessionFormPayload {
  batchIds: string[];
  courseId?: string;
  institutionIds?: string[];
}

export interface UpdateSessionPayload extends SessionFormPayload {
  scope: EditScope;
}

export interface SessionOutcome {
  affected: number;
  skipped: Array<{ sessionId: string; batchName: string; reason: string }>;
}
