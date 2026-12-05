import { apiClient } from "@/services/api/apiClient";

/**
 * Batch-wise Progress and Certificates reports (backend: modules/batchReports).
 *
 *   GET /reports/batches/:batchId/progress                 JSON for the table (complete roster, not paged)
 *   GET /reports/batches/:batchId/progress/export          the same data as .xlsx
 *   GET /reports/batches/:batchId/certificates             JSON (completed batches only)
 *   GET /reports/batches/:batchId/certificates/export      the same data as .xlsx
 *
 * The table and the workbook come from one server-side builder, so they cannot disagree.
 */

export interface ReportBatch {
  name: string;
  code: string;
  courseName: string;
  institutionName: string;
  status: string;
  startDate: string;
  endDate: string;
}

export interface ProgressReportRow {
  /** Used only for the "View profile" link. */
  traineeId: string;
  registrationNumber: string;
  name: string;
  status: string;
  /** null = no attendance recorded for this trainee in this batch (not the same as 0%). */
  attendancePct: number | null;
  progressPct: number;
}

export interface ProgressReport {
  batch: ReportBatch;
  summary: { totalTrainees: number; averageAttendancePct: number | null };
  rows: ProgressReportRow[];
}

export type CertificateState = "ISSUED" | "NOT_ISSUED" | "REVOKED";

export interface CertificateReportRow {
  registrationNumber: string;
  name: string;
  state: CertificateState;
  /** YYYY-MM-DD; only when state is ISSUED. */
  issuedDate: string | null;
}

export interface CertificateReport {
  batch: ReportBatch;
  summary: { totalTrainees: number; issued: number; notIssued: number };
  rows: CertificateReportRow[];
}

const base = (batchId: string) => `/reports/batches/${encodeURIComponent(batchId)}`;

export async function getProgressReport(batchId: string, signal?: AbortSignal): Promise<ProgressReport> {
  const response = await apiClient.get<{ data: ProgressReport }>(`${base(batchId)}/progress`, { signal });
  return response.data.data;
}

export async function getCertificateReport(batchId: string, signal?: AbortSignal): Promise<CertificateReport> {
  const response = await apiClient.get<{ data: CertificateReport }>(`${base(batchId)}/certificates`, { signal });
  return response.data.data;
}

export const progressExportPath = (batchId: string) => `${base(batchId)}/progress/export`;
export const certificatesExportPath = (batchId: string) => `${base(batchId)}/certificates/export`;

// ---------------------------------------------------------------------------
// Quiz report: roster x quizzes x attempts (GET /reports/batches/:batchId/quizzes[/export])
// ---------------------------------------------------------------------------

export type QuizState = "NOT_ATTEMPTED" | "IN_PROGRESS" | "SUBMITTED" | "EVALUATED";

export interface QuizReportQuiz {
  id: string;
  title: string;
  totalMarks: number;
  passingMarks: number;
  maxAttempts: number;
  status: string;
}

export interface QuizReportCell {
  quizId: string;
  state: QuizState;
  attempts: number;
  /** null until an attempt is evaluated: an unattempted quiz has no marks, which is not the same as 0. */
  obtainedMarks: number | null;
  totalMarks: number | null;
  percentage: number | null;
  result: "PASS" | "FAIL" | null;
  submittedAt: string | null;
  reviewSubmissionId: string | null;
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

export interface QuizReport {
  batch: { id: string; name: string; code: string; courseName: string; institutionName: string };
  /** Every quiz available to the batch (drives the Quiz dropdown). */
  quizzes: QuizReportQuiz[];
  selectedQuiz: QuizReportQuiz | null;
  summary: {
    /** TRAINEES = unique trainees (one quiz); ASSIGNMENTS = trainee-quiz pairs (all quizzes). */
    population: "TRAINEES" | "ASSIGNMENTS";
    total: number;
    completed: number;
    inProgress: number;
    pendingEvaluation: number;
    notAttempted: number;
    completionPct: number | null;
    totalTrainees: number;
    totalQuizzes: number;
  };
  rows: QuizReportRow[];
  pagination: { page: number; limit: number; totalRecords: number; totalPages: number };
}

export interface QuizReportQuery {
  quizId?: string;
  status?: string;
  search?: string;
  page: number;
  limit: number;
}

export async function getQuizReport(batchId: string, query: QuizReportQuery, signal?: AbortSignal): Promise<QuizReport> {
  const response = await apiClient.get<{ data: QuizReport }>(`${base(batchId)}/quizzes`, {
    params: {
      quizId: query.quizId || undefined,
      status: query.status || undefined,
      search: query.search || undefined,
      page: query.page,
      limit: query.limit,
    },
    signal,
  });
  return response.data.data;
}

export const quizExportPath = (batchId: string, quizId?: string) =>
  `${base(batchId)}/quizzes/export${quizId ? `?quizId=${encodeURIComponent(quizId)}` : ""}`;
