import { apiClient } from "./apiClient";
import { emitDataChanged } from "@/lib/dataEvents";
import type { MarksPreview } from "./assignmentsApi";

/** A project submission as returned by GET /projects (staff view, scoped on the server to the trainer's batches). */
export interface ProjectRecord {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  courseId: string;
  courseName: string;
  batchId: string;
  batchName: string;
  traineeId: string;
  traineeName: string | null;
  registrationNumber: string | null;
  institutionId: string;
  institutionName: string;
  /** Set when the submission answers a trainer-assigned project; null/absent for plain submissions. */
  assignmentId?: string | null;
  assignmentTitle?: string | null;
  isLate?: boolean;
}

export interface ProjectListSummary {
  total: number;
  trainees: number;
}

export interface ProjectListQuery {
  institutionId?: string;
  courseId?: string;
  batchId?: string;
  assignmentId?: string;
  search?: string;
  page: number;
  limit: number;
  /** Ask for the filtered totals in the same response (one request instead of separate KPI calls). */
  includeSummary?: boolean;
}

const LATIN1_NON_ASCII = /[\u0080-\u00ff]/;
const utf8FatalDecoder = new TextDecoder("utf-8", { fatal: true });

/**
 * Recover UTF-8 filenames corrupted when multipart parsers decode raw UTF-8 filename bytes
 * as Latin-1 (e.g. `→` becoming `â†’`). Never strips legitimate Unicode characters.
 */
export const repairUtf8Mojibake = (value: string): string => {
  if (!value || !LATIN1_NON_ASCII.test(value)) return value;
  const bytes = new Uint8Array(value.length);
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code > 0xff) return value;
    bytes[i] = code;
  }
  try {
    return utf8FatalDecoder.decode(bytes) || value;
  } catch {
    return value;
  }
};

const normalizeProject = (record: ProjectRecord): ProjectRecord => ({
  ...record,
  fileName: repairUtf8Mojibake(record.fileName),
});

export async function listProjects(query: ProjectListQuery, signal?: AbortSignal) {
  const response = await apiClient.get<{
    data: ProjectRecord[];
    pagination: { page: number; totalPages: number; totalRecords: number };
    meta?: { summary?: ProjectListSummary };
  }>("/projects", {
    params: {
      institutionId: query.institutionId || undefined,
      courseId: query.courseId || undefined,
      batchId: query.batchId || undefined,
      assignmentId: query.assignmentId || undefined,
      search: query.search || undefined,
      page: query.page,
      limit: query.limit,
      includeSummary: query.includeSummary ? "true" : undefined,
    },
    signal,
  });
  return {
    rows: response.data.data.map(normalizeProject),
    pagination: response.data.pagination,
    summary: response.data.meta?.summary ?? null,
  };
}

export async function getProject(id: string, signal?: AbortSignal): Promise<ProjectRecord> {
  const response = await apiClient.get<{ data: ProjectRecord }>(`/projects/${encodeURIComponent(id)}`, { signal });
  return normalizeProject(response.data.data);
}

/** The document is streamed by the API after a scope check; no storage URL ever reaches the browser. */
export const projectFilePath = (id: string, download = false) =>
  `/projects/${encodeURIComponent(id)}/file${download ? "?download=1" : ""}`;

/** Submitted documents carry no separate title, so the file name (without its extension) is the project's name. */
export const projectTitle = (p: Pick<ProjectRecord, "fileName">) => p.fileName.replace(/\.[^./\\]+$/, "") || p.fileName;

/** Compact file type label for metadata lines (e.g. "PDF", "DOCX"). */
export const projectFileKindLabel = (p: Pick<ProjectRecord, "fileName" | "mimeType">): string => {
  const mime = String(p.mimeType ?? "").toLowerCase();
  const lowerName = String(p.fileName ?? "").toLowerCase();
  if (mime === "application/pdf" || lowerName.endsWith(".pdf")) return "PDF";
  if (mime.includes("wordprocessingml") || lowerName.endsWith(".docx")) return "DOCX";
  if (mime === "application/msword" || lowerName.endsWith(".doc")) return "DOC";
  const match = /\.([a-z0-9]+)$/i.exec(p.fileName ?? "");
  return match ? match[1].toUpperCase() : "FILE";
};

export const projectStatusCode = (cause: unknown): number | undefined =>
  (cause as { response?: { status?: number } })?.response?.status;

// ---------------------------------------------------------------------------
// Trainer-assigned projects
// ---------------------------------------------------------------------------

