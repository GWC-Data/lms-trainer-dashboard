"use client";
import { ResponsiveFilters } from "@/components/data/ResponsiveFilters";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { ColDef, ICellRendererParams } from "ag-grid-community";
import { ArrowUpRight, Layers, RefreshCw, SearchX, UserCheck, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { navigateRow } from "@/lib/navigateRow";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { DropdownSelect } from "@/components/ui/Select";
import { Skeleton } from "@/components/ui/Skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { OverflowTooltip } from "@/components/data/OverflowTooltip";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { PageHeader } from "@/components/layouts/PageHeader";
import { SharedDataGrid } from "@/components/data/SharedDataGrid";
import { StatusBadge } from "@/components/data/StatusBadge";
import { usePageQuery } from "@/hooks/usePageQuery";
import { formatPercent } from "@/features/detail/columns";
import { useScopeOptions } from "@/features/projects/useBatchScope";
import {
  TRAINEES_PAGE,
  traineeName,
  type TraineeBatchRef,
  type TraineeFilterOptions,
  type TraineeRow,
  type TraineeSummary,
} from "@/services/pages/trainees";
import { useAppSelector } from "@/store/hooks";

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "ACTIVE", label: "Active" },
  { value: "PENDING_ACTIVATION", label: "Pending activation" },
  { value: "INACTIVE", label: "Inactive" },
];

const prioritizeBatches = (
  assigned: TraineeBatchRef[],
  activeBatchId: string,
  activeCourseId: string,
  institutionBatchIds: Set<string> | null
): TraineeBatchRef[] => {
  if (assigned.length <= 1) return assigned;
  const rank = (item: TraineeBatchRef): number => {
    if (activeBatchId && item.batchId === activeBatchId) return 3;
    if (activeCourseId && item.courseId === activeCourseId) return 2;
    if (institutionBatchIds && institutionBatchIds.has(item.batchId)) return 1;
    return 0;
  };
  return [...assigned].sort((a, b) => rank(b) - rank(a));
};

