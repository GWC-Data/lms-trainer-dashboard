"use client";

import React, { useEffect, useMemo, useState } from "react";
import { MessageSquareHeart, MessageSquareText, RefreshCw, ShieldCheck, Star, X } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Pagination } from "@/components/ui/Pagination";
import { Skeleton } from "@/components/ui/Skeleton";
import { parseApiError } from "@/lib/apiErrors";
import { cn } from "@/lib/utils";
import {
  FEEDBACK_CATEGORIES,
  categoryLabel,
  listReceivedFeedback,
  type ReceivedFeedback,
  type ReceivedFeedbackFilters,
  type ReceivedFeedbackResult,
} from "@/services/api/trainerFeedbackApi";

/**
 * Feedback received — the trainer's view of GET /trainer/feedback.
 *
 * What the backend allows (and so all this page offers): the trainer sees feedback addressed to them only, without the
 * sender; filters by course, batch, category and rating; feedback is read-only (no reply, edit or delete). Trainers
 * do not open or close feedback — it is available platform-wide once the backend's trainer_feedback table exists.
 *
 * The rating summary is computed from the rows themselves, so it is shown only when every response is loaded (no
 * filter and all of them on one page); otherwise the page states the count and no average (nothing is estimated).
 * Filter options come from the trainer's own feedback (first unfiltered page): no extra requests.
 */

const PAGE_SIZE = 50; // the backend maximum: a single page covers most trainers, so the summary can be exact
const FIELD = "h-10 w-full rounded-lg border border-border bg-card px-3 text-sm text-foreground shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40";

const dateFormat = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" });
const when = (iso: string) => {
  const at = Date.parse(iso);
  return Number.isNaN(at) ? "Date not available" : dateFormat.format(at);
};

const Stars: React.FC<{ value: number; size?: "sm" | "md"; label?: string }> = ({ value, size = "sm", label }) => (
  <span className="inline-flex items-center gap-0.5" role="img" aria-label={label ?? `${value} out of 5 stars`}>
    {[1, 2, 3, 4, 5].map((star) => (
      <Star
        key={star}
        aria-hidden
        strokeWidth={1.8}
        className={cn(size === "md" ? "h-5 w-5" : "h-4 w-4", star <= Math.round(value) ? "fill-orange-500 text-orange-500" : "fill-transparent text-border")}
      />
    ))}
  </span>
);

const RATING_WORD: Record<number, string> = { 5: "Excellent", 4: "Very good", 3: "Good", 2: "Fair", 1: "Poor" };

type State = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; result: ReceivedFeedbackResult };

