"use client";

import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { Download, Info, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { DropdownSelect } from "@/components/ui/Select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { downloadAuthenticatedFile } from "@/features/workspace/api";
import { usePageQuery } from "@/hooks/usePageQuery";
import { apiErrorMessage } from "@/lib/apiErrors";
import { cn } from "@/lib/utils";
import {
  REPORTS_PAGE,
  REPORT_BATCH_STATUSES,
  type ReportBatch,
  type ReportOptions,
  type ReportSummaryBase,
  type ReportView,
} from "@/services/pages/reports";

const SCOPE_KEYS = ["institutionId", "courseId", "batchId"];
const NO_BATCHES: ReportBatch[] = [];

interface ScopePicks {
  institutionId?: string;
  courseId?: string;
  batchId?: string;
}

const pickBatch = (eligible: ReportBatch[], picks: ScopePicks): ReportBatch | undefined => {
  let best: ReportBatch | undefined;
  let bestScore = Number.POSITIVE_INFINITY;
  for (const batch of eligible) {
    const score =
      (batch.id === picks.batchId ? 0 : 4) +
      (batch.institutionId === picks.institutionId && batch.courseId === picks.courseId ? 0 : 2) +
      (batch.institutionId === picks.institutionId ? 0 : 1);
    if (score < bestScore) {
      best = batch;
      bestScore = score;
    }
  }
  return best;
};

const distinct = (pairs: [string, string][]) => Array.from(new Map(pairs), ([id, name]) => ({ id, name }));

export function useReportPage<Row, Summary extends ReportSummaryBase>(
  view: ReportView,
  config: { prefix: string; filterKeys?: readonly string[]; resetKeys?: readonly string[]; defaultLimit?: number }
) {
  const query = usePageQuery<Row, Summary, ReportOptions>(REPORTS_PAGE, {
    params: { view, include: "summary" },
    filterKeys: [...SCOPE_KEYS, ...(config.filterKeys ?? [])],
    urlPrefix: config.prefix,
    defaultLimit: config.defaultLimit,
  });
  const batches = query.options?.batches ?? NO_BATCHES;
  const statuses = REPORT_BATCH_STATUSES[view];
  const eligible = useMemo(() => batches.filter((batch) => statuses.includes(batch.status)), [batches, statuses]);
  const batch = pickBatch(eligible, query.filters);
  const institutionEff = batch?.institutionId ?? "";
  const courseEff = batch?.courseId ?? "";
  const institutions = useMemo(
    () => distinct(eligible.map((item) => [item.institutionId, item.institutionName])),
    [eligible]
  );
  const courses = useMemo(
    () =>
      distinct(eligible.filter((item) => item.institutionId === institutionEff).map((item) => [item.courseId, item.courseName])),
    [eligible, institutionEff]
  );
  const scopedBatches = useMemo(
    () => eligible.filter((item) => item.institutionId === institutionEff && item.courseId === courseEff),
    [eligible, institutionEff, courseEff]
  );
  const batchEff = batch?.id ?? "";
  const reset = Object.fromEntries((config.resetKeys ?? []).map((key) => [key, ""]));
  const summary = query.summary && (query.summary.batchId ?? "") === batchEff ? query.summary : null;

  return {
    query,
    summary,
    rows: summary ? query.rows : [],
    loading: query.loading,
    error: query.options ? query.error : "",
    batchesLoaded: query.options !== null,
    batchesError: query.options ? "" : query.error,
    allBatches: batches,
    eligible,
    institutions,
    courses,
    scopedBatches,
    batch,
    institutionEff,
    courseEff,
    batchEff,
    setInstitution: (id: string) => query.setFilterValues({ ...reset, institutionId: id, courseId: "", batchId: "" }),
    setCourse: (id: string) => query.setFilterValues({ ...reset, institutionId: institutionEff, courseId: id, batchId: "" }),
    setBatch: (id: string) => query.setFilterValues({ ...reset, batchId: id }),
    status: query.filters.status ?? "",
    setStatus: (value: string) => query.setFilter("status", value),
    hasFilters: Boolean(query.search || query.filters.status),
    clearFilters: () => {
      query.setFilter("status", "");
      query.clearSearch();
    },
    retry: () => query.reload(),
  };
}

type ReportScope = Pick<
  ReturnType<typeof useReportPage>,
  | "institutions"
  | "courses"
  | "scopedBatches"
  | "institutionEff"
  | "courseEff"
  | "batchEff"
  | "setInstitution"
  | "setCourse"
  | "setBatch"
  | "batchesLoaded"
  | "batchesError"
  | "retry"
>;

export function useReportDownload(label: string) {
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const run = useCallback(
    async (path: string, fallbackName: string) => {
      if (lock.current) return;
      lock.current = true;
      setBusy(true);
      try {
        await downloadAuthenticatedFile(path, fallbackName);
        toast.success(`${label} downloaded`);
      } catch (cause) {
        toast.error(`The ${label.toLowerCase()} could not be generated`, {
          description: apiErrorMessage(cause),
        });
      } finally {
        lock.current = false;
        setBusy(false);
      }
    },
    [label]
  );
  return { busy, run };
}

export function ReportTableToolbar({
  id,
  placeholder,
  search,
  onSearch,
  disabled,
  loading,
  onRefresh,
  caption,
  filters,
  onClear,
}: {
  id: string;
  placeholder: string;
  search: string;
  onSearch: (value: string) => void;
  disabled: boolean;
  loading: boolean;
  onRefresh: () => void;
  caption: string;
  filters?: ReactNode;
  onClear?: () => void;
}) {
  return (
    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 flex-1 sm:max-w-[320px]">
        <label htmlFor={id} className="sr-only">
          {placeholder}
        </label>
        <Input
          id={id}
          type="search"
          placeholder={placeholder}
          className="h-9 rounded-[6px] text-[14px] max-sm:min-h-11"
          disabled={disabled}
          value={search}
          onChange={(event) => onSearch(event.target.value)}
        />
      </div>
      <div className="flex items-center gap-2">
        {filters}
        {onClear && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-9 rounded-[6px] text-[14px] max-sm:min-h-11"
            onClick={onClear}
          >
            Clear filters
          </Button>
        )}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-9 w-9 shrink-0 rounded-[6px] border-[#E5E7EB] max-sm:h-11 max-sm:w-11"
              onClick={onRefresh}
              disabled={disabled || loading}
              aria-label={`Refresh ${caption}`}
            >
              <RefreshCw
                className={`h-4 w-4 ${
                  loading ? "animate-spin text-[#DE896A] motion-reduce:animate-none" : "text-[#475569]"
                }`}
                aria-hidden="true"
              />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Refresh {caption}</TooltipContent>
        </Tooltip>
      </div>
    </div>
  );
}

export function RetryBatchesNote({ report }: { report: ReportScope }) {
  return report.batchesError ? (
    <button type="button" className="font-medium text-[#8C4438] underline" onClick={report.retry}>
      Retry loading batches
    </button>
  ) : null;
}

export function ReportFilterField({
  htmlFor,
  label,
  className,
  children,
}: {
  htmlFor?: string;
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      {htmlFor ? (
        <label htmlFor={htmlFor} className="mb-1.5 block text-[13px] font-medium leading-4 text-[#142B49]">
          {label}
        </label>
      ) : (
        <span className="mb-1.5 block text-[13px] font-medium leading-4 text-[#142B49]">{label}</span>
      )}
      {children}
    </div>
  );
}

export function ReportFilterCard({
  ariaLabel,
  hint,
  tooltip,
  actionNote,
  children,
}: {
  ariaLabel: string;
  hint?: string;
  tooltip?: string;
  actionNote?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="form-enter rounded-[8px] border border-[#E5E7EB] bg-white p-3.5 sm:p-4"
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end">{children}</div>
      {(hint || actionNote) && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[12px] leading-4 text-[#64748B]">
          <div className="flex min-w-0 items-center gap-1.5">
            {hint && <span>{hint}</span>}
            {tooltip && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label="Report details"
                    className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[#94A3B8] transition-colors hover:text-[#142B49] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
                  >
                    <Info className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </TooltipTrigger>
                <TooltipContent className="max-w-[300px]">{tooltip}</TooltipContent>
              </Tooltip>
            )}
          </div>
          {actionNote}
        </div>
      )}
    </div>
  );
}

export function AcademicScopeFields({
  report,
  idPrefix,
  emptyInstitutionPlaceholder = "No batches assigned",
  emptyBatchPlaceholder = "No eligible batches",
  batchLabel = "Batch",
  institutionWidthClass = "w-full sm:w-[calc(50%-6px)] lg:min-w-[220px] lg:max-w-[280px] lg:flex-[1.3]",
  courseWidthClass = "w-full sm:w-[calc(50%-6px)] lg:min-w-[155px] lg:flex-1",
  batchWidthClass = "w-full sm:w-[calc(50%-6px)] lg:min-w-[170px] lg:flex-1",
}: {
  report: ReportScope;
  idPrefix: string;
  emptyInstitutionPlaceholder?: string;
  emptyBatchPlaceholder?: string;
  batchLabel?: string;
  institutionWidthClass?: string;
  courseWidthClass?: string;
  batchWidthClass?: string;
}) {
  const {
    batchesLoaded,
    institutions,
    institutionEff: institutionValue,
    setInstitution: onInstitutionChange,
    courses,
    courseEff: courseValue,
    setCourse: onCourseChange,
    scopedBatches: batches,
    batchEff: batchValue,
    setBatch: onBatchChange,
  } = report;
  const activeInstitutionName = institutions.find((i) => i.id === institutionValue)?.name;

  return (
    <>
      <ReportFilterField htmlFor={`${idPrefix}-institution`} label="Institution" className={institutionWidthClass}>
        <div title={activeInstitutionName}>
          <DropdownSelect
            id={`${idPrefix}-institution`}
            className="h-9 rounded-[6px] text-[14px] max-sm:min-h-11"
            disabled={institutions.length === 0}
            value={institutionValue}
            onValueChange={(val) => val && onInstitutionChange(val)}
            placeholder={batchesLoaded ? emptyInstitutionPlaceholder : "Loading..."}
            options={institutions.map((i) => ({ value: i.id, label: i.name }))}
          />
        </div>
      </ReportFilterField>

      <ReportFilterField htmlFor={`${idPrefix}-course`} label="Course" className={courseWidthClass}>
        <DropdownSelect
          id={`${idPrefix}-course`}
          className="h-9 rounded-[6px] text-[14px] max-sm:min-h-11"
          disabled={courses.length === 0}
          value={courseValue}
          onValueChange={(val) => val && onCourseChange(val)}
          placeholder={!batchesLoaded ? "Loading courses…" : "Select course"}
          options={courses.map((c) => ({ value: c.id, label: c.name }))}
        />
      </ReportFilterField>

      <ReportFilterField htmlFor={`${idPrefix}-batch`} label={batchLabel} className={batchWidthClass}>
        <DropdownSelect
          id={`${idPrefix}-batch`}
          className="h-9 rounded-[6px] text-[14px] max-sm:min-h-11"
          disabled={batches.length === 0}
          value={batchValue}
          onValueChange={(val) => val && onBatchChange(val)}
          placeholder={batches.length === 0 ? emptyBatchPlaceholder : `Select ${batchLabel.toLowerCase()}`}
          options={batches.map((b) => ({
            value: b.id,
            label: b.name,
            description:
              b.status === "COMPLETED"
                ? "Completed"
                : b.status === "ENDED"
                ? "Ended"
                : b.status === "PLANNED"
                ? "Planned"
                : undefined,
          }))}
        />
      </ReportFilterField>
    </>
  );
}

export function DownloadReportButton({
  busy,
  disabled,
  onClick,
  label = "Download report",
}: {
  busy: boolean;
  disabled: boolean;
  onClick: () => void;
  label?: string;
}) {
  return (
    <div className="shrink-0 lg:ml-auto">
      <Button
        type="button"
        onClick={onClick}
        disabled={disabled || busy}
        isLoading={busy}
        className="h-9 w-full whitespace-nowrap rounded-[6px] px-4 text-[14px] font-medium transition-colors duration-150 max-sm:min-h-11 motion-reduce:transition-none sm:w-auto"
      >
        <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />
        {busy ? "Preparing..." : label}
      </Button>
    </div>
  );
}
