import { safeInternalPath } from "@/lib/safeInternalPath";

type Row = Record<string, unknown>;

const idOf = (row: Row): string => (row.id == null ? "" : encodeURIComponent(String(row.id)));

/**
 * A "return to" path is only trusted when it is a same-origin course or module page, so a crafted ?from= can never
 * send the browser to another site.
 */
export const safeFromPath = (value: string | null | undefined): string | null =>
  safeInternalPath(value, ["/trainer/courses", "/trainer/content/modules"]);

/** Module detail; `from` lets the page's Back link return to where the user came from (e.g. the course page). */
export const moduleHref = (row: Row, from?: string): string => {
  const base = `/trainer/content/modules/${idOf(row)}`;
  return from ? `${base}?from=${encodeURIComponent(from)}` : base;
};
export const materialHref = (row: Row): string => `/trainer/content/documents/${idOf(row)}`;
export const batchHref = (row: Row): string => `/trainer/batches/${idOf(row)}`;
export const traineeHref = (row: Row): string => `/trainer/trainees/${encodeURIComponent(String(row.traineeId ?? row.id ?? ""))}`;

/** Quizzes open in the quiz page (editable draft / read-only when published), assignments in their own detail page. */
export const assessmentHref = (row: Row): string =>
  String(row.type ?? "").toUpperCase() === "ASSIGNMENT"
    ? `/trainer/assignments/${idOf(row)}`
    : `/trainer/quizzes/${idOf(row)}/edit`;
