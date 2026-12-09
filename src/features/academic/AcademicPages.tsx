"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { navigateRow } from "@/lib/navigateRow";
import {
  ArrowRight,
  CheckCircle2,
  Layers,
  RefreshCw,
  SearchX,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { DropdownSelect } from "@/components/ui/Select";
import { Skeleton } from "@/components/ui/Skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { PageHeader } from "@/components/layouts/PageHeader";
import { DataTable, type Column } from "@/components/data/DataTable";
import { ResponsiveFilters } from "@/components/data/ResponsiveFilters";
import { StatusBadge } from "@/components/data/StatusBadge";
import { usePageQuery } from "@/hooks/usePageQuery";
import { BATCHES_PAGE, type BatchFilterOptions, type BatchRow, type BatchSummary } from "@/services/pages/batches";
import { BATCH_STATUS_FILTER_OPTIONS, resolveBatchStatus } from "@/lib/batchStatus";
import { formatDateOnly } from "@/lib/dateOnly";
import { useAppSelector } from "@/store/hooks";

export { CoursesPage } from "./CoursesView";
export { ModulesPage } from "./ModulesView";

const SUMMARY_TILES = [
  { key: "assigned", label: "Assigned batches", icon: Layers, tone: "bg-[#FDF3F0] text-[#DE896A]" },
  { key: "active", label: "Active batches", icon: CheckCircle2, tone: "bg-emerald-50 text-emerald-600" },
  { key: "enrolments", label: "Batch enrolments", icon: Users, tone: "bg-indigo-50 text-indigo-600" },
] as const;

export function BatchesPage() {
  const router = useRouter();
  const permissions = useAppSelector((state) => state.auth.user?.permissions ?? []);
  const canRead = permissions.includes("batch:read");

  const query = usePageQuery<BatchRow, BatchSummary, BatchFilterOptions>(BATCHES_PAGE, {
    filterKeys: ["institutionId", "courseId", "effectiveStatus"],
    enabled: canRead,
  });

  const institutions = query.options?.institutions ?? [];
  const institutionPick = query.filters.institutionId ?? "";
  const institutionFilter = institutionPick || (institutions.length === 1 ? institutions[0].id : "");
  const courseOptions = (query.options?.courses ?? []).filter(
    (course) => !institutionFilter || course.institutionIds.includes(institutionFilter)
  );
  const courseFilter = query.filters.courseId ?? "";
  const statusFilter = query.filters.effectiveStatus ?? "";
  const counts = query.summary;
  const countsLoading = !counts && !query.error;
  const hasFilters = query.hasActiveFilters;

  if (!canRead) {
    return (
      <div role="alert" className="rounded-[8px] border border-[#E5E7EB] bg-white p-6 text-sm text-[#102747]">
        Your account does not have access to batches.
      </div>
    );
  }

  const columns: Column[] = [
    {
      key: "name",
      header: "Batch details",
      minWidth: 270,
      flex: 3.0,
      tooltipValue: (row) => {
        const name = String(row.name ?? "");
        const course = String(row.courseName ?? "").trim();
        const code = String(row.code ?? "").trim();
        const details = [course, code].filter(Boolean).join(" · ");
        return details ? `${name} — ${details}` : name;
      },
      cell: (row) => {
        const name = String(row.name ?? "");
        const course = String(row.courseName ?? "").trim();
        const code = String(row.code ?? "").trim();
        const secondary = [course, code].filter(Boolean);

        return (
          <div className="flex w-full min-w-0 items-center gap-2.5">
            <span
              aria-hidden="true"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[7px] bg-[#FDF3F0] text-[#DE896A] ring-1 ring-[#DE896A]/15"
            >
              <Layers className="h-4 w-4 stroke-[1.75]" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium leading-[18px] text-[#142B49]">{name}</p>
              {secondary.length > 0 && (
                <p className="mt-0.5 truncate text-[12px] font-normal leading-4 text-[#64748B] tabular-nums">
                  {secondary.map((part, idx) => (
                    <span key={idx}>
                      {idx > 0 && (
                        <span aria-hidden="true" className="px-1.5 text-[#CBD5E1]">
                          ·
                        </span>
                      )}
                      {part}
                    </span>
                  ))}
                </p>
              )}
            </div>
          </div>
        );
      },
    },
    {
      key: "schedule",
      header: "Schedule",
      minWidth: 145,
      flex: 1.3,
      tooltipValue: (row) => {
        const start = formatDateOnly(row.startDate) || "—";
        const end = formatDateOnly(row.endDate) || "—";
        return `Starts ${start} · Ends ${end}`;
      },
      cell: (row) => {
        const start = formatDateOnly(row.startDate);
        const end = formatDateOnly(row.endDate);
        const tip = `Starts ${start || "—"} · Ends ${end || "—"}`;
        if (!start && !end) {
          return <span className="text-[13px] font-normal text-[#64748B]">—</span>;
        }
        return (
          <div className="min-w-0" title={tip}>
            <p className="truncate text-[13px] font-normal leading-[18px] text-[#142B49] tabular-nums">
              {start || "—"}
            </p>
            <p className="mt-0.5 truncate text-[12px] font-normal leading-4 text-[#64748B] tabular-nums">
              {end ? `to ${end}` : "No end date"}
            </p>
          </div>
        );
      },
    },
    {
      key: "enrolledCount",
      header: "Trainees",
      align: "right",
      minWidth: 96,
      maxWidth: 120,
      flex: 0.75,
      cell: (row) => {
        const raw = row.enrolledCount;
        if (raw == null || raw === "") {
          return <span className="text-[13px] text-[#64748B]">—</span>;
        }
        return (
          <span className="inline-flex items-center justify-end gap-1.5 text-[13px] font-medium text-[#142B49] tabular-nums">
            <Users className="h-3.5 w-3.5 shrink-0 text-[#64748B]" aria-hidden="true" />
            <span>{Number(raw)}</span>
          </span>
        );
      },
    },
    {
      key: "status",
      header: "Status",
      align: "left",
      minWidth: 108,
      maxWidth: 132,
      flex: 0.85,
      cell: (row) => <StatusBadge status={resolveBatchStatus(row)} showDot />,
    },
  ];

  const toolbar = (
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center xl:flex-nowrap">
      <div className="w-full min-w-0 sm:w-auto sm:min-w-[220px] sm:flex-1">
        <label htmlFor="batches-search" className="sr-only">
          Search batches
        </label>
        <Input
          id="batches-search"
          type="search"
          placeholder="Search batches"
          value={query.searchInput}
          onChange={(event) => query.setSearchInput(event.target.value)}
          className="h-11 rounded-[6px] text-[13px]"
        />
      </div>

      <ResponsiveFilters
        activeCount={[institutionPick, courseFilter, statusFilter].filter(Boolean).length}
        trailing={
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => query.reload()}
                disabled={query.loading}
                aria-label="Refresh batches"
                className="h-11 w-11 shrink-0 rounded-[6px]"
              >
                <RefreshCw
                  className={`h-4 w-4 ${query.loading ? "animate-spin motion-reduce:animate-none text-[#DE896A]" : ""}`}
                  aria-hidden="true"
                />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Refresh batches</TooltipContent>
          </Tooltip>
        }
      >
        {institutions.length > 0 && (
          <div className="w-full sm:w-[220px] sm:shrink-0 xl:shrink xl:min-w-[150px]" title={institutions.find((i) => i.id === institutionFilter)?.name}>
            <DropdownSelect
              aria-label="Institution filter"
              value={institutionFilter}
              onValueChange={(val) => query.setFilterValues({ institutionId: val, courseId: "" })}
              placeholder="All institutions"
              className="h-11 rounded-[6px] text-[13px]"
              options={[
                ...(institutions.length > 1 ? [{ value: "", label: "All institutions" }] : []),
                ...institutions.map((i) => ({ value: i.id, label: i.name })),
              ]}
            />
          </div>
        )}

        {courseOptions.length > 0 && (
          <div className="w-full sm:w-[170px] sm:shrink-0 xl:shrink xl:min-w-[130px]" title={courseOptions.find((c) => c.id === courseFilter)?.name}>
            <DropdownSelect
              aria-label="Course filter"
              value={courseFilter}
              onValueChange={(val) => query.setFilter("courseId", val)}
              placeholder="All courses"
              className="h-11 rounded-[6px] text-[13px]"
              options={[
                { value: "", label: "All courses" },
                ...courseOptions.map((c) => ({ value: c.id, label: c.name, description: c.code ?? undefined })),
              ]}
            />
          </div>
        )}

        <div className="w-full sm:w-[160px] sm:shrink-0">
          <DropdownSelect
            aria-label="Status filter"
            value={statusFilter}
            onValueChange={(val) => query.setFilter("effectiveStatus", val)}
            placeholder="All statuses"
            className="h-11 rounded-[6px] text-[13px]"
            options={BATCH_STATUS_FILTER_OPTIONS}
          />
        </div>
      </ResponsiveFilters>
    </div>
  );

  const emptyState = (
    <div className="flex min-h-[176px] flex-col items-center justify-center px-6 py-6 text-center">
      {hasFilters ? (
        <>
          <span className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-[8px] bg-[#F4F5F7] text-[#64748B]">
            <SearchX className="h-5 w-5 stroke-[1.75]" aria-hidden="true" />
          </span>
          <p className="text-[14px] font-semibold text-[#142B49]">No matching batches</p>
          <p className="mt-1 max-w-md text-[12.5px] font-normal text-[#64748B]">
            Try adjusting your search or clearing the active filters.
          </p>
          <div className="mt-3.5">
            <Button variant="outline" size="sm" onClick={query.clearFilters}>
              Clear filters
            </Button>
          </div>
        </>
      ) : (
        <>
          <span className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-[8px] bg-[#FDF3F0] text-[#DE896A]">
            <Layers className="h-5 w-5 stroke-[1.75]" aria-hidden="true" />
          </span>
          <p className="text-[14px] font-semibold text-[#142B49]">No batches assigned</p>
          <p className="mt-1 max-w-md text-[12.5px] font-normal text-[#64748B]">
            You will see a batch once an administrator assigns you to it.
          </p>
        </>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      <PageHeader title="Batches" />

      <section
        aria-label="Batch summary metrics"
        className="grid grid-cols-1 divide-y divide-[#F1F5F9] rounded-[8px] border border-[#E5E7EB] bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0"
      >
        {SUMMARY_TILES.map(({ key, label, icon: Icon, tone }) => (
          <div key={key} className="flex min-h-[68px] items-center justify-between gap-3 px-4 py-3.5">
            <div className="min-w-0">
              <p className="text-[12px] font-medium leading-4 text-[#64748B]">{label}</p>
              {countsLoading ? (
                <Skeleton className="mt-1 h-[28px] w-14" />
              ) : (
                <p className="mt-0.5 text-[24px] font-semibold leading-[28px] text-[#142B49] tabular-nums">
                  {counts?.[key] ?? 0}
                </p>
              )}
            </div>
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] ${tone}`}>
              <Icon className="h-[18px] w-[18px] stroke-[1.75]" aria-hidden="true" />
            </span>
          </div>
        ))}
      </section>

      <DataTable
        caption="Batches"
        columns={columns}
        rows={query.rows}
        rowKey={(row) => String(row.id)}
        onRowClick={(row, event) => navigateRow(router, `/trainer/batches/${encodeURIComponent(String(row.id))}`, event)}
        rowHeight={54}
        actionsWidth={124}
        actionsMinWidth={118}
        footerClassName="py-1.5 min-h-[44px]"
        toolbar={toolbar}
        loading={query.loading}
        error={query.error}
        onRetry={() => query.reload()}
        emptyTitle={hasFilters ? "No matching batches" : "No batches assigned"}
        emptyHint={
          hasFilters
            ? "Try adjusting your search or clearing the active filters."
            : "You will see a batch once an administrator assigns you to it."
        }
        emptyIcon={Layers}
        emptyState={emptyState}
        page={query.page}
        totalPages={Math.max(1, query.meta.totalPages)}
        totalRecords={query.meta.totalRecords}
        onPage={query.setPage}
        pageSize={query.limit}
        onPageSize={query.setLimit}
        actions={(row) => (
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="h-[30px] rounded-[6px] px-2.5 text-[13px] font-medium text-[#8C4438] transition-colors duration-150 hover:bg-[#FDF3F0] hover:text-[#3F1C16] focus-visible:ring-2 focus-visible:ring-[#DE896A]"
          >
            <Link
              href={`/trainer/batches/${encodeURIComponent(String(row.id))}`}
              aria-label={`View batch ${String(row.name ?? "")}`}
            >
              <span>View batch</span>
              <ArrowRight className="ml-1.5 h-4 w-4 shrink-0" aria-hidden="true" />
            </Link>
          </Button>
        )}
      />
    </div>
  );
}
