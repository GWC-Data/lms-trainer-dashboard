import { apiClient } from "@/services/api/apiClient";

export type AssignmentStatus = "DRAFT" | "PUBLISHED" | "CLOSED";

interface SavedAssignment {
  id: string;
}

export interface AssignmentFormValues {
  batchId?: string;
  batchIds?: string[];
  title: string;
  description: string;
  maxMarks: string;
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

const progressHandler = (onProgress?: (percent: number) => void) =>
  onProgress
    ? (event: { loaded: number; total?: number }) => {
        if (event.total && event.total > 0) onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
      }
    : undefined;

export async function createAssignment(
  values: AssignmentFormValues,
  file: File | null,
  onProgress?: (percent: number) => void
): Promise<SavedAssignment> {
  const response = await apiClient.post<{ data: SavedAssignment }>("/assignments", toFormData(values, file, true), {
    headers: { "Content-Type": undefined },
    onUploadProgress: progressHandler(onProgress),
  });
  return response.data.data;
}

interface AssignmentDistributionItemResult {
  batchId: string;
  status: "CREATED" | "EXISTS" | "FAILED";
  message?: string;
}

interface AssignmentDistributionResponse {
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
  return response.data.data;
}

export async function updateAssignment(
  id: string,
  values: Partial<AssignmentFormValues>,
  file: File | null,
  onProgress?: (percent: number) => void
): Promise<SavedAssignment> {
  const response = await apiClient.put<{ data: SavedAssignment }>(
    `/assignments/${encodeURIComponent(id)}`,
    toFormData(values, file, false, true),
    {
      headers: { "Content-Type": undefined },
      onUploadProgress: progressHandler(onProgress),
    }
  );
  return response.data.data;
}

interface MarkEntryInput {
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
  return response.data.data;
}

export const marksTemplatePath = (id: string) => `/assignments/${encodeURIComponent(id)}/marks/template`;
export const attachmentPath = (id: string, download = true) => `/assignments/${encodeURIComponent(id)}/attachment${download ? "?download=1" : ""}`;

interface MarksPreviewRow {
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
