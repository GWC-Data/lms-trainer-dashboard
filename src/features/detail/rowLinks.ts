import { safeInternalPath } from "@/lib/safeInternalPath";

type Row = Record<string, unknown>;

const idOf = (row: Row): string => (row.id == null ? "" : encodeURIComponent(String(row.id)));

export const safeFromPath = (value: string | null | undefined): string | null =>
  safeInternalPath(value, ["/trainer/courses", "/trainer/content/modules"]);

export const moduleHref = (row: Row, from?: string): string => {
  const base = `/trainer/content/modules/${idOf(row)}`;
  return from ? `${base}?from=${encodeURIComponent(from)}` : base;
};
export const materialHref = (row: Row): string => `/trainer/content/documents/${idOf(row)}`;
export const batchHref = (row: Row): string => `/trainer/batches/${idOf(row)}`;
export const traineeHref = (row: Row): string => `/trainer/trainees/${encodeURIComponent(String(row.traineeId ?? row.id ?? ""))}`;

export const assessmentHref = (row: Row): string =>
  String(row.type ?? "").toUpperCase() === "ASSIGNMENT"
    ? `/trainer/assignments/${idOf(row)}`
    : `/trainer/quizzes/${idOf(row)}/edit`;
