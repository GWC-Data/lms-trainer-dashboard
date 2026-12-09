export const CALENDAR_PAGE = "/trainer/pages/calendar";

export type SessionPhase = "UPCOMING" | "ONGOING" | "ENDED" | "CANCELLED";
export type SessionSource = "SELF" | "ADMIN" | "TRAINER";

export interface CalendarSession {
  id: string;
  title: string;
  sessionDate: string;
  startTime: string;
  endTime: string | null;
  phase: SessionPhase;
  batchName: string;
  courseName: string;
  institutionName: string;
  source: SessionSource;
  createdByName: string | null;
  groupSize: number;
  venue: string | null;
  meetingLink: string | null;
  canEdit: boolean;
  canCancel: boolean;
}

export interface CalendarData {
  sessions: CalendarSession[];
  dayTotals?: { date: string; total: number }[];
}

export interface CalendarBatchOption {
  id: string;
  name: string;
  institutionId: string;
  institutionName: string;
  courseId: string;
  courseName: string;
}

export interface CalendarOptions {
  batches: CalendarBatchOption[];
}

export interface SessionDetail extends CalendarSession {
  batchId: string;
  sessionType: string;
  description: string | null;
  status: "OPEN" | "CLOSED" | "CANCELLED";
  cancelReason: string | null;
  markedCount: number;
  canDelete: boolean;
}

export interface SessionGroupMember {
  id: string;
  batchId: string;
  batchName: string;
  institutionName: string;
  status: string;
  canEdit: boolean;
}

export interface SessionView {
  session: SessionDetail;
  group: SessionGroupMember[];
}

export interface ConflictView {
  clash: { startTime: string; endTime: string | null; batchName: string; institutionName: string } | null;
}
