import { apiClient } from "@/services/api/apiClient";

/**
 * GET /trainer/feedback — feedback trainees sent to the signed-in trainer (backend_lms/src/modules/feedback/feedback.ts,
 * docs/TRAINER_FEEDBACK_API.md). The server pins the query to the caller (`trainer_id = <caller>`) and never returns the
 * sender: rows carry course, batch, rating, category, comment and date only.
 *
 * Until the trainer_feedback table exists the endpoint answers 503 FEEDBACK_NOT_AVAILABLE; that is an expected state
 * ("not available yet"), reported as `{ available: false }`, not as an error.
 */

export const FEEDBACK_CATEGORIES = [
  { value: "TEACHING_QUALITY", label: "Teaching quality" },
  { value: "COMMUNICATION", label: "Communication" },
  { value: "COURSE_CONTENT", label: "Course content" },
  { value: "PACE", label: "Pace" },
  { value: "SUPPORT", label: "Support & doubt clearing" },
  { value: "OTHER", label: "Other" },
] as const;

export const categoryLabel = (value: string): string => FEEDBACK_CATEGORIES.find((c) => c.value === value)?.label ?? "Other";

export interface ReceivedFeedback {
  id: string;
  batchId: string;
  batchName: string | null;
  courseId: string;
  courseName: string | null;
  institutionId: string | null;
  institutionName: string | null;
  rating: number;
  category: string;
  comment: string;
  createdAt: string;
}

export interface ReceivedFeedbackFilters {
  institutionId?: string;
  batchId?: string;
  courseId?: string;
  category?: string;
  rating?: string;
}

export interface FeedbackRatingCount {
  stars: number;
  count: number;
}

export interface TrainerFeedbackSummary {
  hasCompletedBatch: boolean;
  completedBatchesCount: number;
  total: number;
  average: number | null;
  counts: FeedbackRatingCount[];
}

export type TrainerFeedbackSummaryResult =
  | { available: false }
  | { available: true; summary: TrainerFeedbackSummary };

export type ReceivedFeedbackResult =
  | { available: false }
  | { available: true; items: ReceivedFeedback[]; page: number; totalPages: number; totalRecords: number };

const text = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim() : null);

const toItem = (row: Record<string, unknown>): ReceivedFeedback => ({
  id: String(row.id),
  batchId: String(row.batchId ?? ""),
  batchName: text(row.batchName),
  courseId: String(row.courseId ?? ""),
  courseName: text(row.courseName),
  institutionId: text(row.institutionId),
  institutionName: text(row.institutionName),
  rating: Math.max(1, Math.min(5, Math.round(Number(row.rating) || 0))),
  category: String(row.category ?? "OTHER"),
  comment: String(row.comment ?? ""),
  createdAt: String(row.createdAt ?? ""),
});

export async function listReceivedFeedback(page: number, limit: number, filters: ReceivedFeedbackFilters, signal?: AbortSignal): Promise<ReceivedFeedbackResult> {
  const params = Object.fromEntries(Object.entries({ ...filters, page, limit }).filter(([, value]) => value !== undefined && value !== ""));
  try {
    const response = await apiClient.get("/trainer/feedback", { params, signal });
    const body = response.data ?? {};
    const rows: unknown = body.data;
    if (!Array.isArray(rows)) throw new Error("Unexpected feedback response");
    const meta = body.pagination ?? {};
    return {
      available: true,
      items: rows.map((row) => toItem(row as Record<string, unknown>)),
      page: Number(meta.page ?? page),
      totalPages: Math.max(1, Number(meta.totalPages ?? 1)),
      totalRecords: Number(meta.totalRecords ?? rows.length),
    };
  } catch (cause) {
    const response = (cause as { response?: { status?: number; data?: { error?: { code?: string } } } })?.response;
    if (response?.status === 503 && response.data?.error?.code === "FEEDBACK_NOT_AVAILABLE") return { available: false };
    throw cause;
  }
}

/** `institutionId` narrows the ratings (and the completed-batch count) to one institution; omit it for all of them. */
export async function getTrainerFeedbackSummary(signal?: AbortSignal, institutionId?: string): Promise<TrainerFeedbackSummaryResult | null> {
  try {
    const response = await apiClient.get("/trainer/feedback/summary", { signal, params: institutionId ? { institutionId } : undefined });
    const data = (response.data?.data ?? {}) as Record<string, unknown>;
    const rawCounts = Array.isArray(data.counts) ? data.counts : [];
    const countsByStar = new Map<number, number>();
    rawCounts.forEach((entry) => {
      const record = entry as Record<string, unknown>;
      const stars = Number(record.stars);
      if (stars >= 1 && stars <= 5) countsByStar.set(stars, Math.max(0, Number(record.count) || 0));
    });
    return {
      available: true,
      summary: {
        hasCompletedBatch: Boolean(data.hasCompletedBatch),
        completedBatchesCount: Math.max(0, Number(data.completedBatchesCount) || 0),
        total: Math.max(0, Number(data.total) || 0),
        average: data.average == null ? null : Number(data.average),
        counts: [5, 4, 3, 2, 1].map((stars) => ({ stars, count: countsByStar.get(stars) ?? 0 })),
      },
    };
  } catch (cause) {
    const response = (cause as { response?: { status?: number; data?: { error?: { code?: string } } } })?.response;
    if (response?.status === 503 && response.data?.error?.code === "FEEDBACK_NOT_AVAILABLE") return { available: false };
    if (response?.status === 404) return null;
    throw cause;
  }
}
