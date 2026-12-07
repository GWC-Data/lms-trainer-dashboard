import { apiClient } from "./apiClient";

/** One quiz attempt in the cross-quiz Submissions list (GET /assessment-submissions). */
export interface QuizSubmissionRow {
  id: string;
  assessmentId: string;
  assessmentTitle: string;
  traineeId: string;
  firstName: string | null;
  lastName: string | null;
  registrationNumber: string | null;
  attemptNumber: number;
  status: "IN_PROGRESS" | "SUBMITTED" | "EVALUATED";
  submittedAt: string | null;
  totalMarks: number | string | null;
  obtainedMarks: number | string | null;
  percentage: number | string | null;
  courseName: string | null;
  batchName: string | null;
  institutionName: string | null;
}

export interface QuizSubmissionSummary {
  total: number;
  trainees: number;
  avgPercentage: number | null;
}

export interface QuizSubmissionQuery {
  institutionId?: string;
  courseId?: string;
  batchId?: string;
  assessmentId?: string;
  status?: string;
  search?: string;
  page: number;
  limit: number;
  includeSummary?: boolean;
}

/** Submitted quiz attempts across the trainer's batches; the server applies the batch scope before paging. */
export async function listQuizSubmissions(query: QuizSubmissionQuery, signal?: AbortSignal) {
  const response = await apiClient.get<{
    data: QuizSubmissionRow[];
    pagination: { page: number; totalPages: number; totalRecords: number };
    meta?: { summary?: QuizSubmissionSummary };
  }>("/assessment-submissions", {
    params: {
      assessmentType: "QUIZ",
      submitted: "true",
      institutionId: query.institutionId || undefined,
      courseId: query.courseId || undefined,
      batchId: query.batchId || undefined,
      assessmentId: query.assessmentId || undefined,
      submissionStatus: query.status || undefined,
      search: query.search || undefined,
      page: query.page,
      limit: query.limit,
      sortBy: "submittedAt",
      includeSummary: query.includeSummary ? "true" : undefined,
    },
    signal,
  });
  return {
    rows: response.data.data,
    pagination: response.data.pagination,
    summary: response.data.meta?.summary ?? null,
  };
}

/** One trainee's mark (or pending slot) on one assignment (GET /assignment-marks). */
export interface AssignmentMarkRow {
  assignmentId: string;
  assignmentTitle: string;
  enrollmentId: string;
  traineeId: string;
  registrationNumber: string | null;
  traineeName: string | null;
  courseName: string;
  batchId: string;
  batchName: string;
  institutionId: string;
  institutionName: string;
  maxMarks: number;
  obtainedMarks: number | null;
  percentage: number | null;
  remarks: string | null;
  status: "EVALUATED" | "PENDING";
  evaluatedAt: string | null;
  /** The evaluation version to send back as expectedVersion when saving (0 = not evaluated yet). */
  version?: number;
}

export interface AssignmentMarksSummary {
  evaluated: number;
  pending: number;
  avgMarks: number | null;
  avgPercentage: number | null;
}

export interface AssignmentMarksQuery {
  institutionId?: string;
  courseId?: string;
  batchId?: string;
  assignmentId?: string;
  markStatus?: string;
  search?: string;
  page: number;
  limit: number;
}

export async function listAssignmentMarks(query: AssignmentMarksQuery, signal?: AbortSignal) {
  const response = await apiClient.get<{
    data: AssignmentMarkRow[];
    pagination: { page: number; totalPages: number; totalRecords: number };
    meta?: { summary?: AssignmentMarksSummary };
  }>("/assignment-marks", {
    params: {
      institutionId: query.institutionId || undefined,
      courseId: query.courseId || undefined,
      batchId: query.batchId || undefined,
      assignmentId: query.assignmentId || undefined,
      markStatus: query.markStatus || undefined,
      search: query.search || undefined,
      page: query.page,
      limit: query.limit,
    },
    signal,
  });
  return {
    rows: response.data.data,
    pagination: response.data.pagination,
    summary: response.data.meta?.summary ?? null,
  };
}
