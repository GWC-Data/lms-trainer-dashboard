export type SessionType = "CLASS" | "LAB" | "WORKSHOP" | "REVIEW" | "EXAM" | "OTHER";

export type EditScope = "SINGLE" | "GROUP";

export interface SessionFormPayload {
  title: string;
  sessionType: SessionType;
  description?: string;
  venue?: string;
  meetingLink?: string;
  sessionDate: string;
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

export interface CreateHolidayPayload {
  title: string;
  holidayDate: string;
  batchIds: string[];
}