export default function FeedbackReceivedPage() {
  const [filters, setFilters] = useState<ReceivedFeedbackFilters>({});
  const [page, setPage] = useState(1);
  const [state, setState] = useState<State>({ status: "loading" });
  const [tick, setTick] = useState(0);
  // Course and batch options seen in the trainer's own feedback (kept from the unfiltered answer).
  const [options, setOptions] = useState<{ courses: [string, string][]; batches: [string, string][] }>({ courses: [], batches: [] });
  const filtered = Object.values(filters).some(Boolean);

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: "loading" });
    listReceivedFeedback(page, PAGE_SIZE, filters, controller.signal)
      .then((result) => {
        setState({ status: "ready", result });
        if (result.available && !Object.values(filters).some(Boolean)) {
          const courses = new Map<string, string>();
          const batches = new Map<string, string>();
          result.items.forEach((item) => {
            if (item.courseId) courses.set(item.courseId, item.courseName ?? "Course");
            if (item.batchId) batches.set(item.batchId, item.batchName ?? "Batch");
          });
          setOptions((previous) => ({
            courses: [...new Map([...previous.courses, ...courses]).entries()].sort((a, b) => a[1].localeCompare(b[1])),
            batches: [...new Map([...previous.batches, ...batches]).entries()].sort((a, b) => a[1].localeCompare(b[1])),
          }));
        }
      })
      .catch((cause) => {
        if (controller.signal.aborted) return;
        setState({ status: "error", message: parseApiError(cause, "Feedback could not be loaded.").message });
      });
    return () => controller.abort();
  }, [filters, page, tick]);

  const setFilter = (key: keyof ReceivedFeedbackFilters, value: string) => {
    setPage(1);
    setFilters((previous) => ({ ...previous, [key]: value || undefined }));
  };

  const result = state.status === "ready" ? state.result : null;
  const items = useMemo(() => (result?.available ? result.items : []), [result]);
  const complete = Boolean(result?.available && !filtered && result.totalRecords <= result.items.length);
  const summary = useMemo(() => {
    if (!complete || items.length === 0) return null;
    const counts = [5, 4, 3, 2, 1].map((stars) => ({ stars, count: items.filter((item) => item.rating === stars).length }));
    const average = items.reduce((sum, item) => sum + item.rating, 0) / items.length;
    return { average, counts, total: items.length };
  }, [complete, items]);

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-page-title">Trainee feedback</h1>
        <p className="text-sm text-muted-foreground">What trainees in your batches say about your teaching. Feedback is anonymous: trainees&apos; names are not shown.</p>
      </header>

      {state.status === "loading" && !result ? (
        <div role="status" aria-label="Loading feedback" className="space-y-4">
          <Skeleton className="h-36 w-full rounded-xl" />
          <Skeleton className="h-28 w-full rounded-xl" />
          <Skeleton className="h-28 w-full rounded-xl" />
        </div>
      ) : state.status === "error" ? (
        <div role="alert" className="flex flex-col items-center gap-3 rounded-xl border border-border bg-card p-8 text-center">
          <p className="text-base font-semibold text-foreground">Feedback could not be loaded</p>
          <p className="max-w-md text-sm text-muted-foreground">{state.message}</p>
          <Button variant="outline" size="sm" onClick={() => setTick((value) => value + 1)}>
            <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden /> Try again
          </Button>
        </div>
      ) : result && !result.available ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-border bg-card p-10 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-50 text-orange-600 ring-1 ring-inset ring-orange-100">
            <MessageSquareHeart className="h-7 w-7" strokeWidth={1.8} aria-hidden />
          </span>
          <p className="text-base font-semibold text-foreground">Trainee feedback is not available yet</p>
          <p className="max-w-md text-sm text-muted-foreground">
            Feedback has not been switched on for the platform. When it is, what trainees send you appears here. Nothing needs to be done on your side.
          </p>
          <Button variant="outline" size="sm" onClick={() => setTick((value) => value + 1)}>
            <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden /> Check again
          </Button>
        </div>
      ) : result?.available ? (
        <>
          {/* Summary: exact only when every response is loaded; otherwise the count, never an estimate. */}
          {!filtered && (
            <section aria-labelledby="feedback-summary" className="rounded-xl border border-border bg-card p-5 shadow-sm">
              <h2 id="feedback-summary" className="sr-only">
                Summary
              </h2>
              {result.totalRecords === 0 ? (
                <div className="flex items-center gap-4">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
                    <MessageSquareText className="h-6 w-6" strokeWidth={1.8} aria-hidden />
                  </span>
                  <div>
                    <p className="text-base font-semibold text-foreground">No feedback yet</p>
                    <p className="text-sm text-muted-foreground">When trainees in your batches send you feedback, it appears here, newest first.</p>
                  </div>
                </div>
              ) : summary ? (
                <div className="grid gap-5 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center sm:gap-8">
                  <div>
                    <p className="text-4xl font-bold tabular-nums tracking-tight text-foreground">{summary.average.toFixed(1)}</p>
                    <Stars value={summary.average} size="md" label={`Average ${summary.average.toFixed(1)} out of 5`} />
                    <p className="mt-1 text-sm text-muted-foreground">
                      Based on {summary.total} {summary.total === 1 ? "response" : "responses"}
                    </p>
                  </div>
                  <ul className="space-y-1.5" aria-label="Ratings breakdown">
                    {summary.counts.map(({ stars, count }) => (
                      <li key={stars} className="grid grid-cols-[3.5rem_minmax(0,1fr)_2rem] items-center gap-3 text-sm">
                        <span className="text-muted-foreground">{stars} star{stars === 1 ? "" : "s"}</span>
                        <span className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
                          <span className="block h-full rounded-full bg-orange-500" style={{ width: `${(count / summary.total) * 100}%` }} />
                        </span>
                        <span className="text-right tabular-nums text-foreground">{count}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="text-sm text-foreground">
                  <span className="text-2xl font-bold tabular-nums">{result.totalRecords}</span> responses received
                  <span className="block text-muted-foreground">Use the filters to look at one course, batch, topic or rating.</span>
                </p>
              )}
              <p className="mt-4 flex items-start gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
                <ShieldCheck className="mt-px h-4 w-4 shrink-0 text-emerald-600" aria-hidden />
                Trainees can only send feedback to trainers of the batches they are enrolled in. Their names are never shown to you.
              </p>
            </section>
          )}

          {(result.totalRecords > 0 || filtered) && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[repeat(4,minmax(0,1fr))_auto] lg:items-end">
              <label className="text-xs font-medium text-muted-foreground">
                Course
                <select className={cn(FIELD, "mt-1")} value={filters.courseId ?? ""} onChange={(e) => setFilter("courseId", e.target.value)}>
                  <option value="">All courses</option>
                  {options.courses.map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-medium text-muted-foreground">
                Batch
                <select className={cn(FIELD, "mt-1")} value={filters.batchId ?? ""} onChange={(e) => setFilter("batchId", e.target.value)}>
                  <option value="">All batches</option>
                  {options.batches.map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-medium text-muted-foreground">
                Topic
                <select className={cn(FIELD, "mt-1")} value={filters.category ?? ""} onChange={(e) => setFilter("category", e.target.value)}>
                  <option value="">All topics</option>
                  {FEEDBACK_CATEGORIES.map((category) => (
                    <option key={category.value} value={category.value}>
                      {category.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-medium text-muted-foreground">
                Rating
                <select className={cn(FIELD, "mt-1")} value={filters.rating ?? ""} onChange={(e) => setFilter("rating", e.target.value)}>
                  <option value="">All ratings</option>
                  {[5, 4, 3, 2, 1].map((stars) => (
                    <option key={stars} value={String(stars)}>
                      {stars} star{stars === 1 ? "" : "s"} · {RATING_WORD[stars]}
                    </option>
                  ))}
                </select>
              </label>
              {filtered && (
                <Button variant="ghost" size="sm" className="h-10" onClick={() => { setPage(1); setFilters({}); }}>
                  <X className="mr-1 h-4 w-4" aria-hidden /> Clear filters
                </Button>
              )}
            </div>
          )}

          <section aria-labelledby="feedback-list" aria-busy={state.status === "loading" || undefined}>
            <h2 id="feedback-list" className="sr-only">
              Feedback
            </h2>
            {filtered && result.totalRecords === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-card/50 p-8 text-center">
                <p className="text-sm font-semibold text-foreground">No feedback matches these filters</p>
                <p className="mt-1 text-sm text-muted-foreground">Try another course, batch, topic or rating.</p>
              </div>
            ) : (
              <ul className={cn("space-y-3", state.status === "loading" && "opacity-60")}>
                {items.map((item: ReceivedFeedback) => (
                  <li key={item.id} className="rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                      <Stars value={item.rating} />
                      <span className="text-sm font-medium text-foreground">{RATING_WORD[item.rating]}</span>
                      <Badge tone="orange">{categoryLabel(item.category)}</Badge>
                      <time dateTime={item.createdAt} className="ml-auto text-xs text-muted-foreground">
                        {when(item.createdAt)}
                      </time>
                    </div>
                    <p className="mt-3 whitespace-pre-line break-words text-sm leading-6 text-foreground">{item.comment}</p>
                    <p className="mt-3 text-xs text-muted-foreground">
                      {item.courseName ?? "Course not available"} · {item.batchName ?? "Batch not available"}
                    </p>
                  </li>
                ))}
              </ul>
            )}
            {result.totalPages > 1 && (
              <Pagination
                className="mt-4"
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