const progressSummary = (value: unknown): { pctText: string } | null => {
  if (value == null || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  const rounded = Number.isInteger(n) ? n : Number(n.toFixed(1));
  return { pctText: `${Math.max(0, rounded)}%` };
};

function TraineeCellRenderer({ data }: ICellRendererParams<TraineeRow>) {
  if (!data) return null;
  const fullName = traineeName(data);
  const email = data.email ? String(data.email) : "";
  const tooltip = email ? `${fullName} · ${email}` : fullName;

  return (
    <OverflowTooltip text={tooltip} className="min-w-0 w-full leading-tight">
      <p className="truncate text-[13.5px] font-medium leading-[18px] text-[#142B49]">{fullName}</p>
      {email && (
        <p className="mt-0.5 truncate text-[12px] font-normal leading-4 text-[#64748B]">{email}</p>
      )}
    </OverflowTooltip>
  );
}

function BatchCellRenderer({
  data,
  activeBatchId,
  activeCourseId,
  institutionBatchIds,
  showInstitution,
}: ICellRendererParams<TraineeRow> & {
  activeBatchId: string;
  activeCourseId: string;
  institutionBatchIds: Set<string> | null;
  showInstitution: boolean;
}) {
  if (!data) return null;
  const raw = data.assignedBatches ?? [];
  if (raw.length === 0) {
    return <span className="text-[13px] font-normal text-[#64748B]">Not enrolled</span>;
  }

  const ordered = prioritizeBatches(raw, activeBatchId, activeCourseId, institutionBatchIds);
  const primary = ordered[0];
  const remaining = ordered.slice(1);
  const subtitleOf = (item: TraineeBatchRef) =>
    [item.courseName, showInstitution ? item.institutionName : ""].filter(Boolean).join(" · ");
  const primarySubtitle = subtitleOf(primary);
  const primaryTooltip = primarySubtitle ? `${primary.batchName} · ${primarySubtitle}` : primary.batchName;

  return (
    <div className="flex w-full min-w-0 items-center justify-between gap-2">
      <OverflowTooltip text={primaryTooltip} className="min-w-0 flex-1 leading-tight">
        <p className="truncate text-[13.5px] font-medium leading-[18px] text-[#142B49]">
          {primary.batchName}
        </p>
        {primarySubtitle && (
          <p className="mt-0.5 truncate text-[12px] font-normal leading-4 text-[#64748B]">
            {primarySubtitle}
          </p>
        )}
      </OverflowTooltip>

      {remaining.length > 0 && (
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              onClick={(event) => event.stopPropagation()}
              aria-label={`Show ${remaining.length} more assigned ${
                remaining.length === 1 ? "batch" : "batches"
              }`}
              className="inline-flex h-5 w-fit shrink-0 cursor-pointer items-center self-center rounded-[5px] border border-[#E5E7EB] bg-[#F8FAFC] px-1.5 text-[11px] font-medium leading-4 text-[#475569] transition-colors duration-150 hover:border-[#DE896A]/60 hover:bg-[#FDF3F0] hover:text-[#8C4438] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] motion-reduce:transition-none"
            >
              +{remaining.length} more
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-72 rounded-[8px] border-[#E5E7EB] p-3">
            <p className="mb-2 text-[12px] font-semibold text-[#142B49]">
              Additional batches ({remaining.length})
            </p>
            <ul className="max-h-48 space-y-1.5 overflow-y-auto">
              {remaining.map((item, idx) => (
                <li
                  key={`${item.batchId}-${idx}`}
                  className="rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-2.5 py-1.5"
                >
                  <p className="break-words text-[13px] font-medium leading-[18px] text-[#142B49]">
                    {item.batchName}
                  </p>
                  {subtitleOf(item) && (
                    <p className="mt-0.5 break-words text-[12px] font-normal leading-4 text-[#64748B]">
                      {subtitleOf(item)}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}

export default function TraineesPage() {
  const router = useRouter();
  const permissions = useAppSelector((state) => state.auth.user?.permissions ?? []);
  const canRead = permissions.includes("trainee:read");

  const query = usePageQuery<TraineeRow, TraineeSummary, TraineeFilterOptions>(TRAINEES_PAGE, {
    filterKeys: ["institutionId", "courseId", "batchId", "accountStatus"],
    enabled: canRead,
  });
  const optionBatches = useMemo(() => query.options?.batches ?? [], [query.options]);
  const scope = useScopeOptions(optionBatches, query.filters, query.setFilterValues, {
    loading: !query.options && !query.error,
    error: query.options ? "" : query.error,
    retry: () => query.reload(),
  });
  const institutions = scope.institutions;
  const institutionPick = query.filters.institutionId ?? "";
  const institutionFilter = scope.effectiveInstitution;
  const courseId = scope.effectiveCourse;
  const batchId = scope.effectiveBatch;
  const status = query.filters.accountStatus ?? "";
  const courseCodes = useMemo(
    () => new Map(optionBatches.map((batch) => [batch.courseId, batch.courseCode ?? undefined])),
    [optionBatches]
  );
  const batchCodes = useMemo(
    () => new Map(optionBatches.map((batch) => [batch.id, batch.code ?? undefined])),
    [optionBatches]
  );
  const institutionBatchIds = useMemo(
    () =>
      institutionFilter
        ? new Set(optionBatches.filter((batch) => batch.institutionId === institutionFilter).map((batch) => batch.id))
        : null,
    [institutionFilter, optionBatches]
  );

  const [compactStatus, setCompactStatus] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 1279px)");
    const apply = () => setCompactStatus(query.matches);
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, []);

  const columnDefs = useMemo<ColDef<TraineeRow>[]>(
    () => [
      {
        colId: "name",
        headerName: "Trainee",
        minWidth: 220,
        flex: 1.25,
        cellRenderer: TraineeCellRenderer,
      },
      {
        colId: "registrationNumber",
        headerName: "Reg. / Roll no.",
        width: 180,
        minWidth: 170,
        maxWidth: 190,
        cellRenderer: ({ data }: ICellRendererParams<TraineeRow>) => {
          const reg = data?.registrationNumber ? String(data.registrationNumber) : "";
          const roll = data?.rollNumber ? String(data.rollNumber) : "";
          const tip = [reg && `Reg: ${reg}`, roll && `Roll: ${roll}`].filter(Boolean).join(" · ");
          if (!reg && !roll) {
            return <span className="text-[13px] font-normal text-[#64748B]">—</span>;
          }
          return (
            <OverflowTooltip text={tip} className="min-w-0 w-full leading-tight">
              <p className="truncate text-[13px] font-medium leading-[18px] text-[#142B49] tabular-nums">
                {reg || "—"}
              </p>
              {roll && (
                <p className="mt-0.5 truncate text-[12px] font-normal leading-4 text-[#64748B] tabular-nums">
                  Roll {roll}
                </p>
              )}
            </OverflowTooltip>
          );
        },
      },
      {
        colId: "batch",
        headerName: "Batches",
        minWidth: 190,
        flex: 1,
        cellRenderer: (params: ICellRendererParams<TraineeRow>) => (
          <BatchCellRenderer
            {...params}
            activeBatchId={batchId}
            activeCourseId={courseId}
            institutionBatchIds={institutionBatchIds}
            showInstitution={!institutionFilter && institutions.length > 1}
          />
        ),
      },
      {
        colId: "attendancePct",
        headerName: "Attendance",
        width: 110,
        minWidth: 110,
        maxWidth: 110,
        headerClass: "ag-center-aligned-header",
        cellStyle: {
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          lineHeight: "1.4",
        },
        cellRenderer: ({ data }: ICellRendererParams<TraineeRow>) => {
          if (data?.attendancePct == null) {
            return <span className="whitespace-nowrap text-[12.5px] text-[#64748B]">No data</span>;
          }
          const formatted = formatPercent(data.attendancePct);
          return (
            <span
              className={`whitespace-nowrap tabular-nums text-[13.5px] font-medium ${
                formatted ? "text-[#142B49]" : "text-[#64748B]"
              }`}
            >
              {formatted || "—"}
            </span>
          );
        },
      },
      {
        colId: "overallProgressPct",
        headerName: "Progress",
        headerTooltip: "Based on learning material completion",
        width: 110,
        minWidth: 110,
        maxWidth: 110,
        headerClass: "ag-center-aligned-header",
        cellStyle: {
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          lineHeight: "1.4",
        },
        cellRenderer: ({ data }: ICellRendererParams<TraineeRow>) => {
          const info = progressSummary(data?.overallProgressPct);
          if (!info) {
            return <span className="text-[13.5px] font-normal text-[#64748B]">—</span>;
          }
          return (
            <span className="whitespace-nowrap text-[13.5px] font-medium tabular-nums text-[#142B49]">
              {info.pctText}
            </span>
          );
        },
      },
      {
        colId: "status",
        headerName: "Status",
        width: compactStatus ? 120 : 170,
        minWidth: compactStatus ? 120 : 170,
        maxWidth: compactStatus ? 130 : 190,
        cellStyle: {
          display: "flex",
          alignItems: "center",
          justifyContent: "flex-start",
          lineHeight: "1.4",
        },
        cellRenderer: ({ data }: ICellRendererParams<TraineeRow>) => (
          <StatusBadge
            status={data?.status}
            label={compactStatus && String(data?.status).toUpperCase() === "PENDING_ACTIVATION" ? "Pending" : undefined}
          />
        ),
      },
    ],
    [batchId, courseId, institutionBatchIds, institutionFilter, institutions.length, compactStatus]
  );

  if (!canRead) {
    return (
      <div
        role="alert"
        className="rounded-[8px] border border-[#E5E7EB] bg-white p-6 text-sm text-[#102747]"
      >
        Your account does not have access to trainees.
      </div>
    );
  }

  const filtered = query.hasActiveFilters;
  const counts = query.summary;
  const countsLoading = !counts && !query.error;
  const countsFailed = !counts && Boolean(query.error);

  const toolbar = (
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center xl:flex-nowrap">
      <div className="w-full min-w-0 sm:w-auto sm:min-w-[220px] sm:flex-1">
        <label htmlFor="t-search" className="sr-only">
          Search trainees by name, email or registration number
        </label>
        <Input
          id="t-search"
          type="search"
          placeholder="Search name, email or registration no."
          value={query.searchInput}
          onChange={(event) => query.setSearchInput(event.target.value)}
          className="h-11 text-[13px]"
        />
      </div>

      <ResponsiveFilters
        activeCount={[institutions.length > 1 ? institutionPick : "", courseId, batchId, status].filter(Boolean).length}
        trailing={
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-11 w-11 shrink-0"
                onClick={() => query.reload()}
                disabled={query.loading}
                aria-label="Refresh trainees"
              >
                <RefreshCw
                  className={`h-4 w-4 ${query.loading ? "animate-spin motion-reduce:animate-none text-[#DE896A]" : ""}`}
                  aria-hidden="true"
                />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Refresh trainees</TooltipContent>
          </Tooltip>
        }
      >
        {institutions.length > 0 && (
          <div
            className="w-full sm:w-[220px] sm:shrink-0 xl:shrink xl:min-w-[150px]"
            title={institutions.find((i) => i.id === institutionFilter)?.name}
          >
            <DropdownSelect
              className="h-11 text-[13px]"
              aria-label="Filter by institution"
              value={institutionFilter}
              onValueChange={scope.setInstitutionId}
              placeholder="All institutions"
              options={[
                ...(institutions.length > 1 ? [{ value: "", label: "All institutions" }] : []),
                ...institutions.map((i) => ({ value: i.id, label: i.name })),
              ]}
            />
          </div>
        )}

        {scope.courses.length > 0 && (
          <div
            className="w-full sm:w-[170px] sm:shrink-0 xl:shrink xl:min-w-[130px]"
            title={scope.courses.find((c) => c.id === courseId)?.name}
          >
            <DropdownSelect
              className="h-11 text-[13px]"
              aria-label="Filter by course"
              value={courseId}
              onValueChange={(val) => {
                const stale = Boolean(
                  val && batchId && optionBatches.find((batch) => batch.id === batchId)?.courseId !== val
                );
                query.setFilterValues(stale ? { courseId: val, batchId: "" } : { courseId: val });
              }}
              placeholder="All courses"
              options={[
                { value: "", label: "All courses" },
                ...scope.courses.map((course) => ({
                  value: course.id,
                  label: course.name,
                  description: courseCodes.get(course.id),
                })),
              ]}
            />
          </div>
        )}

        {scope.scopedBatches.length > 0 && (
          <div
            className="w-full sm:w-[170px] sm:shrink-0 xl:shrink xl:min-w-[130px]"
            title={scope.scopedBatches.find((b) => b.value === batchId)?.label || undefined}
          >
            <DropdownSelect
              className="h-11 text-[13px]"
              aria-label="Filter by batch"
              value={batchId}
              onValueChange={(val) => query.setFilter("batchId", val)}
              placeholder="All batches"
              options={[
                { value: "", label: "All batches" },
                ...scope.scopedBatches.map((batch) => ({
                  value: batch.value,
                  label: batch.label,
                  description: batchCodes.get(batch.value),
                })),
              ]}
            />
          </div>
        )}

        <div className="w-full sm:w-[160px] sm:shrink-0">
          <DropdownSelect
            className="h-11 text-[13px]"
            aria-label="Filter by account status"
            value={status}
            onValueChange={(val) => query.setFilter("accountStatus", val)}
            placeholder="All statuses"
            options={STATUS_OPTIONS}
          />
        </div>
      </ResponsiveFilters>
    </div>
  );

  const showBatchesCard = countsLoading || counts?.assignedBatches != null;
  const showAttendanceCard = countsLoading || counts?.averageAttendance != null;
  const visibleCardCount = 1 + (showBatchesCard ? 1 : 0) + (showAttendanceCard ? 1 : 0);

  return (
    <div className="space-y-3.5">
      <PageHeader title="Trainees" />

      {!countsFailed && (countsLoading || counts) && (
        <div
          className={`grid grid-cols-1 gap-3.5 ${
            visibleCardCount === 3
              ? "min-[480px]:grid-cols-2 lg:grid-cols-3 [&>:last-child:nth-child(odd)]:min-[480px]:max-lg:col-span-2"
              : visibleCardCount === 2
              ? "sm:grid-cols-2"
              : "sm:grid-cols-1"
          }`}
        >
          <div className="flex min-h-[78px] items-center justify-between gap-4 rounded-[8px] border border-[#E5E7EB] bg-white p-4">
            <div className="min-w-0">
              <p className="text-[12px] font-medium leading-[16px] text-[#64748B]">
                Total unique trainees
              </p>
              {countsLoading && !counts ? (
                <Skeleton className="mt-1 h-[30px] w-14" />
              ) : (
                <p className="mt-1 text-[26px] font-semibold leading-[30px] text-[#142B49] tabular-nums">
                  {counts?.uniqueTrainees ?? 0}
                </p>
              )}
            </div>
            <Users className="h-5 w-5 shrink-0 text-[#DE896A] stroke-[1.75]" aria-hidden="true" />
          </div>

          {showBatchesCard && (
            <div className="flex min-h-[78px] items-center justify-between gap-4 rounded-[8px] border border-[#E5E7EB] bg-white p-4">
              <div className="min-w-0">
                <p className="text-[12px] font-medium leading-[16px] text-[#64748B]">
                  Assigned batches
                </p>
                {countsLoading && !counts ? (
                  <Skeleton className="mt-1 h-[30px] w-14" />
                ) : (
                  <p className="mt-1 text-[26px] font-semibold leading-[30px] text-[#142B49] tabular-nums">
                    {counts?.assignedBatches ?? 0}
                  </p>
                )}
              </div>
              <Layers className="h-5 w-5 shrink-0 text-[#6366F1] stroke-[1.75]" aria-hidden="true" />
            </div>
          )}

          {showAttendanceCard && (
            <div className="flex min-h-[78px] items-center justify-between gap-4 rounded-[8px] border border-[#E5E7EB] bg-white p-4">
              <div className="min-w-0">
                <p className="text-[12px] font-medium leading-[16px] text-[#64748B]">
                  Average attendance
                </p>
                {countsLoading && !counts ? (
                  <Skeleton className="mt-1 h-[30px] w-14" />
                ) : (
                  <p className="mt-1 text-[26px] font-semibold leading-[30px] text-[#142B49] tabular-nums">
                    {counts?.averageAttendance == null ? "—" : `${counts.averageAttendance}%`}
                  </p>
                )}
              </div>
              <UserCheck className="h-5 w-5 shrink-0 text-[#10B981] stroke-[1.75]" aria-hidden="true" />
            </div>
          )}
        </div>
      )}

      {!countsFailed && counts && (
        <p className="-mt-1.5 text-[12px] leading-4 text-[#64748B]">
          Summary figures cover all your assigned batches (enrolled trainees, counted once each); the table below follows your filters.
        </p>
      )}

      <SharedDataGrid<TraineeRow>
        caption="Trainees"
        columnDefs={columnDefs}
        rows={query.rows}
        rowKey={(row) => row.id}
        onRowClick={(row, event) => navigateRow(router, `/trainer/trainees/${encodeURIComponent(row.id)}`, event)}
        rowHeight={54}
        headerHeight={40}
        containerClassName="[&_.ag-header-cell-text]:text-[13px] [&_.ag-header-cell-text]:font-medium [&_.ag-header-cell-text]:text-[#64748B] [&_.ag-center-aligned-header_.ag-header-cell-label]:justify-center [&_.ag-center-aligned-header_.ag-header-cell-label]:text-center"
        footerClassName="min-h-[44px] px-4 py-2.5"
        toolbar={toolbar}
        loading={query.loading}
        error={query.error}
        onRetry={() => query.reload()}
        emptyTitle={filtered ? "No trainees match these filters" : "No trainees found"}
        emptyHint={
          filtered
            ? "Change or clear the filters."
            : "Trainees appear here once they are enrolled in one of your batches."
        }
        emptyIcon={filtered ? SearchX : Users}
        emptyAction={
          filtered ? (
            <Button variant="outline" size="sm" onClick={query.clearFilters}>
              Clear filters
            </Button>
          ) : undefined
        }
        page={query.page}
        totalPages={Math.max(1, query.meta.totalPages)}
        totalRecords={query.meta.totalRecords}
        onPage={query.setPage}
        pageSize={query.limit}
        onPageSize={query.setLimit}
        actionsWidth={132}
        actionsMinWidth={132}
        actionsMaxWidth={140}
        actionsPinned
        actionsHeaderClass="ag-right-aligned-header"
        actions={(row) => (
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="-mr-1.5 h-[30px] rounded-[6px] px-2 text-[12.5px] font-medium text-[#8C4438] transition-colors duration-150 hover:bg-[#FDF3F0] hover:text-[#3F1C16] focus-visible:ring-2 focus-visible:ring-[#DE896A] motion-reduce:transition-none"
          >
            <Link
              href={`/trainer/trainees/${encodeURIComponent(row.id)}`}
              aria-label={`View profile of ${traineeName(row)}`}
            >
              <span>View profile</span>
              <ArrowUpRight className="ml-1 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </Link>
          </Button>
        )}
      />
    </div>
  );
}
