"use client";

import { useMemo, type ReactNode } from "react";
import { Download, Info } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { DropdownSelect } from "@/components/ui/Select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { Row } from "@/features/workspace/resources";
import { resolveBatchStatus } from "@/lib/batchStatus";
import { cn } from "@/lib/utils";

export interface AcademicBatch {
  id: string;
  name: string;
  code: string;
  status: string;
  startDate: string;
  endDate: string;
  institutionId: string;
  institutionName: string;
  courseId: string;
  courseName: string;
}

export const toAcademicBatch = (row: Row): AcademicBatch => ({
  id: String(row.id ?? ""),
  name: String(row.name ?? "Batch"),
  code: String(row.code ?? ""),
  status: resolveBatchStatus(row),
  startDate: String(row.startDate ?? ""),
  endDate: String(row.endDate ?? ""),
  institutionId: String(row.institutionId ?? ""),
  institutionName: String(row.institutionName ?? "Institution"),
  courseId: String(row.courseId ?? ""),
  courseName: String(row.courseName ?? "Course"),
});

const STATUS_RANK: Record<string, number> = {
  ACTIVE: 0,
  ENDED: 1,
  COMPLETED: 2,
  PLANNED: 3,
};

export function useAcademicBatchScope({
  batches,
  filterBatch,
  institutionId,
  courseId,
  batchId,
}: {
  batches: Row[];
  filterBatch: (batch: AcademicBatch) => boolean;
  institutionId: string;
  courseId: string;
  batchId: string;
}) {
  const allBatches = useMemo(
    () => batches.map(toAcademicBatch).filter((b) => Boolean(b.id)),
    [batches]
  );

  const eligible = useMemo(
    () => allBatches.filter(filterBatch),
    [allBatches, filterBatch]
  );

  const institutions = useMemo(
    () =>
      Array.from(new Map(eligible.map((b) => [b.institutionId, b.institutionName])))
        .map(([id, name]) => ({ id, name }))
        .filter((i) => Boolean(i.id))
        .sort((x, y) => x.name.localeCompare(y.name)),
    [eligible]
  );

  const institutionEff = institutions.some((i) => i.id === institutionId)
    ? institutionId
    : institutions[0]?.id ?? "";

  const courses = useMemo(
    () =>
      Array.from(
        new Map(
          eligible
            .filter((b) => b.institutionId === institutionEff)
            .map((b) => [b.courseId, b.courseName])
        )
      )
        .map(([id, name]) => ({ id, name }))
        .filter((c) => Boolean(c.id))
        .sort((x, y) => x.name.localeCompare(y.name)),
    [eligible, institutionEff]
  );

  const courseEff = courses.some((c) => c.id === courseId)
    ? courseId
    : courses[0]?.id ?? "";

  const scopedBatches = useMemo(
    () =>
      eligible
        .filter((b) => b.institutionId === institutionEff && b.courseId === courseEff)
        .sort((x, y) => {
          const rx = STATUS_RANK[x.status] ?? 9;
          const ry = STATUS_RANK[y.status] ?? 9;
          return rx - ry || x.name.localeCompare(y.name);
        }),
    [eligible, institutionEff, courseEff]
  );

  const batch = scopedBatches.find((b) => b.id === batchId) ?? scopedBatches[0];
  const batchEff = batch?.id ?? "";

  return {
    allBatches,
    eligible,
    institutions,
    institutionEff,
    courses,
    courseEff,
    scopedBatches,
    batch,
    batchEff,
  };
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
  idPrefix,
  batchesLoaded,
  emptyInstitutionPlaceholder = "No batches assigned",
  emptyBatchPlaceholder = "No eligible batches",
  institutionValue,
  institutions,
  onInstitutionChange,
  courseValue,
  courses,
  onCourseChange,
  batchValue,
  batches,
  onBatchChange,
  batchLabel = "Batch",
  institutionWidthClass = "w-full sm:w-[calc(50%-6px)] lg:min-w-[220px] lg:max-w-[280px] lg:flex-[1.3]",
  courseWidthClass = "w-full sm:w-[calc(50%-6px)] lg:min-w-[155px] lg:flex-1",
  batchWidthClass = "w-full sm:w-[calc(50%-6px)] lg:min-w-[170px] lg:flex-1",
}: {
  idPrefix: string;
  batchesLoaded: boolean;
  emptyInstitutionPlaceholder?: string;
  emptyBatchPlaceholder?: string;
  institutionValue: string;
  institutions: Array<{ id: string; name: string }>;
  onInstitutionChange: (id: string) => void;
  courseValue: string;
  courses: Array<{ id: string; name: string }>;
  onCourseChange: (id: string) => void;
  batchValue: string;
  batches: AcademicBatch[];
  onBatchChange: (id: string) => void;
  batchLabel?: string;
  institutionWidthClass?: string;
  courseWidthClass?: string;
  batchWidthClass?: string;
}) {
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
          placeholder={courses.length === 0 ? "Select institution" : "Select course"}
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
