import { apiClient } from "./apiClient";
import type { MarksPreview } from "./assignmentsApi";

const LATIN1_NON_ASCII = /[\u0080-\u00ff]/;
const utf8FatalDecoder = new TextDecoder("utf-8", { fatal: true });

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

export const projectFilePath = (id: string, download = false) =>
  `/projects/${encodeURIComponent(id)}/file${download ? "?download=1" : ""}`;

export const projectTitle = (p: { fileName: string }) => p.fileName.replace(/\.[^./\\]+$/, "") || p.fileName;

export const projectFileKindLabel = (p: { fileName: string; mimeType?: string | null }): string => {
  const mime = String(p.mimeType ?? "").toLowerCase();
  const lowerName = String(p.fileName ?? "").toLowerCase();
  if (mime === "application/pdf" || lowerName.endsWith(".pdf")) return "PDF";
  if (mime.includes("wordprocessingml") || lowerName.endsWith(".docx")) return "DOCX";
  if (mime === "application/msword" || lowerName.endsWith(".doc")) return "DOC";
  const match = /\.([a-z0-9]+)$/i.exec(p.fileName ?? "");
  return match ? match[1].toUpperCase() : "FILE";
};

export type AssignmentStatus = "PUBLISHED" | "CLOSED";

interface AssignmentInput {
  title: string;
  description: string;
  deadline: string;
  batchIds: string[];
  maxMarks?: number | null;
}

export async function createProjectAssignment(input: AssignmentInput): Promise<void> {
  await apiClient.post("/project-assignments", input);
}

export async function updateProjectAssignment(id: string, input: AssignmentInput): Promise<void> {
  await apiClient.put(`/project-assignments/${encodeURIComponent(id)}`, input);
}

export async function setProjectAssignmentStatus(id: string, action: "close" | "reopen"): Promise<void> {
  await apiClient.post(`/project-assignments/${encodeURIComponent(id)}/${action}`);
}

export async function deleteProjectAssignment(id: string): Promise<void> {
  await apiClient.delete(`/project-assignments/${encodeURIComponent(id)}`);
}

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

export async function saveProjectMarks(
  id: string,
  entries: Array<{ enrollmentId: string; obtainedMarks: number; remarks: string | null; expectedVersion: number }>,
  source: "MANUAL" | "EXCEL" = "MANUAL"
) {
  const response = await apiClient.put<{ data: { saved: number; created: number; corrected: number; unchanged: number } }>(
    `/project-assignments/${encodeURIComponent(id)}/marks`,
    { entries, source }
  );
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
