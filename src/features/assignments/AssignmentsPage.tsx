"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, MapPin, CheckCircle2, ClipboardCheck, ClipboardList, FileText, Pencil, Plus, RefreshCw, SearchX, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/layouts/PageHeader";
import { ResponsiveFilters } from "@/components/data/ResponsiveFilters";
import { DataTable, type Column } from "@/components/data/DataTable";
import { StatusBadge } from "@/components/data/StatusBadge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input } from "@/components/ui/Input";
import { DropdownSelect } from "@/components/ui/Select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ReportKpiStrip } from "@/features/reports/ReportKpiStrip";
import { useScopeOptions } from "@/features/projects/useBatchScope";
import { mutate } from "@/features/workspace/api";
import { usePageQuery } from "@/hooks/usePageQuery";
import { apiErrorMessage } from "@/lib/apiErrors";
import { formatDateOnly } from "@/lib/dateOnly";
import { useAppSelector } from "@/store/hooks";
import {
  ASSIGNMENTS_PAGE,
  type AssignmentFilterOptions,
  type AssignmentRow,
  type AssignmentSummary,
} from "@/services/pages/assignments";

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "DRAFT", label: "Draft" },
  { value: "PUBLISHED", label: "Published" },
  { value: "CLOSED", label: "Closed" },
];

const centered = "[&_.ag-header-cell-label]:justify-center";
const FILTER_KEYS = ["institutionId", "courseId", "batchId", "status"] as const;
const NO_BATCHES: AssignmentFilterOptions["batches"] = [];
const SUMMARY_EVERY_REQUEST = { include: "summary" };

