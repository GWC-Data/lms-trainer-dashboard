"use client";

import { ResponsiveFilters } from "@/components/data/ResponsiveFilters";
import React, { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  MessageSquareHeart,
  MessageSquareText,
  RefreshCw,
  ShieldCheck,
  Star,
  Users,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Pagination } from "@/components/ui/Pagination";
import { DropdownSelect } from "@/components/ui/Select";
import { Skeleton } from "@/components/ui/Skeleton";
import { listAll } from "@/features/workspace/api";
import { parseApiError } from "@/lib/apiErrors";
import { isBatchCompleted } from "@/lib/batchStatus";
import { cn } from "@/lib/utils";
import {
  FEEDBACK_CATEGORIES,
  categoryLabel,
  getTrainerFeedbackSummary,
  listReceivedFeedback,
  type ReceivedFeedback,
  type ReceivedFeedbackFilters,
  type ReceivedFeedbackResult,
  type TrainerFeedbackSummary,
} from "@/services/api/trainerFeedbackApi";

const PAGE_SIZE = 50;

const dateFormat = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
});
const when = (iso: string) => {
  const at = Date.parse(iso);
  return Number.isNaN(at) ? "Date not available" : dateFormat.format(at);
};

const Stars: React.FC<{ value: number; size?: "sm" | "md"; label?: string }> = ({
  value,
  size = "sm",
  label,
}) => (
  <span
    className="inline-flex items-center gap-0.5"
    role="img"
    aria-label={label ?? `${value} out of 5 stars`}
  >
    {[1, 2, 3, 4, 5].map((star) => (
      <Star
        key={star}
        aria-hidden="true"
        strokeWidth={1.75}
        className={cn(
          size === "md" ? "h-[18px] w-[18px]" : "h-4 w-4",
          star <= Math.round(value)
            ? "fill-[#DE896A] text-[#DE896A]"
            : "fill-transparent text-[#CBD5E1]"
        )}
      />
    ))}
  </span>
);

const RATING_WORD: Record<number, string> = {
  5: "Excellent",
  4: "Very good",
  3: "Good",
  2: "Fair",
  1: "Poor",
};

interface FilterOptions {
  courses: [string, string][];
  batches: { id: string; name: string; courseId: string }[];
}

type State =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; result: ReceivedFeedbackResult };

type SummaryState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | {
      status: "ready";
      available: boolean;
      summary: TrainerFeedbackSummary | null;
      completedCourses: [string, string][];
      completedBatches: { id: string; name: string; courseId: string }[];
    };

