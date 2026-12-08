"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, BarChart3, ClipboardCheck, RefreshCw, SearchX, Users } from "lucide-react";
import { DataTable, type Column } from "@/components/data/DataTable";
import { StatusBadge } from "@/components/data/StatusBadge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { DropdownSelect } from "@/components/ui/Select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ScopeFilters } from "@/features/projects/ScopeFilters";
import { ALL, useBatchScope } from "@/features/projects/useBatchScope";
import { formatSubmittedAt } from "@/features/projects/format";
import { DateTimeCell } from "@/features/projects/DateTimeCell";
import { ReportKpiStrip } from "@/features/reports/ReportKpiStrip";
import { listAll } from "@/features/workspace/api";
import { apiErrorMessage } from "@/lib/apiErrors";
import { useUrlParams } from "@/lib/useUrlParams";
import { listQuizSubmissions, type QuizSubmissionRow, type QuizSubmissionSummary } from "@/services/api/assessmentOverviewApi";

const STATUS_OPTIONS = [
  { value: ALL, label: "All statuses" },
  { value: "SUBMITTED", label: "Submitted" },
  { value: "EVALUATED", label: "Evaluated" },
];

const traineeName = (r: QuizSubmissionRow) => [r.firstName, r.lastName].filter(Boolean).join(" ") || "—";
const attemptHref = (r: QuizSubmissionRow, fromQuiz = false) => `/trainer/quizzes/submissions/${encodeURIComponent(r.id)}${fromQuiz ? "?from=quiz" : ""}`;
const num = (value: unknown) => (value == null || value === "" || !Number.isFinite(Number(value)) ? null : Number(value));

/**
 * Quizzes -> Submissions: every submitted quiz attempt across the trainer's batches. Filters (institution, course, batch,
 * quiz, status, search) live in the URL, so opening an attempt and pressing Back returns to the same filtered list.
 * The server scopes the rows to the trainer's batches before paging; a row opens the attempt review.
 */