export function AssignmentsListPanel({
  embedded = false,
  onBatchChange,
}: {
  embedded?: boolean;
  onBatchChange?: (batchId: string) => void;
} = {}) {
  const router = useRouter();
  const permissions = useAppSelector((state) => state.auth.user?.permissions ?? []);
  const canRead = permissions.includes("assessment:read");
  const canCreate = permissions.includes("assessment:create");
  const canUpdate = permissions.includes("assessment:update");
  const canDelete = permissions.includes("assessment:delete");

  const [deleteTarget, setDeleteTarget] = useState<AssignmentRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const query = usePageQuery<AssignmentRow, AssignmentSummary, AssignmentFilterOptions>(ASSIGNMENTS_PAGE, {
    params: SUMMARY_EVERY_REQUEST,
    filterKeys: FILTER_KEYS,
    enabled: canRead,
  });
  const { setFilterValues, reload } = query;
  const optionsLoaded = query.options !== null;
  const scope = useScopeOptions(
    query.options?.batches ?? NO_BATCHES,
    query.filters,
    setFilterValues,
    { loading: !optionsLoaded && !query.error, error: "", retry: () => reload() }
  );
  const { institutions, courses, scopedBatches } = scope;
  const institutionId = scope.effectiveInstitution;
  const courseId = scope.effectiveCourse;
  const batchId = scope.effectiveBatch;
  const status = query.filters.status ?? "";
  const showInstitution = !institutionId && institutions.length > 1;
  const summary = query.summary;
  const loading = query.loading;
  const rows = query.rows;
  const scopeReady = optionsLoaded;

  useEffect(() => onBatchChange?.(batchId), [batchId, onBatchChange]);

  const hasFilters = Boolean(courseId || batchId || status || query.search);

  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await mutate("delete", `/assignments/${encodeURIComponent(deleteTarget.id)}`);
      toast.success("Assignment deleted.");
      setDeleteTarget(null);
    } catch (cause) {
      toast.error(apiErrorMessage(cause, "Could not delete assignment."));
    } finally {
      setDeleting(false);
    }
  };

  const columns: Column<AssignmentRow>[] = [
    {
      key: "title",
      header: "Assignment",
      minWidth: 220,
      flex: 2,
      tooltipValue: (r) => r.title,
      cell: (r) => (
        <Link href={`/trainer/assignments/${encodeURIComponent(r.id)}`} className="group flex min-w-0 items-center gap-2.5">
          <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[7px] bg-[#FDF3F0] text-[#DE896A]">
            <ClipboardCheck className="h-4 w-4 stroke-[1.75]" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[13.5px] font-medium text-[#142B49] group-hover:text-[#8C4438]">{r.title}</span>
            {r.attachmentName && (
              <span className="mt-0.5 flex items-center gap-1 truncate text-[12px] text-[#64748B]">
                <FileText className="h-3 w-3 shrink-0" aria-hidden="true" />
                {r.attachmentName}
              </span>
            )}
          </span>
        </Link>
      ),
    },
    {
      key: "courseName",
      header: "Course and batch",
      minWidth: 200,
      flex: 1.6,
      tooltipValue: (r) => [r.courseName, r.batchName, showInstitution ? r.institutionName : ""].filter(Boolean).join(" · "),
      cell: (r) => (
        <div className="min-w-0 leading-tight">
          <p className="truncate text-[13px] text-[#142B49]">{r.courseName}</p>
          <p className="mt-[3px] truncate text-[12px] text-[#64748B]">
            {r.batchName}
            {showInstitution && r.institutionName ? ` · ${r.institutionName}` : ""}
          </p>
        </div>
      ),
    },
    {
      key: "scheduledEnd",
      header: "Due date",
      minWidth: 110,
      maxWidth: 130,
      flex: 0.7,
      cell: (r) => <span className="whitespace-nowrap text-[13px] tabular-nums text-[#64748B]">{r.scheduledEnd ? formatDateOnly(r.scheduledEnd) : "—"}</span>,
    },
    {
      key: "marks",
      header: "Max marks",
      align: "center",
      headerClass: centered,
      minWidth: 92,
      maxWidth: 110,
      flex: 0.5,
      cell: (r) => <span className="text-[13px] tabular-nums text-[#142B49]">{r.maxMarks}</span>,
    },
    {
      key: "evaluated",
      header: "Evaluated",
      align: "center",
      headerClass: centered,
      minWidth: 110,
      maxWidth: 130,
      flex: 0.6,
      tooltipValue: () => "Evaluated trainees / total eligible trainees",
      cell: (r) => (
        <span className="text-[13px] tabular-nums text-[#142B49]">
          {r.status === "DRAFT" ? "—" : `${r.evaluatedCount ?? 0} / ${r.eligibleCount ?? 0}`}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      align: "center",
      headerClass: centered,
      minWidth: 100,
      maxWidth: 120,
      flex: 0.55,
      cell: (r) => (
        <StatusBadge status={r.status} className="inline-flex h-[22px] w-fit items-center self-center rounded-[6px] px-2 text-[11.5px] font-medium leading-4" />
      ),
    },
  ];

  if (!canRead) {
    return (
      <div role="alert" className="rounded-[8px] border border-[#E5E7EB] bg-white p-6 text-sm text-[#102747]">
        Your account does not have access to assignments.
      </div>
    );
  }

  const toolbar = (
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center xl:flex-nowrap">
      <div className="w-full min-w-0 sm:w-auto sm:min-w-[220px] sm:flex-1">
        <label htmlFor="asg-search" className="sr-only">
          Search assignments
        </label>
        <Input id="asg-search" type="search" placeholder="Search assignments" className="h-11 text-[13px]" value={query.searchInput} onChange={(e) => query.setSearchInput(e.target.value)} />
      </div>
      <ResponsiveFilters
        activeCount={[courseId, batchId, status].filter(Boolean).length}
        trailing={
          <Tooltip>
            <TooltipTrigger asChild>
              <Button type="button" variant="outline" size="icon" className="h-11 w-11 shrink-0" onClick={() => reload()} disabled={loading} aria-label="Refresh assignments">
                <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin text-[#DE896A] motion-reduce:animate-none" : ""}`} aria-hidden="true" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Refresh assignments</TooltipContent>
          </Tooltip>
        }
      >
        {institutions.length === 1 ? (
          <div
            aria-label="Institution"
            title={institutions[0].name}
            className="flex h-11 w-full items-center gap-2 rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-[13px] text-[#142B49] sm:w-[220px] sm:shrink-0 xl:shrink xl:min-w-[150px]"
          >
            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#64748B]" aria-hidden="true" />
            <span className="truncate font-medium">{institutions[0].name}</span>
          </div>
        ) : institutions.length > 1 ? (
          <div className="w-full sm:w-[220px] sm:shrink-0 xl:shrink xl:min-w-[150px]" title={institutions.find((i) => i.id === institutionId)?.name}>
            <DropdownSelect
              aria-label="Institution filter"
              className="h-11 text-[13px]"
              value={institutionId}
              onValueChange={scope.setInstitutionId}
              placeholder="All institutions"
              options={[{ value: "", label: "All institutions" }, ...institutions.map((i) => ({ value: i.id, label: i.name }))]}
            />
          </div>
        ) : (
          <div
            aria-label="Institution"
            className="flex h-11 w-full items-center rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-[13px] text-[#64748B] sm:w-[220px] sm:shrink-0 xl:shrink xl:min-w-[150px]"
          >
            {!optionsLoaded && !query.error ? "Loading institutions…" : query.error ? "Unable to load" : "No institutions assigned"}
          </div>
        )}
        <div className="w-full sm:w-[170px] sm:shrink-0 xl:shrink xl:min-w-[130px]">
          <DropdownSelect
            aria-label="Course filter"
            className="h-11 text-[13px]"
            value={courseId}
            onValueChange={scope.setCourseId}
            placeholder="All courses"
            options={[{ value: "", label: "All courses" }, ...courses.map((c) => ({ value: c.id, label: c.name }))]}
          />
        </div>
        <div className="w-full sm:w-[170px] sm:shrink-0 xl:shrink xl:min-w-[130px]">
          <DropdownSelect
            aria-label="Batch filter"
            className="h-11 text-[13px]"
            value={batchId}
            onValueChange={scope.setBatchId}
            placeholder="All batches"
            options={[{ value: "", label: "All batches" }, ...scopedBatches.map((b) => ({ value: b.value, label: b.label }))]}
          />
        </div>
        <div className="w-full sm:w-[160px] sm:shrink-0">
          <DropdownSelect aria-label="Assignment status filter" className="h-11 text-[13px]" value={status} onValueChange={(v) => query.setFilter("status", v)} placeholder="All statuses" options={STATUS_OPTIONS} />
        </div>
      </ResponsiveFilters>
    </div>
  );

  return (
    <div className="space-y-4 pb-4">
      {!embedded && (
        <PageHeader
          title="Assignments"
          subtitle="Create classroom assignments, record marks and download performance reports."
          action={
            canCreate ? (
              <Button
                type="button"
                className="h-9 gap-1.5 rounded-[6px] px-3.5 text-[13px]"
                onClick={() =>
                  router.push(`/trainer/assignments/create${batchId ? `?batchId=${encodeURIComponent(batchId)}` : ""}`)
                }
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Create assignment
              </Button>
            ) : undefined
          }
        />
      )}

      <section className="overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white">
        <ReportKpiStrip
          compact
          loading={loading && !summary}
          items={[
            { label: "Total assignments", value: summary?.total ?? 0, icon: ClipboardList, iconClass: "text-[#DE896A]" },
            { label: "Published assignments", value: summary?.published ?? 0, icon: CheckCircle2, iconClass: "text-[#10B981]" },
            { label: "Pending evaluations", value: summary?.pendingEvaluations ?? 0, icon: ClipboardCheck, iconClass: "text-[#F59E0B]" },
          ]}
        />
        <DataTable<AssignmentRow>
          onRowClick={(row, event) => {
            const target = event?.target;
            const onEvaluated = target instanceof Element && target.closest('[col-id="evaluated"]') !== null && row.status !== "DRAFT";
            const href = `/trainer/assignments/${encodeURIComponent(row.id)}${onEvaluated ? "#marks" : ""}`;
            if (event && (event.ctrlKey || event.metaKey)) window.open(href, "_blank", "noopener");
            else router.push(href);
          }}
          caption="Assignments"
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          rowHeight={54}
          toolbar={toolbar}
          loading={loading && rows.length === 0}
          error={query.error}
          onRetry={() => reload()}
          emptyTitle={hasFilters ? "No matching assignments" : scopeReady && institutions.length === 0 ? "No batches assigned" : "No assignments yet"}
          emptyHint={hasFilters ? "Try adjusting your search or clearing the filters." : scopeReady && institutions.length === 0 ? "You are not assigned to any batch yet. Ask your administrator to assign you." : "Create an assignment for one of your batches to get started."}
          emptyIcon={hasFilters ? SearchX : ClipboardList}
          actionsWidth={canUpdate || canDelete ? 178 : 100}
          actionsHeaderClass="[&_.ag-header-cell-label]:justify-end"
          actions={(r) => {
            const canDeleteRow = canDelete && r.deletable;
            return (
              <div className="flex items-center justify-end gap-1">
                {canUpdate && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-[#64748B]"
                    aria-label={`Edit ${r.title}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      router.push(`/trainer/assignments/${encodeURIComponent(r.id)}/edit`);
                    }}
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                  </Button>
                )}
                {canDeleteRow && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-red-600 hover:bg-red-50 hover:text-red-700"
                    aria-label={`Delete ${r.title}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      setDeleteTarget(r);
                    }}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                )}
                <Button asChild variant="ghost" size="sm" className="group h-[30px] rounded-[6px] px-2.5 text-[12.5px] font-medium text-[#8C4438] hover:bg-[#FDF3F0]">
                  <Link href={`/trainer/assignments/${encodeURIComponent(r.id)}`} aria-label={`Open ${r.title}`} onClick={(event) => event.stopPropagation()}>
                    <span>Open</span>
                    <ArrowRight className="ml-1 h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
                  </Link>
                </Button>
              </div>
            );
          }}
          page={query.page}
          totalPages={Math.max(1, query.meta.totalPages)}
          totalRecords={query.meta.totalRecords}
          onPage={query.setPage}
          pageSize={query.limit}
          onPageSize={query.setLimit}
        />
      </section>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(next) => {
          if (!next) setDeleteTarget(null);
        }}
        title="Delete assignment"
        description={`Delete ${deleteTarget?.title ?? "assignment"}? This cannot be undone.`}
        confirmLabel="Delete"
        variant="destructive"
        busy={deleting}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
