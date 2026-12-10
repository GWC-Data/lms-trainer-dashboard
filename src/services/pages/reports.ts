export const REPORTS_PAGE = "/trainer/pages/reports";

export type ReportView = "quizzes" | "assignments" | "projects" | "progress" | "attendance" | "certificates";

const NOT_CANCELLED = ["PLANNED", "ACTIVE", "ENDED", "COMPLETED"] as const;

export const REPORT_BATCH_STATUSES: Record<ReportView, readonly string[]> = {
  quizzes: NOT_CANCELLED,
  assignments: NOT_CANCELLED,
  projects: NOT_CANCELLED,
  attendance: NOT_CANCELLED,
  progress: ["ACTIVE", "ENDED", "COMPLETED"],
  certificates: ["COMPLETED"],
};

export interface ReportBatch {
  id: string;
  name: string;
  code: string | null;
  status: string;
  startDate: string;
  endDate: string;
  institutionId: string;
  institutionName: string;
  courseId: string;
  courseName: string;
}

export interface ReportOptions {
  batches: ReportBatch[];
}

export interface ReportSummaryBase {
  batchId: string | null;
}

export type QuizState = "NOT_ATTEMPTED" | "IN_PROGRESS" | "SUBMITTED" | "EVALUATED";

export interface QuizReportCell {
  state: QuizState;
  attempts?: number;
  obtainedMarks: number | null;
  totalMarks: number | null;
  percentage?: number | null;
  result?: "PASS" | "FAIL" | null;
  submittedAt?: string | null;
}

export interface QuizReportRow {
  traineeId: string;
  registrationNumber: string;
  name: string;
  cells: QuizReportCell[];
  totalQuizzes: number;
  completedQuizzes: number;
  pendingQuizzes: number;
  completionPct: number | null;
}

export interface QuizReportSummary extends ReportSummaryBase {
  total: number;
  completed: number;
  inProgress: number;
  pendingEvaluation: number;
  notAttempted: number;
  selectedQuizId: string | null;
  quizzes: { id: string; title: string; totalMarks: number }[];
}

export type AssignmentState = "EVALUATED" | "PENDING";

export interface AssignmentReportCell {
  state: AssignmentState;
  obtainedMarks: number | null;
  maxMarks?: number | null;
  percentage?: number | null;
  evaluatedAt?: string | null;
  remarks?: string | null;
}

export interface AssignmentReportRow {
  traineeId: string;
  registrationNumber: string;
  name: string;
  cells: AssignmentReportCell[];
  totalAssignments: number;
  evaluatedAssignments: number;
  pendingAssignments: number;
}

export interface AssignmentReportSummary extends ReportSummaryBase {
  total: number;
  evaluated: number;
  pending: number;
  averagePercentage: number | null;
  selectedAssignmentId: string | null;
  assignments: { id: string; title: string; maxMarks: number }[];
}

export type ProjectCellStatus = "SUBMITTED" | "LATE" | "PENDING";

export interface ProjectReportCell {
  status: ProjectCellStatus;
  submissionId: string | null;
  marks: number | null;
  maxMarks: number | null;
  submittedAt: string | null;
}

export interface ProjectReportRow {
  traineeId: string;
  registrationNumber: string;
  name: string;
  cells: ProjectReportCell[];
  submitted: number;
  late: number;
  pending: number;
  completionPct: number | null;
  totalMarks: number | null;
  totalMax: number | null;
}

export interface ProjectReportSummary extends ReportSummaryBase {
  traineeProjectPairs: number;
  submitted: number;
  late: number;
  pending: number;
  evaluated: number;
  gradedProjects: number;
  selectedProjectId: string | null;
  projects: { id: string; title: string; maxMarks: number | null }[];
}

export interface ProgressReportRow {
  id: string;
  traineeId: string;
  registrationNumber: string;
  name: string;
  status: string;
  attendancePct: number | null;
  progressPct: number;
}

export interface ProgressReportSummary extends ReportSummaryBase {
  totalTrainees: number;
  averageAttendancePct: number | null;
}

export type CertificateState = "ISSUED" | "NOT_ISSUED" | "REVOKED";

export interface CertificateReportRow {
  id: string;
  registrationNumber: string;
  name: string;
  state: CertificateState;
  issuedDate: string | null;
}

export interface CertificateReportSummary extends ReportSummaryBase {
  totalTrainees: number;
  issued: number;
  notIssued: number;
}

export type MatrixCode = "P" | "A" | "L" | "E" | "NM" | "NE" | "UK" | "—";

export interface AttendanceReportRow {
  id: string;
  registrationNumber: string;
  name: string;
  present: number;
  absent: number;
  late: number;
  excused: number;
  percentage: number | null;
  cells: MatrixCode[];
}

export interface AttendanceColumn {
  date: string;
  startTime: string | null;
  endTime: string | null;
  scheduled: boolean;
}

export interface AttendanceReportSummary extends ReportSummaryBase {
  startDate: string | null;
  endDate: string | null;
  rangeTooLong: boolean;
  totalDates: number;
  columns: AttendanceColumn[];
  trainees: number;
  sessions: number;
  attendanceRecords: number;
}

const batchReport = (batchId: string) => `/reports/batches/${encodeURIComponent(batchId)}`;
const withId = (name: string, id?: string) => (id ? `?${name}=${encodeURIComponent(id)}` : "");

export const quizExportPath = (batchId: string, quizId?: string) =>
  `${batchReport(batchId)}/quizzes/export${withId("quizId", quizId)}`;
export const assignmentExportPath = (batchId: string, assignmentId?: string) =>
  `${batchReport(batchId)}/assignments/export${withId("assignmentId", assignmentId)}`;
export const projectExportPath = (batchId: string, projectId?: string) =>
  `${batchReport(batchId)}/projects/export${withId("assignmentId", projectId)}`;
export const progressExportPath = (batchId: string) => `${batchReport(batchId)}/progress/export`;
export const certificatesExportPath = (batchId: string) => `${batchReport(batchId)}/certificates/export`;
export const attendanceExportPath = (batchId: string, startDate: string, endDate: string) =>
  `/attendance/reports/batch/${encodeURIComponent(batchId)}/export?startDate=${startDate}&endDate=${endDate}`;
