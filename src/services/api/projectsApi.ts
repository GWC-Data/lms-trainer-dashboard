import { apiClient } from "./apiClient";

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
}

export interface ProjectListSummary {
  total: number;
  trainees: number;
}

export interface ProjectListQuery {
  institutionId?: string;
  courseId?: string;
  batchId?: string;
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