export default function FeedbackReceivedPage() {
  const [filters, setFilters] = useState<ReceivedFeedbackFilters>({});
  const [page, setPage] = useState(1);
  const [state, setState] = useState<State>({ status: "loading" });
  const [summaryState, setSummaryState] = useState<SummaryState>({ status: "loading" });
  const [tick, setTick] = useState(0);
  const [options, setOptions] = useState<FilterOptions>({ courses: [], batches: [] });
  const [fallbackTotal, setFallbackTotal] = useState<number | null>(null);

  const filtered = Object.values(filters).some(Boolean);

  useEffect(() => {
    const controller = new AbortController();
    setSummaryState({ status: "loading" });
    Promise.all([
      getTrainerFeedbackSummary(controller.signal),
      listAll("/batches").catch(() => []),
    ])
      .then(([summaryResult, batchRows]) => {
        if (controller.signal.aborted) return;
        const coursesMap = new Map<string, string>();
        const batchesMap = new Map<string, { id: string; name: string; courseId: string }>();

        batchRows.forEach((row) => {
          if (!isBatchCompleted(row)) return;
          const batchId = row.id ? String(row.id) : "";
          const courseId = row.courseId ? String(row.courseId) : "";
          const courseName = row.courseName ? String(row.courseName) : "Course";
          const batchName = row.name ? String(row.name) : "Batch";
          if (courseId) coursesMap.set(courseId, courseName);
          if (batchId) batchesMap.set(batchId, { id: batchId, name: batchName, courseId });
        });

        const completedCourses = [...coursesMap.entries()].sort((a, b) => a[1].localeCompare(b[1]));
        const completedBatches = [...batchesMap.values()].sort((a, b) => a.name.localeCompare(b.name));

        setOptions((prev) => {
          const mergedCourses = new Map([...prev.courses, ...completedCourses]);
          const mergedBatches = new Map(prev.batches.map((b) => [b.id, b]));
          completedBatches.forEach((b) => mergedBatches.set(b.id, b));
          return {
            courses: [...mergedCourses.entries()].sort((a, b) => a[1].localeCompare(b[1])),
            batches: [...mergedBatches.values()].sort((a, b) => a.name.localeCompare(b.name)),
          };
        });

        if (summaryResult && !summaryResult.available) {
          setSummaryState({
            status: "ready",
            available: false,
            summary: null,
            completedCourses,
            completedBatches,
          });
          return;
        }

        setSummaryState({
          status: "ready",
          available: true,
          summary: summaryResult?.available ? summaryResult.summary : null,
          completedCourses,
          completedBatches,
        });
      })
      .catch((cause) => {
        if (controller.signal.aborted) return;
        setSummaryState({
          status: "error",
          message: parseApiError(cause, "Feedback could not be loaded.").message,
        });
      });
    return () => controller.abort();
  }, [tick]);

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: "loading" });
    listReceivedFeedback(page, PAGE_SIZE, filters, controller.signal)
      .then((result) => {
        setState({ status: "ready", result });
        if (result.available && !Object.values(filters).some(Boolean)) {
          setFallbackTotal(result.totalRecords);

          const coursesMap = new Map<string, string>();
          const batchesMap = new Map<string, { id: string; name: string; courseId: string }>();
          result.items.forEach((item) => {
            if (item.courseId) coursesMap.set(item.courseId, item.courseName ?? "Course");
            if (item.batchId) {
              batchesMap.set(item.batchId, {
                id: item.batchId,
                name: item.batchName ?? "Batch",
                courseId: item.courseId ?? "",
              });
            }
          });
          setOptions((prev) => {
            const mergedCourses = new Map([...prev.courses, ...coursesMap]);
            const mergedBatches = new Map(prev.batches.map((b) => [b.id, b]));
            batchesMap.forEach((v, k) => mergedBatches.set(k, v));
            return {
              courses: [...mergedCourses.entries()].sort((a, b) => a[1].localeCompare(b[1])),
              batches: [...mergedBatches.values()].sort((a, b) => a.name.localeCompare(b.name)),
            };
          });
        }
      })
      .catch((cause) => {
        if (controller.signal.aborted) return;
        setState({
          status: "error",
          message: parseApiError(cause, "Feedback could not be loaded.").message,
        });
      });
    return () => controller.abort();
  }, [filters, page, tick]);

  const visibleBatches = useMemo(() => {
    if (!filters.courseId) return options.batches;
    return options.batches.filter((b) => b.courseId === filters.courseId);
  }, [options.batches, filters.courseId]);

  const setFilter = (key: keyof ReceivedFeedbackFilters, value: string) => {
    setPage(1);
    setFilters((prev) => {
      const next: ReceivedFeedbackFilters = { ...prev, [key]: value || undefined };
      if (
        key === "courseId" &&
        prev.batchId &&
        value &&
        !options.batches.some((b) => b.id === prev.batchId && b.courseId === value)
      ) {
        next.batchId = undefined;
      }
      return next;
    });
  };

  const result = state.status === "ready" ? state.result : null;
  const items = useMemo(
    () =>
      result?.available
        ? [...result.items].sort((x, y) => (Date.parse(y.createdAt) || 0) - (Date.parse(x.createdAt) || 0))
        : [],
    [result]
  );
  const readySummary = summaryState.status === "ready" ? summaryState.summary : null;
  const totalUnfiltered =
    readySummary?.total ??
    fallbackTotal ??
    (result?.available && !filtered ? result.totalRecords : 0);

  const hasCompletedDelivery =
    (readySummary?.hasCompletedBatch ?? false) ||
    (summaryState.status === "ready" && summaryState.completedBatches.length > 0) ||
    totalUnfiltered > 0;

  const initialLoading = summaryState.status === "loading" || (state.status === "loading" && !result);
  const pageError =
    state.status === "error"
      ? state.message
      : summaryState.status === "error"
        ? summaryState.message
        : null;
  const featureUnavailable =
    (result && !result.available) ||
    (summaryState.status === "ready" && !summaryState.available);

  const activeFilterCount = [filters.courseId, filters.batchId, filters.category, filters.rating].filter(Boolean).length;
  const selectCls = "h-9 rounded-[6px] text-[14px]";

  return (
    <div className="flex min-w-0 flex-col gap-3 sm:gap-4">
      {initialLoading ? (
        <div role="status" aria-label="Loading feedback" className="space-y-3">
          <Skeleton className="h-[60px] w-full rounded-[8px]" />
          {[0, 1, 2].map((i) => (
            <div key={i} className="space-y-3 rounded-[8px] border border-[#E5E7EB] bg-white p-4 sm:p-5">
              <div className="flex items-center gap-2.5">
                <Skeleton className="h-8 w-8 rounded-[6px]" />
                <Skeleton className="h-5 w-40 rounded-[6px]" />
              </div>
              <Skeleton className="h-4 w-28 rounded-[6px]" />
              <Skeleton className="h-4 w-full rounded-[6px]" />
              <Skeleton className="h-4 w-4/5 rounded-[6px]" />
            </div>
          ))}
        </div>
      ) : pageError ? (
        <div
          role="alert"
          className="form-reveal flex flex-col items-center gap-3 rounded-[8px] border border-[#E5E7EB] bg-white px-5 py-8 text-center"
        >
          <p className="text-[16px] font-semibold text-[#141413]">Feedback could not be loaded</p>
          <p className="max-w-md text-[13px] text-[#64748B]">{pageError}</p>
          <Button variant="outline" onClick={() => setTick((v) => v + 1)} className="max-sm:min-h-11">
            <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden="true" /> Try again
          </Button>
        </div>
      ) : featureUnavailable ? (
        <div className="form-reveal flex flex-col items-center gap-3 rounded-[8px] border border-[#E5E7EB] bg-white px-5 py-8 text-center">
          <span className="flex h-10 w-10 items-center justify-center rounded-[6px] bg-[#FFF2ED]">
            <MessageSquareHeart className="h-5 w-5 stroke-[1.75] text-[#DE896A]" aria-hidden="true" />
          </span>
          <p className="text-[16px] font-semibold text-[#141413]">Trainee feedback is not available yet</p>
          <p className="max-w-md text-[13px] text-[#64748B]">
            Feedback has not been switched on for the platform. When it is, responses from your
            trainees will appear here.
          </p>
          <Button variant="outline" onClick={() => setTick((v) => v + 1)} className="max-sm:min-h-11">
            <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden="true" /> Check again
          </Button>
        </div>
      ) : result?.available ? (
        <>
          {/* Unified filter toolbar */}
          {(totalUnfiltered > 0 || filtered) && (
            <div className="form-enter min-w-0 rounded-[8px] border border-[#E5E7EB] bg-white p-3">
              <ResponsiveFilters activeCount={activeFilterCount}>
                <div className="w-full min-w-0 sm:w-[200px]">
                  <DropdownSelect
                    className={selectCls}
                    id="fb-course"
                    aria-label="Filter by course"
                    value={filters.courseId ?? ""}
                    onValueChange={(val) => setFilter("courseId", val)}
                    placeholder="All courses"
                    options={[
                      { value: "", label: "All courses" },
                      ...options.courses.map(([id, name]) => ({ value: id, label: name })),
                    ]}
                  />
                </div>

                <div className="w-full min-w-0 sm:w-[200px]">
                  <DropdownSelect
                    className={selectCls}
                    id="fb-batch"
                    aria-label="Filter by batch"
                    value={filters.batchId ?? ""}
                    onValueChange={(val) => setFilter("batchId", val)}
                    placeholder="All batches"
                    options={[
                      { value: "", label: "All batches" },
                      ...visibleBatches.map((b) => ({ value: b.id, label: b.name })),
                    ]}
                  />
                </div>

                <div className="w-full min-w-0 sm:w-[180px]">
                  <DropdownSelect
                    className={selectCls}
                    id="fb-topic"
                    aria-label="Filter by topic"
                    value={filters.category ?? ""}
                    onValueChange={(val) => setFilter("category", val)}
                    placeholder="All topics"
                    options={[
                      { value: "", label: "All topics" },
                      ...FEEDBACK_CATEGORIES.map((category) => ({
                        value: category.value,
                        label: category.label,
                      })),
                    ]}
                  />
                </div>

                <div className="w-full min-w-0 sm:w-[180px]">
                  <DropdownSelect
                    className={selectCls}
                    id="fb-rating"
                    aria-label="Filter by rating"
                    value={filters.rating ?? ""}
                    onValueChange={(val) => setFilter("rating", val)}
                    placeholder="All ratings"
                    options={[
                      { value: "", label: "All ratings" },
                      ...[5, 4, 3, 2, 1].map((stars) => ({
                        value: String(stars),
                        label: `${stars} star${stars === 1 ? "" : "s"} · ${RATING_WORD[stars]}`,
                      })),
                    ]}
                  />
                </div>

                {filtered && (
                  <Button
                    type="button"
                    variant="ghost"
                    className="form-reveal h-9 rounded-[6px] px-3 text-[13px] font-medium text-[#64748B] hover:text-[#141413] max-sm:min-h-11 max-sm:w-full"
                    onClick={() => {
                      setPage(1);
                      setFilters({});
                    }}
                  >
                    <X className="mr-1 h-4 w-4" aria-hidden="true" />
                    Clear filters
                  </Button>
                )}
              </ResponsiveFilters>
            </div>
          )}

          {/* Anonymity notice (only when feedback is shown) */}
          {hasCompletedDelivery && totalUnfiltered > 0 && (
            <p className="flex items-start gap-2 rounded-[6px] bg-[#F0FDF4] px-3 py-2 text-[13px] leading-5 text-[#166534]">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              Feedback is anonymous. Learner names and details are never shared.
            </p>
          )}

          <section aria-labelledby="feedback-list" aria-busy={state.status === "loading" || undefined} className="min-w-0">
            <h2 id="feedback-list" className="sr-only">
              Feedback responses
            </h2>

            {filtered && result.totalRecords === 0 ? (
              <div className="form-reveal flex flex-col items-center justify-center rounded-[8px] border border-[#E5E7EB] bg-white px-5 py-7 text-center">
                <p className="text-[15px] font-semibold text-[#141413]">No feedback matches these filters</p>
                <p className="mt-1 text-[13px] text-[#64748B]">Try selecting another course, batch, topic, or rating.</p>
              </div>
            ) : !hasCompletedDelivery ? (
              <div className="form-reveal flex flex-col items-center justify-center rounded-[8px] border border-[#E5E7EB] bg-white px-5 py-8 text-center">
                <span className="flex h-10 w-10 items-center justify-center rounded-[6px] bg-[#FFF2ED]">
                  <MessageSquareHeart className="h-5 w-5 stroke-[1.75] text-[#DE896A]" aria-hidden="true" />
                </span>
                <h3 className="mt-3 text-[15px] font-semibold text-[#141413]">Feedback not available yet</h3>
                <p className="mt-1 max-w-md text-[13px] leading-5 text-[#64748B]">
                  Learner ratings and feedback will be available once the course is completed.
                </p>
              </div>
            ) : totalUnfiltered === 0 ? (
              <div className="form-reveal flex flex-col items-center justify-center rounded-[8px] border border-[#E5E7EB] bg-white px-5 py-8 text-center">
                <span className="flex h-10 w-10 items-center justify-center rounded-[6px] bg-[#FFF2ED]">
                  <MessageSquareText className="h-5 w-5 stroke-[1.75] text-[#DE896A]" aria-hidden="true" />
                </span>
                <h3 className="mt-3 text-[15px] font-semibold text-[#141413]">No feedback received yet</h3>
                <p className="mt-1 max-w-md text-[13px] leading-5 text-[#64748B]">
                  Learners from your completed courses haven&apos;t submitted any feedback yet.
                </p>
              </div>
            ) : (
              <ul
                className={cn(
                  "space-y-3 transition-opacity duration-150 motion-reduce:transition-none",
                  state.status === "loading" && "opacity-60"
                )}
              >
                {items.map((item: ReceivedFeedback, index) => (
                  <li
                    key={item.id}
                    style={{ animationDelay: `${Math.min(index, 8) * 35}ms` }}
                    className="form-enter min-w-0 rounded-[8px] border border-[#E5E7EB] bg-white p-4 transition-colors duration-150 hover:border-[#CBD5E1] motion-reduce:transition-none sm:p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          aria-hidden="true"
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] bg-[#FFF2ED] text-[#DE896A]"
                        >
                          <MessageSquareText className="h-4 w-4 stroke-[1.75]" />
                        </span>
                        <h3 className="min-w-0 break-words text-[16px] font-semibold leading-6 text-[#141413]">
                          {categoryLabel(item.category)}
                        </h3>
                      </div>
                      <time dateTime={item.createdAt} className="text-[13px] tabular-nums text-[#64748B]">
                        {when(item.createdAt)}
                      </time>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <Stars value={item.rating} size="sm" />
                      <span className="text-[13px] font-medium text-[#141413]">
                        {RATING_WORD[item.rating]}
                        <span className="font-normal tabular-nums text-[#64748B]"> · {item.rating}/5</span>
                      </span>
                    </div>

                    <p className="mt-2.5 max-w-[78ch] whitespace-pre-line break-words text-[14px] leading-6 text-[#141413] [overflow-wrap:anywhere]">
                      {item.comment}
                    </p>

                    <div className="mt-3 flex flex-col gap-1 border-t border-[#F1F5F9] pt-3 text-[13px] text-[#64748B] min-[520px]:flex-row min-[520px]:flex-wrap min-[520px]:gap-x-5">
                      <span className="inline-flex min-w-0 items-start gap-1.5">
                        <BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="min-w-0 break-words">{item.courseName ?? "Course not available"}</span>
                      </span>
                      <span className="inline-flex min-w-0 items-start gap-1.5">
                        <Users className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="min-w-0 break-words">{item.batchName ?? "Batch not available"}</span>
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {result.totalPages > 1 && (
              <Pagination
                className="mt-3"
                page={result.page}
                totalPages={result.totalPages}
                total={result.totalRecords}
                limit={PAGE_SIZE}
                hasPreviousPage={result.page > 1}
                hasNextPage={result.page < result.totalPages}
                onPageChange={setPage}
                loading={state.status === "loading"}
                itemLabel="responses"
              />
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
