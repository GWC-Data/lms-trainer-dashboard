import { APP_TIME_ZONE, dateOnly } from "./dateOnly";

/**
 * Canonical batch lifecycle status resolution matching backend `core/batchLifecycle.ts`.
 *
 * Persisted `batches.status` holds workflow states: PLANNED | ACTIVE | COMPLETED | CANCELLED.
 * Effective lifecycle (`effectiveStatus` / UI display & filtering) resolves:
 *  - CANCELLED : Explicitly cancelled (terminal; never overwritten by dates).
 *  - COMPLETED : Formally completed through the authorized workflow (terminal; distinct from Ended).
 *  - PLANNED   : Non-terminal batch before its start date (`today < startDate`).
 *  - ACTIVE    : Non-terminal batch within `[startDate, endDate]` inclusive.
 *  - ENDED     : Non-terminal batch whose scheduled end date has passed (`today > endDate`) without formal completion.
 */

export const EFFECTIVE_BATCH_STATUSES = [
  "PLANNED",
  "ACTIVE",
  "ENDED",
  "COMPLETED",
  "CANCELLED",
] as const;

export type EffectiveBatchStatus = (typeof EFFECTIVE_BATCH_STATUSES)[number];

export const BATCH_STATUS_FILTER_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "ACTIVE", label: "Active" },
  { value: "PLANNED", label: "Planned" },
  { value: "ENDED", label: "Ended" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELLED", label: "Cancelled" },
];

const EFFECTIVE_SET = new Set<string>(EFFECTIVE_BATCH_STATUSES);

const todayFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: APP_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const clockFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: APP_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Minutes since midnight right now in the application time zone (Asia/Kolkata). */
export const nowMinutesInBatchZone = (now: Date = new Date()): number => {
  const parts = clockFormatter.formatToParts(now);
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return hour * 60 + minute;
};

/** Current calendar date (YYYY-MM-DD) in the application time zone (Asia/Kolkata). */
export const todayInBatchZone = (now: Date = new Date()): string => todayFormatter.format(now);

/** Normalize an unknown status value to an EffectiveBatchStatus if recognized. */
export const normalizeEffectiveStatus = (value: unknown): EffectiveBatchStatus | "" => {
  const upper = String(value ?? "").trim().toUpperCase();
  return EFFECTIVE_SET.has(upper) ? (upper as EffectiveBatchStatus) : "";
};

/**
 * Compute effective lifecycle status from persisted status and inclusive [startDate, endDate]
 * calendar dates in Asia/Kolkata. Mirrors backend `computeEffectiveBatchStatus`.
 */
export const computeEffectiveBatchStatus = (
  persistedStatus: unknown,
  startDate: unknown,
  endDate: unknown,
  today: string = todayInBatchZone()
): EffectiveBatchStatus | "" => {
  const status = String(persistedStatus ?? "").trim().toUpperCase();
  if (status === "CANCELLED") return "CANCELLED";
  if (status === "COMPLETED") return "COMPLETED";
  if (status === "ENDED") return "ENDED";

  const startYmd = dateOnly(startDate);
  const endYmd = dateOnly(endDate);
  if (startYmd && endYmd) {
    if (today < startYmd) return "PLANNED";
    if (today <= endYmd) return "ACTIVE";
    return "ENDED";
  }

  return status === "ACTIVE" || status === "PLANNED" ? (status as EffectiveBatchStatus) : "";
};

export interface BatchStatusLike {
  effectiveStatus?: unknown;
  effective_status?: unknown;
  status?: unknown;
  startDate?: unknown;
  start_date?: unknown;
  endDate?: unknown;
  end_date?: unknown;
}

/**
 * Single source of truth for resolving a batch's lifecycle status across the Trainer Portal.
 * Prefers server-computed `effectiveStatus` and falls back to Asia/Kolkata date comparison.
 */
export const resolveBatchStatus = (
  batch: BatchStatusLike | null | undefined
): EffectiveBatchStatus | "" => {
  if (!batch) return "";
  const explicitEffective = normalizeEffectiveStatus(batch.effectiveStatus ?? batch.effective_status);
  if (explicitEffective) return explicitEffective;
  return computeEffectiveBatchStatus(
    batch.status,
    batch.startDate ?? batch.start_date,
    batch.endDate ?? batch.end_date
  );
};

export const isBatchActive = (batch: BatchStatusLike | null | undefined): boolean =>
  resolveBatchStatus(batch) === "ACTIVE";

export const isBatchCancelled = (batch: BatchStatusLike | null | undefined): boolean =>
  resolveBatchStatus(batch) === "CANCELLED";

/** True only when formally marked COMPLETED in the backend workflow (distinct from date-based ENDED). */
export const isBatchCompleted = (batch: BatchStatusLike | null | undefined): boolean =>
  resolveBatchStatus(batch) === "COMPLETED";

/**
 * Whether a batch can still receive NEW content (modules, materials). Uses the resolved lifecycle status, never a
 * label or date guess: COMPLETED and CANCELLED batches are excluded. Only for creation / assignment pickers - history,
 * reports, attendance and existing views keep showing completed batches.
 */
export const isBatchSelectable = (batch: BatchStatusLike | null | undefined): boolean => {
  const status = resolveBatchStatus(batch);
  return status !== "COMPLETED" && status !== "CANCELLED";
};

/**
 * Whether a batch can receive NEW quizzes, assignments, projects or sessions: effective status ACTIVE or PLANNED only
 * (COMPLETED, ENDED and CANCELLED are refused, mirroring the server's BATCH_NOT_ELIGIBLE rule). Creation pickers only;
 * existing content on an ended batch stays visible everywhere else.
 */
export const isBatchEligibleForNewContent = (batch: BatchStatusLike | null | undefined): boolean => {
  const status = resolveBatchStatus(batch);
  return status === "ACTIVE" || status === "PLANNED";
};

/** "Completed" / "Ended" / "Cancelled" for a batch that can no longer take new content, "" while it is active or upcoming. */
export const closedBatchTag = (status: unknown): string => {
  const normalized = normalizeEffectiveStatus(status);
  return normalized === "COMPLETED" ? "Completed" : normalized === "ENDED" ? "Ended" : normalized === "CANCELLED" ? "Cancelled" : "";
};

export const NO_ELIGIBLE_BATCHES_TEXT = "No active or upcoming batches for this course.";

/** True when a batch has started or finished running (excludes PLANNED and CANCELLED). */
export const isBatchLiveOrPast = (batch: BatchStatusLike | null | undefined): boolean => {
  const status = resolveBatchStatus(batch);
  return status === "ACTIVE" || status === "ENDED" || status === "COMPLETED";
};
