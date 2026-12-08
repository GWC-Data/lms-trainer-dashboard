import { apiClient } from "@/services/api/apiClient";
import { emitDataChanged } from "@/lib/dataEvents";

/**
 * Classroom assignments (backend: modules/assignments, migration 0032). Trainees submit nothing: the trainer records the
 * marks. Everything is scoped to one authorised batch on the server.
 *
 *   GET  /assignments                              list (+ meta.summary KPIs)
 *   POST /assignments  (multipart, optional file)  create for one batch
 *   PUT  /assignments/:id (multipart)              edit / publish / close
 *   GET  /assignments/:id/marks                    complete roster with evaluations
 *   PUT  /assignments/:id/marks                    save marks (manual and Excel confirm share this)
 *   GET  /assignments/:id/marks/template           .xlsx template
 *   POST /assignments/:id/marks/preview            validate a completed template (writes nothing)
 *   GET  /reports/batches/:batchId/assignments[/export]
 */

export type AssignmentStatus = "DRAFT" | "PUBLISHED" | "CLOSED";

export interface AssignmentScopeBatch {
  id: string;
  batchId: string;
  batchName: string;
  institutionId: string | null;
  institutionName: string | null;
  status: string;
  hasActivity: boolean;
}

export interface AssignmentRecord {
  id: string;
  title: string;
  description: string | null;
  status: AssignmentStatus;
  maxMarks: number;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  batchId: string;
  batchName: string;
  batchCode: string;
  /** Effective lifecycle status of the batch (ACTIVE, PLANNED, ENDED, COMPLETED, CANCELLED). */
  batchStatus?: string;
  courseId: string;
  courseName: string;
  institutionId: string | null;
  institutionName: string | null;
  attachmentName: string | null;
  attachmentMimeType: string | null;
  attachmentSizeBytes: number | null;
  eligibleCount?: number;
  evaluatedCount?: number;
  createdBy?: string;
  hasActivity?: boolean;
  scopeBatches?: AssignmentScopeBatch[];
}

export interface AssignmentListSummary {
  total: number;
  published: number;
  pendingEvaluations: number;
}

export interface AssignmentListQuery {
  institutionId?: string;
  courseId?: string;
  batchId?: string;
  status?: string;
  search?: string;
  page: number;
  limit: number;
}

export async function listAssignments(query: AssignmentListQuery, signal?: AbortSignal) {
  const response = await apiClient.get<{
    data: AssignmentRecord[];
    pagination: { page: number; totalPages: number; totalRecords: number };
    meta?: { summary?: AssignmentListSummary };
  }>("/assignments", {
    params: {
      institutionId: query.institutionId || undefined,
      courseId: query.courseId || undefined,
      batchId: query.batchId || undefined,
      assignmentStatus: query.status || undefined,
      search: query.search || undefined,
      page: query.page,
      limit: query.limit,
    },
    signal,
  });
  return {
    rows: response.data.data,
    pagination: response.data.pagination,
    summary: response.data.meta?.summary ?? { total: 0, published: 0, pendingEvaluations: 0 },
  };
}

export interface AssignmentFormValues {
  batchId?: string;
  batchIds?: string[];
  title: string;
  description: string;
  maxMarks: string;
  /** Local date-time (YYYY-MM-DDTHH:mm) or "". */
  scheduledStart: string;
  scheduledEnd: string;
  status: AssignmentStatus;
}

const toIso = (local: string): string => new Date(local).toISOString();

function toFormData(
  values: Partial<AssignmentFormValues>,
  file: File | null,
  includeBatch: boolean,
  includeBatchIds = false
): FormData {
  const form = new FormData();
  if (includeBatch && values.batchId) form.append("batchId", values.batchId);
  if (includeBatchIds && values.batchIds) form.append("batchIds", JSON.stringify(values.batchIds));
  if (values.title !== undefined) form.append("title", values.title.trim());
  if (values.description !== undefined) form.append("description", values.description);
  if (values.maxMarks !== undefined && values.maxMarks !== "") form.append("maxMarks", values.maxMarks);
  if (values.scheduledStart) form.append("scheduledStart", toIso(values.scheduledStart));
  if (values.scheduledEnd) form.append("scheduledEnd", toIso(values.scheduledEnd));
  if (values.status) form.append("status", values.status);
  if (file) form.append("file", file);
  return form;
}

/** Upload progress (0-100) reporter for the multipart requests below. */
const progressHandler = (onProgress?: (percent: number) => void) =>
  onProgress
    ? (event: { loaded: number; total?: number }) => {
        if (event.total && event.total > 0) onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
      }
    : undefined;

export async function getAssignment(id: string, signal?: AbortSignal): Promise<AssignmentRecord> {
  const response = await apiClient.get<{ data: AssignmentRecord }>(`/assignments/${encodeURIComponent(id)}`, { signal });
  return response.data.data;
}

export async function createAssignment(
  values: AssignmentFormValues,
  file: File | null,
  onProgress?: (percent: number) => void
): Promise<AssignmentRecord> {
  const response = await apiClient.post<{ data: AssignmentRecord }>("/assignments", toFormData(values, file, true), {
    headers: { "Content-Type": undefined },
    onUploadProgress: progressHandler(onProgress),
  });
  emitDataChanged("/assignments");
  return response.data.data;
}

export interface AssignmentDistributionItemResult {
  batchId: string;
  status: "CREATED" | "EXISTS" | "FAILED";
  assignment?: AssignmentRecord;
  message?: string;
}

export interface AssignmentDistributionResponse {
  results: AssignmentDistributionItemResult[];
  summary: { requested: number; created: number; existing: number; failed: number };
}