export type AssignmentStatus = "PUBLISHED" | "CLOSED";
export type AssignmentTraineeStatus = "SUBMITTED" | "LATE" | "PENDING";

export interface AssignmentCounts {
  assignedTrainees: number;
  submitted: number;
  late: number;
  pending: number;
  /** Submissions with marks given (0 until marks exist). */
  evaluated?: number;
}

export interface AssignmentBatch {
  id: string;
  name: string;
  /** Which institution the batch belongs to (a project can span batches of two institutions). */
  institutionId?: string | null;
  institutionName?: string | null;
}

export interface ProjectAssignment {
  id: string;
  title: string;
  description: string;
  deadline: string;
  status: AssignmentStatus;
  courseId: string;
  courseName: string | null;
  createdBy: string;
  createdAt?: string;
  /** Optional maximum marks; null / absent = the project is not graded. */
  maxMarks?: number | null;
  batches: AssignmentBatch[];
  counts: AssignmentCounts;
}

export interface AssignmentTrainee {
  enrollmentId: string;
  traineeId: string;
  traineeName: string | null;
  registrationNumber: string | null;
  batchId: string;
  batchName: string;
  submissionId: string | null;
  submittedAt: string | null;
  fileName: string | null;
  status: AssignmentTraineeStatus;
  marks?: number | null;
  remarks?: string | null;
  evaluatedAt?: string | null;
}

export interface ProjectAssignmentDetail extends ProjectAssignment {
  createdByName: string | null;
  trainees: AssignmentTrainee[];
}

export interface AssignmentListQuery {
  institutionId?: string;
  courseId?: string;
  batchId?: string;
  status?: AssignmentStatus | "";
  search?: string;
  page: number;
  limit: number;
}

export interface AssignmentInput {
  title: string;
  description: string;
  /** "YYYY-MM-DDTHH:mm" is read by the API as Asia/Kolkata wall-clock time. */
  deadline: string;
  batchIds: string[];
  /** Omit or null for an ungraded project. */
  maxMarks?: number | null;
}

export async function listProjectAssignments(query: AssignmentListQuery, signal?: AbortSignal) {
  const response = await apiClient.get<{
    data: ProjectAssignment[];
    pagination: { page: number; totalPages: number; totalRecords: number };
  }>("/project-assignments", {
    params: {
      institutionId: query.institutionId || undefined,
      courseId: query.courseId || undefined,
      batchId: query.batchId || undefined,
      status: query.status || undefined,
      search: query.search || undefined,
      page: query.page,
      limit: query.limit,
    },
    signal,
  });
  return { rows: response.data.data, pagination: response.data.pagination };
}

const normalizeAssignmentDetail = (detail: ProjectAssignmentDetail): ProjectAssignmentDetail => ({
  ...detail,
  trainees: (detail.trainees ?? []).map((t) => ({ ...t, fileName: t.fileName ? repairUtf8Mojibake(t.fileName) : t.fileName })),
});

export async function getProjectAssignment(id: string, signal?: AbortSignal): Promise<ProjectAssignmentDetail> {
  const response = await apiClient.get<{ data: ProjectAssignmentDetail }>(`/project-assignments/${encodeURIComponent(id)}`, { signal });
  return normalizeAssignmentDetail(response.data.data);
}

export async function createProjectAssignment(input: AssignmentInput): Promise<ProjectAssignmentDetail> {
  const response = await apiClient.post<{ data: ProjectAssignmentDetail }>("/project-assignments", input);
  return normalizeAssignmentDetail(response.data.data);
}

export async function updateProjectAssignment(id: string, input: AssignmentInput): Promise<ProjectAssignmentDetail> {
  const response = await apiClient.put<{ data: ProjectAssignmentDetail }>(`/project-assignments/${encodeURIComponent(id)}`, input);
  return normalizeAssignmentDetail(response.data.data);
}

export async function setProjectAssignmentStatus(id: string, action: "close" | "reopen"): Promise<ProjectAssignmentDetail> {
  const response = await apiClient.post<{ data: ProjectAssignmentDetail }>(`/project-assignments/${encodeURIComponent(id)}/${action}`);
  return normalizeAssignmentDetail(response.data.data);
}

export async function deleteProjectAssignment(id: string): Promise<void> {
  await apiClient.delete(`/project-assignments/${encodeURIComponent(id)}`);
}

/** Submitted / total for the "Submitted x/y" cell (late submissions count as submitted). */
export const assignmentSubmittedCount = (c: AssignmentCounts) => c.submitted + c.late;

