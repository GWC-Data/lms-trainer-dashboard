export const SESSION_TYPES = ["CLASS", "LAB", "WORKSHOP", "REVIEW", "EXAM", "OTHER"] as const;
export type SessionType = (typeof SESSION_TYPES)[number];

export type SessionPhase = "UPCOMING" | "ONGOING" | "ENDED" | "CANCELLED";
export type SessionSource = "SELF" | "ADMIN" | "TRAINER";
export type EditScope = "SINGLE" | "GROUP";

/** One scheduled session of one batch, as returned by GET /attendance/calendar. */
export interface CalendarSession {
  id: string;
  batchId: string;
  batchName: string;
  batchCode: string;
  courseId: string;
  courseName: string;
  institutionId: string;
  institutionName: string;
  /** Sessions created by one scheduling operation share a group id. */
  groupId: string | null;
  groupSize: number;
  title: string;
  description: string | null;
  sessionType: SessionType | string;
  venue: string | null;
  meetingLink: string | null;
  /** YYYY-MM-DD, Asia/Kolkata calendar day. */
  sessionDate: string;
  /** False when the session was scheduled without a time; startTime and endTime are then null. */
  hasTime?: boolean;
  /** HH:mm wall-clock, Asia/Kolkata, or null when the session has no time. */
  startTime: string | null;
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

/** A day marked as leave for one batch (rows set together share a groupId). */
export interface Holiday {
  id: string;
  batchId: string;
  batchName: string;
  batchCode: string;
  institutionId: string;
  institutionName: string;
  /** YYYY-MM-DD, Asia/Kolkata calendar day. */
  holidayDate: string;
  title: string;
  groupId: string;
  createdBy: string | null;
  createdByName: string | null;
  /** True when the signed-in user set it; otherwise an administrator (or another trainer) did. */
  mine: boolean;
  createdAt: string;
  canDelete: boolean;
}

export interface CreateHolidayPayload {
  title: string;
  holidayDate: string;
  batchIds: string[];
}

export interface CalendarSessionDetail {
  session: CalendarSession;
  /** Every member of the group the caller can see (empty for an ungrouped session). */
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
  /** Both optional: leave them out for a session without a time. An end time needs a start time. */
  startTime?: string;
  endTime?: string;
}

export interface CreateSessionPayload extends SessionFormPayload {
  batchIds: string[];
  courseId?: string;
  institutionIds?: string[];
}

export interface UpdateSessionPayload extends SessionFormPayload {
  scope: EditScope;
  batchIds?: string[];
  courseId?: string;
  institutionIds?: string[];
}

export interface SessionOutcome {
  affected: number;
  skipped: Array<{ sessionId: string; batchName: string; reason: string }>;
}
