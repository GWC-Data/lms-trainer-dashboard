export const ATTENDANCE_PAGE = "/trainer/pages/attendance";

export interface AttendanceSessionRow extends Record<string, unknown> {
  id: string;
  sessionDate: string;
  startTime: string;
  endTime: string | null;
  status: string;
  institutionName: string;
  batchName: string;
  courseName: string;
  createdByName: string | null;
  markedCount: number;
  presentCount: number;
  absentCount: number;
  lateCount: number;
  excusedCount: number;
}

export interface AttendanceHistoryOptions {
  institutions: { id: string; name: string }[];
  batches: { id: string; name: string; institutionId: string; startDate: string | null; endDate: string | null }[];
}

export interface AttendanceCounts {
  total: number;
  present: number;
  absent: number;
  late: number;
  excused: number;
}

export interface AttendanceRecordRow {
  id: string;
  firstName: string | null;
  lastName: string | null;
  registrationNumber: string | null;
  status: string;
  remarks: string | null;
  correctionCount: number;
}

export interface AttendanceRecordsSummary {
  counts: AttendanceCounts;
  hasCorrections: boolean;
}

export interface AttendanceRegisterRow {
  id: string;
  firstName: string | null;
  lastName: string | null;
  registrationNumber: string | null;
  status: string;
  remarks: string | null;
}

export interface AttendanceCorrection {
  id: string;
  previousStatus: string;
  newStatus: string;
  reason: string;
  correctedAt: string;
  correctedByName: string | null;
}

export interface TakeBatch {
  id: string;
  name: string;
  code: string | null;
  courseName: string;
  institutionId: string;
  institutionName: string;
  startDate: string | null;
  endDate: string | null;
  firstEnrolledOn: string | null;
}

export interface TakenSession {
  id: string;
  startTime: string;
  endTime: string | null;
  markedCount: number;
  presentCount: number;
  absentCount: number;
  lateCount: number;
  excusedCount: number;
}

export interface AttendanceDayView {
  taken: TakenSession[];
  scheduled: { startTime: string; endTime: string } | null;
  holiday: { title: string } | null;
}

export interface RosterTrainee {
  enrollmentId: string;
  registrationNumber: string;
  name: string;
}

export interface AttendanceRosterView {
  trainees: RosterTrainee[];
}
