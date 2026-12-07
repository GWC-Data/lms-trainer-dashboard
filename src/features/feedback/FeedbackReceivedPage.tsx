"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Building2,
  MessageSquareHeart,
  MessageSquareText,
  RefreshCw,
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
  batches: { id: string; name: string; courseId: string; institutionId?: string }[];
  institutions: [string, string][];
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
      completedBatches: { id: string; name: string; courseId: string; institutionId?: string }[];
    };

export default function FeedbackReceivedPage() {
  const [filters, setFilters] = useState<ReceivedFeedbackFilters>({});
  const [page, setPage] = useState(1);
  const [state, setState] = useState<State>({ status: "loading" });
  const [summaryState, setSummaryState] = useState<SummaryState>({ status: "loading" });
  const [tick, setTick] = useState(0);
  const [options, setOptions] = useState<FilterOptions>({ courses: [], batches: [], institutions: [] });
  // The first (page-wide) summary request reads the current institution without depending on it, so changing the
  // institution refreshes only the rating summary (below) and never blanks the page.
  const institutionRef = useRef<string | undefined>(undefined);
  institutionRef.current = filters.institutionId;
  const [fallbackTotal, setFallbackTotal] = useState<number | null>(null);

  const filtered = Object.values(filters).some(Boolean);

  useEffect(() => {
    const controller = new AbortController();
    setSummaryState({ status: "loading" });
    Promise.all([
      getTrainerFeedbackSummary(controller.signal, institutionRef.current),
      listAll("/batches").catch(() => []),
    ])
      .then(([summaryResult, batchRows]) => {
        if (controller.signal.aborted) return;
        const coursesMap = new Map<string, string>();
        const batchesMap = new Map<string, { id: string; name: string; courseId: string; institutionId?: string }>();
        const institutionsMap = new Map<string, string>();

        batchRows.forEach((row) => {
          if (!isBatchCompleted(row)) return;
          const batchId = row.id ? String(row.id) : "";
          const courseId = row.courseId ? String(row.courseId) : "";
          const courseName = row.courseName ? String(row.courseName) : "Course";
          const batchName = row.name ? String(row.name) : "Batch";
          if (courseId) coursesMap.set(courseId, courseName);
          const institutionId = row.institutionId ? String(row.institutionId) : undefined;
          if (institutionId) institutionsMap.set(institutionId, row.institutionName ? String(row.institutionName) : "Institution");
          if (batchId) batchesMap.set(batchId, { id: batchId, name: batchName, courseId, institutionId });
        });

        const completedCourses = [...coursesMap.entries()].sort((a, b) => a[1].localeCompare(b[1]));
        const completedBatches = [...batchesMap.values()].sort((a, b) => a.name.localeCompare(b.name));

        setOptions((prev) => {
          const mergedCourses = new Map([...prev.courses, ...completedCourses]);
          const mergedBatches = new Map(prev.batches.map((b) => [b.id, b]));
          completedBatches.forEach((b) => mergedBatches.set(b.id, b));
          const mergedInstitutions = new Map([...prev.institutions, ...institutionsMap]);
          return {
            courses: [...mergedCourses.entries()].sort((a, b) => a[1].localeCompare(b[1])),
            batches: [...mergedBatches.values()].sort((a, b) => a.name.localeCompare(b.name)),
            institutions: [...mergedInstitutions.entries()].sort((a, b) => a[1].localeCompare(b[1])),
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
          const batchesMap = new Map<string, { id: string; name: string; courseId: string; institutionId?: string }>();
          const institutionsMap = new Map<string, string>();
          result.items.forEach((item) => {
            if (item.courseId) coursesMap.set(item.courseId, item.courseName ?? "Course");
            if (item.institutionId) institutionsMap.set(item.institutionId, item.institutionName ?? "Institution");
            if (item.batchId) {
              batchesMap.set(item.batchId, {
                id: item.batchId,
                name: item.batchName ?? "Batch",
                courseId: item.courseId ?? "",
                institutionId: item.institutionId ?? undefined,
              });
            }
          });
          setOptions((prev) => {
            const mergedCourses = new Map([...prev.courses, ...coursesMap]);
            const mergedBatches = new Map(prev.batches.map((b) => [b.id, b]));
            batchesMap.forEach((v, k) => mergedBatches.set(k, v));
            const mergedInstitutions = new Map([...prev.institutions, ...institutionsMap]);
            return {
              courses: [...mergedCourses.entries()].sort((a, b) => a[1].localeCompare(b[1])),
              batches: [...mergedBatches.values()].sort((a, b) => a.name.localeCompare(b.name)),
              institutions: [...mergedInstitutions.entries()].sort((a, b) => a[1].localeCompare(b[1])),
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

  // Course and batch choices narrow to the chosen institution (all of them when "All institutions").
  const institutionBatches = useMemo(
    () => (filters.institutionId ? options.batches.filter((b) => b.institutionId === filters.institutionId) : options.batches),
    [options.batches, filters.institutionId]
  );
  const visibleCourses = useMemo(() => {
    if (!filters.institutionId) return options.courses;
    const ids = new Set(institutionBatches.map((b) => b.courseId));
    return options.courses.filter(([id]) => ids.has(id));
  }, [options.courses, institutionBatches, filters.institutionId]);
  const visibleBatches = useMemo(() => {
    if (!filters.courseId) return institutionBatches;
    return institutionBatches.filter((b) => b.courseId === filters.courseId);
  }, [institutionBatches, filters.courseId]);

  // Ratings follow the institution filter. Skipped on the first run: the page-wide request above already used it.
  const summaryFirstRun = useRef(true);
  useEffect(() => {
    if (summaryFirstRun.current) {
      summaryFirstRun.current = false;
      return;
    }
    const controller = new AbortController();
    getTrainerFeedbackSummary(controller.signal, filters.institutionId)
      .then((summaryResult) => {
        if (controller.signal.aborted || !summaryResult?.available) return;
        setSummaryState((prev) => (prev.status === "ready" ? { ...prev, summary: summaryResult.summary } : prev));
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [filters.institutionId]);

  const setFilter = (key: keyof ReceivedFeedbackFilters, value: string) => {
    setPage(1);
    setFilters((prev) => {
      const next: ReceivedFeedbackFilters = { ...prev, [key]: value || undefined };
      if (key === "institutionId") {
        // A course / batch of another institution no longer applies.
        const keep = (batch: FilterOptions["batches"][number]) => !value || batch.institutionId === value;
        if (prev.batchId && !options.batches.some((b) => b.id === prev.batchId && keep(b))) next.batchId = undefined;
        if (prev.courseId && !options.batches.some((b) => b.courseId === prev.courseId && keep(b))) next.courseId = undefined;
      }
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

  const activeFilterCount = [filters.institutionId, filters.courseId, filters.batchId, filters.category, filters.rating].filter(Boolean).length;
  const multiInstitution = options.institutions.length > 1;
  const selectCls = "h-11 w-full rounded-[6px] text-[14px]";
  const slot = (w: string) => `w-full sm:shrink-0 xl:shrink xl:min-w-[130px] ${w}`;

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
          {/* Filters: four selects directly under the header, no outer card */}
          {(totalUnfiltered > 0 || filtered) && (
            <div className="form-enter flex min-w-0 flex-col gap-2">
              <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center xl:flex-nowrap">
                {multiInstitution && (
                  <div className={slot("sm:w-[220px]")}>
                  <DropdownSelect
                    className={selectCls}
                    id="fb-institution"
                    aria-label="Filter by institution"
                    value={filters.institutionId ?? ""}
                    onValueChange={(val) => setFilter("institutionId", val)}
                    placeholder="All institutions"
                    options={[
                      { value: "", label: "All institutions" },
                      ...options.institutions.map(([id, name]) => ({ value: id, label: name })),
                    ]}
                  />
                  </div>
                )}
                <div className={slot("sm:w-[170px]")}>
                <DropdownSelect
                  className={selectCls}
                  id="fb-course"
                  aria-label="Filter by course"
                  value={filters.courseId ?? ""}
                  onValueChange={(val) => setFilter("courseId", val)}
                  placeholder="All courses"
                  options={[
                    { value: "", label: "All courses" },
                    ...visibleCourses.map(([id, name]) => ({ value: id, label: name })),
                  ]}
                />
                </div>
                <div className={slot("sm:w-[170px]")}>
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
                <div className={slot("sm:w-[170px]")}>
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
                <div className={slot("sm:w-[160px]")}>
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
              </div>
              {filtered && (
                <Button
                  type="button"
                  variant="ghost"
                  className="form-reveal h-8 self-start rounded-[6px] px-2.5 text-[13px] font-medium text-[#64748B] hover:text-[#142B49] max-sm:min-h-11"
                  onClick={() => {
                    setPage(1);
                    setFilters({});
                  }}
                >
                  <X className="mr-1 h-4 w-4" aria-hidden="true" />
                  Clear filters
                </Button>
              )}
            </div>
          )}

          <section aria-labelledby="feedback-list" aria-busy={state.status === "loading" || undefined} className="min-w-0">
            {hasCompletedDelivery && totalUnfiltered > 0 && !(filtered && result.totalRecords === 0) && (
              <div className="mb-3 flex items-baseline justify-between gap-3">
                <h2 id="feedback-list" className="text-[14px] font-semibold leading-5 text-[#142B49]">
                  Learner feedback
                </h2>
                <span className="text-[12px] tabular-nums text-[#64748B]">
                  {result.totalRecords} {result.totalRecords === 1 ? "response" : "responses"}
                </span>
              </div>
            )}
            {!(hasCompletedDelivery && totalUnfiltered > 0 && !(filtered && result.totalRecords === 0)) && (
              <h2 id="feedback-list" className="sr-only">
                Feedback responses
              </h2>
            )}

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
                    className="form-enter min-w-0 rounded-[8px] border border-[#E5E7EB] bg-white p-4 transition-colors duration-150 hover:border-[#CBD5E1] motion-reduce:transition-none"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                      <div className="flex min-w-0 flex-1 basis-56 items-start gap-3">
                        <span
                          aria-hidden="true"
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] bg-[#FFF2ED] text-[#DE896A]"
                        >
                          <MessageSquareText className="h-[18px] w-[18px] stroke-[1.75]" />
                        </span>
                        <div className="min-w-0">
                          <h3 className="break-words text-[15px] font-semibold leading-5 text-[#142B49] [overflow-wrap:anywhere]">
                            {categoryLabel(item.category)}
                          </h3>
                          <time dateTime={item.createdAt} className="mt-0.5 block text-[12px] leading-4 tabular-nums text-[#64748B]">
                            {when(item.createdAt)}
                          </time>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-start gap-3 max-[519px]:pl-12">
                        <Stars value={item.rating} size="sm" />
                        <div className="text-right leading-none">
                          <p className="text-[14px] font-semibold tabular-nums text-[#142B49]">{item.rating}/5</p>
                          <p className="mt-1 text-[11.5px] text-[#64748B]">{RATING_WORD[item.rating]}</p>
                        </div>
                      </div>
                    </div>

                    <p className="mt-3 whitespace-pre-line break-words text-[14px] leading-6 text-[#142B49] [overflow-wrap:anywhere]">
                      {item.comment}
                    </p>

                    <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 border-t border-[#F1F5F9] pt-3 text-[12px] text-[#64748B]">
                      <span className="inline-flex min-w-0 items-start gap-1.5">
                        <BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="min-w-0 break-words">{item.courseName ?? "Course not available"}</span>
                      </span>
                      <span className="inline-flex min-w-0 items-start gap-1.5">
                        <Users className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="min-w-0 break-words">{item.batchName ?? "Batch not available"}</span>
                      </span>
                      {item.institutionName && (
                        <span className="inline-flex min-w-0 items-start gap-1.5">
                          <Building2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span className="min-w-0 break-words">{item.institutionName}</span>
                        </span>
                      )}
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