export async function distributeAssignments(
  values: Omit<AssignmentFormValues, "batchId"> & {
    courseId: string;
    batchIds: string[];
    clientRequestId?: string;
  },
  file: File | null,
  onProgress?: (percent: number) => void
): Promise<AssignmentDistributionResponse> {
  const form = toFormData(values, file, false);
  form.append("courseId", values.courseId);
  form.append("batchIds", JSON.stringify(values.batchIds));
  if (values.clientRequestId) form.append("clientRequestId", values.clientRequestId);

  const response = await apiClient.post<{ data: AssignmentDistributionResponse }>("/assignments/distribute", form, {
    headers: { "Content-Type": undefined },
    onUploadProgress: progressHandler(onProgress),
  });
  emitDataChanged("/assignments");
  return response.data.data;
}

export async function updateAssignment(
  id: string,
  values: Partial<AssignmentFormValues>,
  file: File | null,
  onProgress?: (percent: number) => void
): Promise<AssignmentRecord> {
  const response = await apiClient.put<{ data: AssignmentRecord }>(
    `/assignments/${encodeURIComponent(id)}`,
    toFormData(values, file, false, true),
    {
      headers: { "Content-Type": undefined },
      onUploadProgress: progressHandler(onProgress),
    }
  );
  emitDataChanged("/assignments");
  return response.data.data;
}

export interface RegisterRow {
  enrollmentId: string;
  traineeId: string;
  registrationNumber: string;
  name: string;
  status: "PENDING" | "EVALUATED";
  maxMarks: number;
  obtainedMarks: number | null;
  percentage: number | null;
  remarks: string | null;
  evaluatedAt: string | null;
  evaluatedBy: string | null;
  version: number;
}

export interface MarksRegister {
  assignment: AssignmentRecord;
  rows: RegisterRow[];
  summary: { eligible: number; evaluated: number; pending: number };
}

export async function getMarksRegister(id: string, signal?: AbortSignal): Promise<MarksRegister> {
  const response = await apiClient.get<{ data: MarksRegister }>(`/assignments/${encodeURIComponent(id)}/marks`, { signal });
  return response.data.data;
}

export interface MarkEntryInput {
  enrollmentId: string;
  obtainedMarks: number;
  remarks: string | null;
  expectedVersion: number;
}

export async function saveMarks(id: string, entries: MarkEntryInput[], source: "MANUAL" | "EXCEL" = "MANUAL") {
  const response = await apiClient.put<{ data: { saved: number; created: number; corrected: number; unchanged: number } }>(
    `/assignments/${encodeURIComponent(id)}/marks`,
    { entries, source }
  );
  emitDataChanged("/assignments");
  return response.data.data;
}

export const marksTemplatePath = (id: string) => `/assignments/${encodeURIComponent(id)}/marks/template`;
export const attachmentPath = (id: string, download = true) => `/assignments/${encodeURIComponent(id)}/attachment${download ? "?download=1" : ""}`;

export interface MarksPreviewRow {
  rowNumber: number;
  registrationNumber: string;
  traineeName: string;
  outcome: "VALID" | "UNCHANGED" | "SKIPPED" | "INVALID";
  obtainedMarks: number | null;
  remarks: string | null;
  message: string | null;
  enrollmentId: string | null;
  expectedVersion: number;
}

export interface MarksPreview {
  fileName: string;
  summary: { valid: number; unchanged: number; skipped: number; invalid: number; total: number };
  rows: MarksPreviewRow[];
  entries: MarkEntryInput[];
  fileErrors: string[];
}

export async function previewMarks(id: string, file: File): Promise<MarksPreview> {
  const form = new FormData();
  form.append("file", file);
  const response = await apiClient.post<{ data: MarksPreview }>(`/assignments/${encodeURIComponent(id)}/marks/preview`, form, {
    headers: { "Content-Type": undefined },
  });
  return response.data.data;
}

// ---------------------------------------------------------------------------
// Assignment report
// ---------------------------------------------------------------------------

export type AssignmentState = "EVALUATED" | "PENDING";

export interface ReportAssignment {
  id: string;
  title: string;
  maxMarks: number;
  status: string;
  dueDate: string | null;
}

export interface AssignmentReportCell {
  assignmentId: string;
  state: AssignmentState;
  obtainedMarks: number | null;
  maxMarks: number;
  percentage: number | null;
  evaluatedAt: string | null;
  remarks: string | null;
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

export interface AssignmentReport {
  batch: { id: string; name: string; code: string; courseName: string; institutionName: string };
  assignments: ReportAssignment[];
  selectedAssignment: ReportAssignment | null;
  summary: {
    population: "TRAINEES" | "ASSIGNMENTS";
    total: number;
    evaluated: number;
    pending: number;
    averagePercentage: number | null;
    totalTrainees: number;
    totalAssignments: number;
  };
  rows: AssignmentReportRow[];
  pagination: { page: number; limit: number; totalRecords: number; totalPages: number };
}

export async function getAssignmentReport(
  batchId: string,
  query: { assignmentId?: string; status?: string; search?: string; page: number; limit: number },
  signal?: AbortSignal
): Promise<AssignmentReport> {
  const response = await apiClient.get<{ data: AssignmentReport }>(`/reports/batches/${encodeURIComponent(batchId)}/assignments`, {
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

export const assignmentExportPath = (batchId: string, assignmentId?: string) =>
  `/reports/batches/${encodeURIComponent(batchId)}/assignments/export${assignmentId ? `?assignmentId=${encodeURIComponent(assignmentId)}` : ""}`;
