import { APP_TIME_ZONE, dateOnly } from "./dateOnly";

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

export const nowMinutesInBatchZone = (now: Date = new Date()): number => {
  const parts = clockFormatter.formatToParts(now);
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return hour * 60 + minute;
};

export const todayInBatchZone = (now: Date = new Date()): string => todayFormatter.format(now);

export const normalizeEffectiveStatus = (value: unknown): EffectiveBatchStatus | "" => {
  const upper = String(value ?? "").trim().toUpperCase();
  return EFFECTIVE_SET.has(upper) ? (upper as EffectiveBatchStatus) : "";
};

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

export const isBatchCompleted = (batch: BatchStatusLike | null | undefined): boolean =>
  resolveBatchStatus(batch) === "COMPLETED";

export const isBatchSelectable = (batch: BatchStatusLike | null | undefined): boolean => {
  const status = resolveBatchStatus(batch);
  return status !== "COMPLETED" && status !== "CANCELLED";
};

export const isBatchEligibleForNewContent = (batch: BatchStatusLike | null | undefined): boolean => {
  const status = resolveBatchStatus(batch);
  return status === "ACTIVE" || status === "PLANNED";
};

export const closedBatchTag = (status: unknown): string => {
  const normalized = normalizeEffectiveStatus(status);
  return normalized === "COMPLETED" ? "Completed" : normalized === "ENDED" ? "Ended" : normalized === "CANCELLED" ? "Cancelled" : "";
};

export const NO_ELIGIBLE_BATCHES_TEXT = "No active or upcoming batches for this course.";

export const isBatchLiveOrPast = (batch: BatchStatusLike | null | undefined): boolean => {
  const status = resolveBatchStatus(batch);
  return status === "ACTIVE" || status === "ENDED" || status === "COMPLETED";
};