/** "Due in 3 days" / "Due today" / "Overdue", from the deadline instant. */
export const deadlineBadge = (deadlineIso: string, now = Date.now()): { label: string; overdue: boolean } => {
  const diff = new Date(deadlineIso).getTime() - now;
  if (Number.isNaN(diff)) return { label: "", overdue: false };
  if (diff <= 0) return { label: "Overdue", overdue: true };
  const hours = diff / 3_600_000;
  if (hours < 24) return { label: hours < 1 ? "Due within an hour" : `Due in ${Math.floor(hours)} h`, overdue: false };
  const days = Math.floor(hours / 24);
  return { label: `Due in ${days} day${days === 1 ? "" : "s"}`, overdue: false };
};

export const ASSIGNMENTS_UNAVAILABLE_MESSAGE = "Project assignments are not available yet.";

/**
 * True when the server cannot serve assignments yet: 503 (table not installed) or a 404 ROUTE_NOT_FOUND (a backend build
 * without the feature). A 404 for a specific assignment (a real "not found") is not this.
 */
export const isAssignmentsUnavailable = (cause: unknown): boolean => {
  const response = (cause as { response?: { status?: number; data?: { error?: { code?: string } } } })?.response;
  return response?.status === 503 || (response?.status === 404 && response.data?.error?.code === "ROUTE_NOT_FOUND");
};

// ---------------------------------------------------------------------------
// Marks
// ---------------------------------------------------------------------------

export interface ProjectEvaluationInput {
  marks: number;
  remarks?: string;
}

export async function saveProjectEvaluation(assignmentId: string, submissionId: string, input: ProjectEvaluationInput) {
  const response = await apiClient.put<{ data: { submissionId: string; marks: number; maxMarks: number; remarks: string | null } }>(
    `/project-assignments/${encodeURIComponent(assignmentId)}/submissions/${encodeURIComponent(submissionId)}/evaluation`,
    input
  );
  return response.data.data;
}

export async function clearProjectEvaluation(assignmentId: string, submissionId: string): Promise<void> {
  await apiClient.delete(`/project-assignments/${encodeURIComponent(assignmentId)}/submissions/${encodeURIComponent(submissionId)}/evaluation`);
}

/** "45 / 50", or "Not graded" when no mark was given. */
export const marksLabel = (marks: number | null | undefined, max: number | null | undefined): string =>
  marks === null || marks === undefined ? "Not graded" : max ? `${marks} / ${max}` : String(marks);

// ---------------------------------------------------------------------------
// Batch project report
// ---------------------------------------------------------------------------

export type ProjectCellStatus = "SUBMITTED" | "LATE" | "PENDING";

export interface ReportProject {
  id: string;
  title: string;
  deadline: string;
  status: AssignmentStatus;
  maxMarks: number | null;
}

export interface ProjectReportCell {
  assignmentId: string;
  status: ProjectCellStatus;
  submittedAt: string | null;
  fileName: string | null;
  submissionId: string | null;
  marks: number | null;
  maxMarks: number | null;
  remarks: string | null;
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
  averagePct: number | null;
  other: { count: number; latestAt: string | null };
}

export interface ProjectReport {
  batch: { id: string; name: string; code: string; courseName: string; institutionName: string };
  projects: ReportProject[];
  selectedProject: ReportProject | null;
  summary: {
    traineeProjectPairs: number;
    submitted: number;
    late: number;
    pending: number;
    evaluated: number;
    gradedProjects: number;
    completionPct: number | null;
    totalTrainees: number;
    totalProjects: number;
    otherSubmissions: number;
  };
  rows: ProjectReportRow[];
  pagination: { page: number; limit: number; totalRecords: number; totalPages: number };
  assignmentsAvailable: boolean;
  marksAvailable: boolean;
}

export async function getProjectReport(
  batchId: string,
  query: { assignmentId?: string; status?: string; search?: string; page: number; limit: number },
  signal?: AbortSignal
): Promise<ProjectReport> {
  const response = await apiClient.get<{ data: ProjectReport }>(`/reports/batches/${encodeURIComponent(batchId)}/projects`, {
    params: {
      assignmentId: query.assignmentId || undefined,
      status: query.status || undefined,
      search: query.search || undefined,
      page: query.page,
      limit: query.limit,
    },
    signal,
  });
  return response.data.data;
}

export const projectReportExportPath = (batchId: string, assignmentId?: string) =>
  `/reports/batches/${encodeURIComponent(batchId)}/projects/export${assignmentId ? `?assignmentId=${encodeURIComponent(assignmentId)}` : ""}`;

