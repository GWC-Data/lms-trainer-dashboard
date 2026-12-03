import { File as FileIcon, FileText, Image as ImageIcon, Presentation } from "lucide-react";
import { formatFileSize } from "@/components/ui/FileDropzone";

/** Matches backend `DOCUMENT_MIME_TYPES` & `EXTENSION_MIME_MAP` in `src/middleware/uploadConfig.ts`. */
export const DOCUMENT_MIME_TO_EXT: Record<string, string[]> = {
  "application/pdf": [".pdf"],
  "application/msword": [".doc"],
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
  "application/vnd.ms-powerpoint": [".ppt"],
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": [".pptx"],
  "text/plain": [".txt"],
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "image/webp": [".webp"],
  "image/gif": [".gif"],
};

export const DOCUMENT_ACCEPTED_EXTENSIONS = Object.values(DOCUMENT_MIME_TO_EXT).flat();
const DOCUMENT_ACCEPTED_MIMES = new Set(Object.keys(DOCUMENT_MIME_TO_EXT));

const configuredMaxMb = Number(process.env.NEXT_PUBLIC_MATERIAL_MAX_FILE_MB);
export const MAX_DOCUMENT_MB = Number.isFinite(configuredMaxMb) && configuredMaxMb > 0 ? configuredMaxMb : 50;
export const MAX_DOCUMENT_BYTES = MAX_DOCUMENT_MB * 1024 * 1024;

export function validateDocumentFile(candidate: File): string | null {
  if (candidate.size === 0) {
    return "This file appears to be empty. Choose a non-empty file.";
  }
  if (candidate.size > MAX_DOCUMENT_BYTES) {
    return `File exceeds the maximum upload size of ${formatFileSize(MAX_DOCUMENT_BYTES)}.`;
  }
  const ext = candidate.name.includes(".") ? `.${candidate.name.split(".").pop()!.toLowerCase()}` : "";
  const mimeOk = candidate.type ? DOCUMENT_ACCEPTED_MIMES.has(candidate.type.toLowerCase()) : false;
  const extOk = DOCUMENT_ACCEPTED_EXTENSIONS.includes(ext);
  if (!extOk || (candidate.type && !mimeOk && candidate.type !== "application/octet-stream")) {
    return "Unsupported file format. Allowed: PDF, Word (.doc/.docx), PowerPoint (.ppt/.pptx), Text (.txt), or Images (JPG, PNG, WEBP, GIF).";
  }
  return null;
}

export function iconForDocumentFile(file: File) {
  const mime = file.type.toLowerCase();
  const ext = `.${file.name.split(".").pop()?.toLowerCase() ?? ""}`;
  if (mime.startsWith("image/") || [".jpg", ".jpeg", ".png", ".webp", ".gif"].includes(ext)) {
    return ImageIcon;
  }
  if (mime.includes("presentation") || mime.includes("powerpoint") || ext === ".ppt" || ext === ".pptx") {
    return Presentation;
  }
  if (ext === ".pdf" || ext === ".doc" || ext === ".docx" || ext === ".txt" || mime.includes("pdf") || mime.includes("word")) {
    return FileText;
  }
  return FileIcon;
}

export function isCanceledRequest(cause: unknown): boolean {
  if (!cause || typeof cause !== "object") return false;
  const err = cause as { name?: string; code?: string };
  return err.name === "CanceledError" || err.name === "AbortError" || err.code === "ERR_CANCELED";
}
