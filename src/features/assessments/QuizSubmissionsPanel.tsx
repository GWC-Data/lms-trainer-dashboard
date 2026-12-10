"use client";

import { useRouter } from "next/navigation";
import { ArrowRight, BarChart3, ClipboardCheck, RefreshCw, SearchX, Users } from "lucide-react";
import { DataTable, type Column } from "@/components/data/DataTable";
import { StatusBadge } from "@/components/data/StatusBadge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { DropdownSelect } from "@/components/ui/Select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ScopeFilters } from "@/features/projects/ScopeFilters";
import { ALL, useScopeOptions } from "@/features/projects/useBatchScope";
import { formatSubmittedAt } from "@/features/projects/format";
import { DateTimeCell } from "@/features/projects/DateTimeCell";
import { ReportKpiStrip } from "@/features/reports/ReportKpiStrip";
import { usePageQuery } from "@/hooks/usePageQuery";
import {
  QUIZZES_PAGE,
  type QuizSubmissionOptions,
  type QuizSubmissionRow,
  type QuizSubmissionSummary,
} from "@/services/pages/quizzes";

const STATUS_OPTIONS = [
  { value: ALL, label: "All statuses" },
  { value: "SUBMITTED", label: "Submitted" },
  { value: "EVALUATED", label: "Evaluated" },
];

const FILTER_KEYS = ["institutionId", "courseId", "batchId", "quizId", "status"] as const;
const EMBEDDED_FILTER_KEYS = ["status"] as const;
const SUBMISSIONS_WITH_SUMMARY = { view: "submissions", include: "summary" };

const traineeName = (r: QuizSubmissionRow) => [r.firstName, r.lastName].filter(Boolean).join(" ") || "—";
const attemptHref = (r: QuizSubmissionRow, fromQuiz = false) => `/trainer/quizzes/submissions/${encodeURIComponent(r.id)}${fromQuiz ? "?from=quiz" : ""}`;
const num = (value: unknown) => (value == null || value === "" || !Number.isFinite(Number(value)) ? null : Number(value));

export function QuizSubmissionsPanel({ quizId: fixedQuizId }: { quizId?: string } = {}) {
  const embedded = Boolean(fixedQuizId);
  const router = useRouter();
  const query = usePageQuery<QuizSubmissionRow, QuizSubmissionSummary, QuizSubmissionOptions>(QUIZZES_PAGE, {
    params: embedded ? { view: "submissions", quizId: fixedQuizId } : SUBMISSIONS_WITH_SUMMARY,
    filterKeys: embedded ? EMBEDDED_FILTER_KEYS : FILTER_KEYS,
    syncUrl: !embedded,
    sections: !embedded,
  });
  const { filters, setFilterValues, reload } = query;
  const options = query.options;
  const batches = options?.batches ?? [];
  const scope = useScopeOptions(
    batches,
    filters,
    (values) => {
      setFilterValues({ ...values, quizId: "" });
      if ("institutionId" in values) reload();
    },
    { loading: !embedded && options === null && !query.error, error: "", retry: () => reload() }
  );
  const { institutions, effectiveInstitution, effectiveCourse, effectiveBatch } = scope;

  const quizOptions = (options?.quizzes ?? []).filter(
    (q) =>
      (!effectiveInstitution || q.institutionId === effectiveInstitution || (!q.batchId && batches.some((b) => b.institutionId === effectiveInstitution && b.courseId === q.courseId))) &&
      (!effectiveCourse || q.courseId === effectiveCourse) &&
      (!effectiveBatch || q.batchId === effectiveBatch || (!q.batchId && batches.some((b) => b.id === effectiveBatch && b.courseId === q.courseId)))
  );
  const quizPick = filters.quizId ?? ALL;
  const effectiveQuiz = quizOptions.some((q) => q.id === quizPick) ? quizPick : ALL;
  const status = filters.status ?? ALL;
  const summary = query.summary;
  const loading = query.loading;

  const hasFilters = Boolean(effectiveCourse || effectiveBatch || (!embedded && effectiveQuiz) || status || query.search || (institutions.length > 1 && effectiveInstitution));
  const clearFilters = () => {
    setFilterValues({ institutionId: ALL, courseId: ALL, batchId: ALL, quizId: ALL, status: ALL });
    query.clearSearch();
  };
  const scopeReady = embedded || options !== null;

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
            onClick={() => reload()}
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
          value={query.searchInput}
          onChange={(e) => query.setSearchInput(e.target.value)}
        />
      </div>
      <div className="flex min-w-0 items-center gap-2 sm:ml-auto sm:gap-3">
        <div className="min-w-0 flex-1 sm:w-[170px] sm:flex-none">
          <DropdownSelect
            aria-label="Status filter"
            className="h-11 rounded-[6px] text-[13px]"
            value={status}
            onValueChange={(value) => query.setFilter("status", value)}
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
          value={query.searchInput}
          onChange={(e) => query.setSearchInput(e.target.value)}
        />
      </div>

      <ScopeFilters scope={scope} />

      <div className="col-span-2 min-w-0 sm:col-span-2 lg:w-[190px] lg:shrink-0 xl:shrink xl:min-w-[150px]">
        <DropdownSelect
          aria-label="Quiz filter"
          className="h-11 rounded-[6px] text-[13px]"
          value={effectiveQuiz}
          onValueChange={(value) => query.setFilter("quizId", value)}
          placeholder="All quizzes"
          options={[{ value: ALL, label: "All quizzes" }, ...quizOptions.map((q) => ({ value: q.id, label: q.title }))]}
        />
      </div>

      <div className="col-span-3 flex min-w-0 items-center gap-2 sm:col-span-4 lg:col-auto lg:shrink-0 lg:gap-3">
        <div className="min-w-0 flex-1 lg:w-[160px] lg:flex-none">
          <DropdownSelect
            aria-label="Status filter"
            className="h-11 rounded-[6px] text-[13px]"
            value={status}
            onValueChange={(value) => query.setFilter("status", value)}
            placeholder="All statuses"
            options={STATUS_OPTIONS}
          />
        </div>
        {refreshButton}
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
        rows={query.rows}
        rowKey={(r) => r.id}
        rowHeight={56}
        toolbar={toolbar}
        onRowClick={(r, event) => {
          if (event && (event.ctrlKey || event.metaKey)) window.open(attemptHref(r, embedded), "_blank", "noopener");
          else router.push(attemptHref(r, embedded));
        }}
        loading={loading && query.rows.length === 0}
        error={query.error}
        onRetry={() => reload()}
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
        page={query.page}
        totalPages={Math.max(1, query.meta.totalPages)}
        totalRecords={query.meta.totalRecords}
        onPage={query.setPage}
        pageSize={query.limit}
        onPageSize={query.setLimit}
      />
    </div>
  );
}