// ---------------------------------------------------------------------------
// Project marks (GET/PUT /project-assignments/:id/marks, template, preview; GET /project-marks)
// ---------------------------------------------------------------------------

export type ProjectMarkStatus = "EVALUATED" | "PENDING" | "NOT_SUBMITTED";

export interface ProjectRegisterRow {
  enrollmentId: string;
  traineeId: string;
  registrationNumber: string | null;
  name: string;
  batchId: string;
  batchName: string;
  submissionId: string | null;
  fileName: string | null;
  submittedAt: string | null;
  isLate: boolean;
  status: ProjectMarkStatus;
  maxMarks: number | null;
  obtainedMarks: number | null;
  percentage: number | null;
  remarks: string | null;
  evaluatedAt: string | null;
  evaluatedBy: string | null;
  version: number;
}

export interface ProjectMarksRegister {
  assignment: { id: string; title: string; status: string; deadline: string; courseId: string; courseName: string | null; maxMarks: number | null };
  rows: ProjectRegisterRow[];
  summary: { eligible: number; submitted: number; evaluated: number; pending: number; notSubmitted: number };
}

export async function getProjectMarksRegister(id: string, signal?: AbortSignal): Promise<ProjectMarksRegister> {
  const response = await apiClient.get<{ data: ProjectMarksRegister }>(`/project-assignments/${encodeURIComponent(id)}/marks`, { signal });
  return response.data.data;
}

export async function saveProjectMarks(
  id: string,
  entries: Array<{ enrollmentId: string; obtainedMarks: number; remarks: string | null; expectedVersion: number }>,
  source: "MANUAL" | "EXCEL" = "MANUAL"
) {
  const response = await apiClient.put<{ data: { saved: number; created: number; corrected: number; unchanged: number } }>(
    `/project-assignments/${encodeURIComponent(id)}/marks`,
    { entries, source }
  );
  emitDataChanged("/project-assignments");
  emitDataChanged("/projects");
  return response.data.data;
}

export const projectMarksTemplatePath = (id: string) => `/project-assignments/${encodeURIComponent(id)}/marks/template`;

export async function previewProjectMarks(id: string, file: File): Promise<MarksPreview> {
  const form = new FormData();
  form.append("file", file);
  const response = await apiClient.post<{ data: MarksPreview }>(`/project-assignments/${encodeURIComponent(id)}/marks/preview`, form, {
    headers: { "Content-Type": undefined },
  });
  return response.data.data;
}

/** One trainee's mark on one graded project (GET /project-marks). */
export interface ProjectMarkRow {
  projectAssignmentId: string;
  projectTitle: string;
  projectStatus: string;
  enrollmentId: string;
  traineeId: string;
  registrationNumber: string | null;
  traineeName: string | null;
  courseName: string;
  batchId: string;
  batchName: string;
  institutionId: string;
  institutionName: string;
  submissionId: string | null;
  fileName: string | null;
  submittedAt: string | null;
  isLate: boolean;
  maxMarks: number;
  marks: number | null;
  percentage: number | null;
  remarks: string | null;
  evaluatedAt: string | null;
  status: ProjectMarkStatus;
  /** The evaluation version to send back as expectedVersion when saving (0 = not evaluated yet). */
  version?: number;
}

export interface ProjectMarksSummary {
  evaluated: number;
  pending: number;
  notSubmitted: number;
  avgMarks: number | null;
  avgPercentage: number | null;
}

export interface ProjectMarksQuery {
  institutionId?: string;
  courseId?: string;
  batchId?: string;
  projectAssignmentId?: string;
  markStatus?: string;
  search?: string;
  page: number;
  limit: number;
}

export async function listProjectMarks(query: ProjectMarksQuery, signal?: AbortSignal) {
  const response = await apiClient.get<{
    data: ProjectMarkRow[];
    pagination: { page: number; totalPages: number; totalRecords: number };
    meta?: { summary?: ProjectMarksSummary };
  }>("/project-marks", {
    params: {
      institutionId: query.institutionId || undefined,
      courseId: query.courseId || undefined,
      batchId: query.batchId || undefined,
      projectAssignmentId: query.projectAssignmentId || undefined,
      markStatus: query.markStatus || undefined,
      search: query.search || undefined,
      page: query.page,
      limit: query.limit,
    },
    signal,
  });
  return { rows: response.data.data, pagination: response.data.pagination, summary: response.data.meta?.summary ?? null };
}