export function QuizSubmissionsPanel({ quizId: fixedQuizId, onSummary }: { quizId?: string; onSummary?: (summary: QuizSubmissionSummary | null) => void } = {}) {
  const embedded = Boolean(fixedQuizId);
  const router = useRouter();
  const url = useUrlParams();
  const scope = useBatchScope({ institutionId: url.get("institutionId"), courseId: url.get("courseId"), batchId: url.get("batchId") });
  const { state: batchesState, error: batchesError, institutions, effectiveInstitution, effectiveCourse, effectiveBatch } = scope;

  const [quizId, setQuizId] = useState(fixedQuizId ?? url.get("quizId"));
  const [status, setStatus] = useState(url.get("status"));
  const [searchInput, setSearchInput] = useState(url.get("q"));
  const [term, setTerm] = useState(url.get("q"));
  const [quizOptions, setQuizOptions] = useState<Array<{ id: string; title: string }>>([]);
  const [size, setSize] = useState(10);
  const [pageState, setPageState] = useState({ key: "", page: 1 });
  const [tick, setTick] = useState(0);

  const [rows, setRows] = useState<QuizSubmissionRow[]>([]);
  const [summary, setSummary] = useState<QuizSubmissionSummary | null>(null);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, totalRecords: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const summaryFor = useRef("");

  useEffect(() => {
    const trimmed = searchInput.trim();
    const resolved = trimmed.length >= 2 ? trimmed : "";
    const id = window.setTimeout(() => setTerm(resolved), 350);
    return () => window.clearTimeout(id);
  }, [searchInput]);

  // Quiz filter: the quizzes inside the selected scope (cached, shared with the Quizzes tab).
  useEffect(() => {
    if (embedded || batchesState === "loading") return;
    let cancelled = false;
    listAll("/assessments", {
      assessmentType: "QUIZ",
      ...(effectiveInstitution ? { institutionId: effectiveInstitution } : {}),
      ...(effectiveCourse ? { courseId: effectiveCourse } : {}),
      ...(effectiveBatch ? { batchId: effectiveBatch } : {}),
    })
      .then((list) => {
        if (!cancelled) setQuizOptions(list.map((q) => ({ id: String(q.id), title: String(q.title ?? "Quiz") })));
      })
      .catch(() => undefined); // the filter simply stays short; the table has its own error state
    return () => {
      cancelled = true;
    };
  }, [embedded, batchesState, effectiveInstitution, effectiveCourse, effectiveBatch, tick]);
  // A quiz id from the URL stays valid until the options for the current scope say otherwise.
  const effectiveQuiz = fixedQuizId ? fixedQuizId : quizOptions.length === 0 || quizOptions.some((q) => q.id === quizId) ? quizId : ALL;

  const scopeKey = [effectiveInstitution, effectiveCourse, effectiveBatch, effectiveQuiz, status, term].join("|");
  const filterKey = `${scopeKey}|${size}`;
  const page = pageState.key === filterKey ? pageState.page : 1;
  const setPage = (next: number) => setPageState({ key: filterKey, page: next });

  // Keep the URL in step with the filters (tab stays `submissions`).
  useEffect(() => {
    if (embedded || batchesState === "loading") return;
    url.set({
      tab: "submissions",
      institutionId: institutions.length > 1 ? effectiveInstitution : undefined,
      courseId: effectiveCourse,
      batchId: effectiveBatch,
      quizId: effectiveQuiz,
      status,
      q: term,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batchesState, effectiveInstitution, effectiveCourse, effectiveBatch, effectiveQuiz, status, term]);

  useEffect(() => {
    if (batchesState === "loading") return;
    if (batchesState === "error") {
      setRows([]);
      setLoading(false);
      setError(batchesError);
      return;
    }
    const controller = new AbortController();
    const wantSummary = summaryFor.current !== `${scopeKey}#${tick}`;
    setLoading(true);
    setError("");
    listQuizSubmissions(
      { institutionId: effectiveInstitution, courseId: effectiveCourse, batchId: effectiveBatch, assessmentId: effectiveQuiz, status, search: term, page, limit: size, includeSummary: wantSummary },
      controller.signal
    )
      .then((result) => {
        if (controller.signal.aborted) return;
        setRows(result.rows);
        setPagination(result.pagination);
        if (result.summary) {
          setSummary(result.summary);
          summaryFor.current = `${scopeKey}#${tick}`;
        }
      })
      .catch((cause) => {
        if (!controller.signal.aborted) setError(apiErrorMessage(cause, "Quiz submissions could not be loaded."));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [batchesState, batchesError, effectiveInstitution, effectiveCourse, effectiveBatch, effectiveQuiz, status, term, page, size, tick, scopeKey]);

  useEffect(() => onSummary?.(summary), [summary, onSummary]);

  const hasFilters = Boolean(effectiveCourse || effectiveBatch || (!embedded && effectiveQuiz) || status || term || (institutions.length > 1 && effectiveInstitution));
  const clearFilters = () => {
    scope.clear();
    if (!embedded) setQuizId(ALL);
    setStatus(ALL);
    setSearchInput("");
    setTerm("");
  };
  const scopeReady = batchesState === "ready";

  const columns: Column<QuizSubmissionRow>[] = [
    {
      key: "traineeName",
      header: "Trainee",
      minWidth: 170,
      flex: 1.3,
      tooltipValue: (r) => [traineeName(r), r.registrationNumber].filter(Boolean).join(" · "),
      cell: (r) => (
        <div className="min-w-0 leading-tight">
          <p className="truncate text-[13px] font-medium text-[#142B49]">{traineeName(r)}</p>
          {r.registrationNumber && <p className="mt-[3px] truncate text-[12px] tabular-nums text-[#64748B]">{r.registrationNumber}</p>}
        </div>
      ),
    },
    {
      key: "assessmentTitle",
      header: "Quiz",
      minWidth: 170,
      flex: 1.4,
      tooltipValue: (r) => r.assessmentTitle,
      cell: (r) => <span className="block truncate text-[13px] font-medium text-[#142B49]">{r.assessmentTitle}</span>,
    },
    {
      key: "courseName",
      header: "Course & batch",
      minWidth: 170,
      flex: 1.35,
      tooltipValue: (r) => [r.courseName, r.batchName].filter(Boolean).join(" · "),
      cell: (r) => (
        <div className="min-w-0 leading-tight">
          <p className="truncate text-[13px] font-medium text-[#142B49]">{r.courseName || "—"}</p>
          {r.batchName && <p className="mt-[3px] truncate text-[12px] text-[#64748B]">{r.batchName}</p>}
        </div>
      ),
    },
    {
      key: "attemptNumber",
      header: "Attempt",
      align: "center",
      headerClass: "[&_.ag-header-cell-label]:justify-center",
      minWidth: 84,
      maxWidth: 100,
      cell: (r) => <span className="text-[13px] tabular-nums text-[#142B49]">{r.attemptNumber || 1}</span>,
    },
    {
      key: "marks",
      header: "Marks",
      align: "center",
      headerClass: "[&_.ag-header-cell-label]:justify-center",
      minWidth: 96,
      maxWidth: 120,
      cell: (r) => (
        <span className="text-[13px] tabular-nums text-[#142B49]">
          {num(r.obtainedMarks) === null ? "—" : `${num(r.obtainedMarks)} / ${num(r.totalMarks) ?? "—"}`}
        </span>
      ),
    },
    {
      key: "percentage",
      header: "Score",
      align: "center",
      headerClass: "[&_.ag-header-cell-label]:justify-center",
      minWidth: 84,
      maxWidth: 100,
      cell: (r) => <span className="text-[13px] tabular-nums text-[#142B49]">{num(r.percentage) === null ? "—" : `${num(r.percentage)}%`}</span>,
    },
    {
      key: "status",
      header: "Status",
      align: "center",
      headerClass: "[&_.ag-header-cell-label]:justify-center",
      minWidth: 105,
      maxWidth: 125,
      cell: (r) => <StatusBadge status={r.status} />,
    },
    {
      key: "submittedAt",
      header: "Submitted on",
      minWidth: 124,
      flex: 0.9,
      tooltipValue: (r) => (r.submittedAt ? formatSubmittedAt(r.submittedAt) : ""),
      cell: (r) => <DateTimeCell value={r.submittedAt} />,
    },
  ];

  const refreshButton = (
    <div className="shrink-0">
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-11 w-11 shrink-0 rounded-[6px]"
            onClick={() => setTick((n) => n + 1)}
            disabled={loading}
            aria-label="Refresh submissions"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin text-[#DE896A] motion-reduce:animate-none" : ""}`} aria-hidden="true" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Refresh submissions</TooltipContent>
      </Tooltip>
    </div>
  );

  // On a quiz's own page the scope and quiz are fixed: search on the left (about 45%), status and refresh on the right.
  const embeddedToolbar = (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
      <div className="min-w-0 sm:w-[45%]">
        <label htmlFor="qs-search" className="sr-only">
          Search submissions
        </label>
        <Input
          id="qs-search"
          type="search"
          placeholder="Search trainee or reg. no."
          className="h-11 rounded-[6px] text-[13px]"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
        />
      </div>
      <div className="flex min-w-0 items-center gap-2 sm:ml-auto sm:gap-3">
        <div className="min-w-0 flex-1 sm:w-[170px] sm:flex-none">
          <DropdownSelect
            aria-label="Status filter"
            className="h-11 rounded-[6px] text-[13px]"
            value={status}
            onValueChange={setStatus}
            placeholder="All statuses"
            options={STATUS_OPTIONS}
          />
        </div>
        {refreshButton}
      </div>
    </div>
  );

  const fullToolbar = (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2 sm:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,1fr)_auto] lg:flex lg:flex-wrap lg:items-center lg:gap-3 xl:flex-nowrap">
      <div className="col-span-3 min-w-0 sm:col-span-4 lg:min-w-[220px] lg:flex-1">
        <label htmlFor="qs-search" className="sr-only">
          Search submissions
        </label>
        <Input
          id="qs-search"
          type="search"
          placeholder="Search trainee or reg. no."
          className="h-11 rounded-[6px] text-[13px]"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
        />
      </div>

      {!embedded && <ScopeFilters scope={scope} />}

      {!embedded && (
        <div className="col-span-2 min-w-0 sm:col-span-2 lg:w-[190px] lg:shrink-0 xl:shrink xl:min-w-[150px]">
          <DropdownSelect
            aria-label="Quiz filter"
            className="h-11 rounded-[6px] text-[13px]"
            value={effectiveQuiz}
            onValueChange={setQuizId}
            placeholder="All quizzes"
            options={[{ value: ALL, label: "All quizzes" }, ...quizOptions.map((q) => ({ value: q.id, label: q.title }))]}
          />
        </div>
      )}

      <div className="col-span-3 flex min-w-0 items-center gap-2 sm:col-span-4 lg:col-auto lg:shrink-0 lg:gap-3">
        <div className="min-w-0 flex-1 lg:w-[160px] lg:flex-none">
          <DropdownSelect
            aria-label="Status filter"
            className="h-11 rounded-[6px] text-[13px]"
            value={status}
            onValueChange={setStatus}
            placeholder="All statuses"
            options={STATUS_OPTIONS}
          />
        </div>
        <div className="shrink-0">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-11 w-11 shrink-0 rounded-[6px]"
                onClick={() => setTick((n) => n + 1)}
                disabled={loading}
                aria-label="Refresh submissions"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin text-[#DE896A] motion-reduce:animate-none" : ""}`} aria-hidden="true" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Refresh submissions</TooltipContent>
          </Tooltip>
        </div>
      </div>
    </div>
  );

  const toolbar = embedded ? embeddedToolbar : fullToolbar;

  return (
    <div className="min-w-0 space-y-4">
      {!embedded && (
      <ReportKpiStrip
        className="sm:gap-4"
        loading={loading && !summary}
        items={[
          { label: "Total attempts", value: summary?.total ?? 0, icon: ClipboardCheck, iconClass: "text-[#DE896A]" },
          { label: "Trainees attempted", value: summary?.trainees ?? 0, icon: Users, iconClass: "text-[#3B82F6]" },
          { label: "Avg score", value: summary?.avgPercentage == null ? "—" : `${summary.avgPercentage}%`, icon: BarChart3, iconClass: "text-[#10B981]" },
        ]}
      />
      )}

      <DataTable<QuizSubmissionRow>
        caption="Quiz submissions"
        columns={columns}
        rows={rows}
        rowKey={(r) => r.id}
        rowHeight={56}
        toolbar={toolbar}
        // A row opens the attempt review; Ctrl/Cmd+click opens it in a new tab.
        onRowClick={(r, event) => {
          if (event && (event.ctrlKey || event.metaKey)) window.open(attemptHref(r, embedded), "_blank", "noopener");
          else router.push(attemptHref(r, embedded));
        }}
        loading={(loading || batchesState === "loading") && rows.length === 0}
        error={error}
        onRetry={() => (batchesState === "error" ? scope.retry() : setTick((n) => n + 1))}
        emptyTitle={hasFilters ? "No matching submissions" : scopeReady && institutions.length === 0 ? "No batches assigned" : "No submissions yet"}
        emptyHint={
          hasFilters
            ? "Try adjusting your search or clearing the filters."
            : scopeReady && institutions.length === 0
              ? "You are not assigned to any batch yet. Ask your administrator to assign you."
              : embedded
                ? "Submissions will appear here once trainees complete the quiz."
                : "Trainee quiz attempts will appear here once they are submitted."
        }
        emptyIcon={hasFilters ? SearchX : ClipboardCheck}
        emptyAction={
          hasFilters ? (
            <Button type="button" variant="outline" size="sm" onClick={clearFilters}>
              Clear filters
            </Button>
          ) : undefined
        }
        actionsWidth={132}
        actionsMinWidth={118}
        actionsHeaderClass="[&_.ag-header-cell-label]:justify-end"
        actions={(r) => (
          <div className="flex items-center justify-end">
            <Button asChild variant="ghost" size="sm" className="group h-[30px] rounded-[6px] px-2.5 text-[12.5px] font-medium text-[#8C4438] hover:bg-[#FDF3F0]">
              <a
                href={attemptHref(r, embedded)}
                aria-label={`View attempt by ${traineeName(r)} for ${r.assessmentTitle}`}
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  if (event.ctrlKey || event.metaKey) window.open(attemptHref(r, embedded), "_blank", "noopener");
                  else router.push(attemptHref(r, embedded));
                }}
              >
                <span>View attempt</span>
                <ArrowRight className="ml-1 h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
              </a>
            </Button>
          </div>
        )}
        page={pagination.page}
        totalPages={pagination.totalPages}
        totalRecords={pagination.totalRecords}
        onPage={setPage}
        pageSize={size}
        onPageSize={setSize}
      />
    </div>
  );
}
