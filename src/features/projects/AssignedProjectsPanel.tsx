"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, ClipboardList, Lock, LockOpen, Pencil, Plus, RefreshCw, SearchX, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { DataTable, type Column } from "@/components/data/DataTable";
import { StatusBadge } from "@/components/data/StatusBadge";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input } from "@/components/ui/Input";
import { DropdownSelect } from "@/components/ui/Select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { usePageQuery, usePageView } from "@/hooks/usePageQuery";
import { apiErrorMessage } from "@/lib/apiErrors";
import {
  ASSIGNMENTS_UNAVAILABLE_MESSAGE,
  deadlineBadge,
  deleteProjectAssignment,
  setProjectAssignmentStatus,
} from "@/services/api/projectsApi";
import {
  PROJECTS_PAGE,
  type AssignedProjectRow,
  type ProjectAssignmentDetail,
  type ProjectScopeOptions,
  type ProjectStatus,
} from "@/services/pages/projects";
import { AssignmentFormDialog } from "./AssignmentFormDialog";
import { ScopeFilters } from "./ScopeFilters";
import { ALL, useScopeOptions } from "./useBatchScope";
import { formatSubmittedAt } from "./format";

const STATUS_OPTIONS = [
  { value: ALL, label: "All statuses" },
  { value: "PUBLISHED", label: "Published" },
  { value: "CLOSED", label: "Closed" },
];
const FILTER_KEYS = ["institutionId", "courseId", "batchId", "status"] as const;
const NO_BATCHES: ProjectScopeOptions["batches"] = [];

const assignmentHref = (id: string) => `/trainer/projects/assignments/${encodeURIComponent(id)}`;
const submittedTotal = (r: { submittedCount: number; lateCount: number }) => r.submittedCount + r.lateCount;

export function DeadlineCell({ deadline, status }: { deadline: string; status: ProjectStatus }) {
  const badge = deadlineBadge(deadline);
  return (
    <div className="min-w-0 leading-tight">
      <p className="truncate whitespace-nowrap text-[13px] tabular-nums text-[#142B49]">{formatSubmittedAt(deadline)}</p>
      {status === "PUBLISHED" && badge.label && (
        <Badge tone={badge.overdue ? "red" : "neutral"} className="mt-1">
          {badge.label}
        </Badge>
      )}
    </div>
  );
}

export function AssignedProjectsPanel({ actionsSlot }: { actionsSlot?: HTMLElement | null } = {}) {
  const router = useRouter();
  const query = usePageQuery<AssignedProjectRow, Record<string, unknown>, ProjectScopeOptions>(PROJECTS_PAGE, { filterKeys: FILTER_KEYS });
  const { setFilterValues, reload } = query;
  const optionsLoaded = query.options !== null;
  const scope = useScopeOptions(query.options?.batches ?? NO_BATCHES, query.filters, setFilterValues, {
    loading: !optionsLoaded && !query.error,
    error: "",
    retry: () => reload(),
  });
  const { institutions, effectiveInstitution, effectiveCourse, effectiveBatch } = scope;
  const status = query.filters.status ?? ALL;
  const rows = query.rows;
  const loading = query.loading;
  const unavailable = query.errorStatus === 503;

  const [formOpen, setFormOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<AssignedProjectRow | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const editView = usePageView<ProjectAssignmentDetail>(PROJECTS_PAGE, { view: "detail", id: editId ?? undefined }, Boolean(editId));
  const editing = editId !== null && editView.data?.id === editId ? editView.data : null;

  useEffect(() => {
    if (!editId || !editView.error) return;
    toast.error(editView.error);
    setEditId(null);
  }, [editId, editView.error]);

  const toggleStatus = async (a: AssignedProjectRow) => {
    if (busyId) return;
    setBusyId(a.id);
    try {
      await setProjectAssignmentStatus(a.id, a.status === "PUBLISHED" ? "close" : "reopen");
      toast.success(a.status === "PUBLISHED" ? "Project closed. No new submissions are accepted." : "Project reopened.");
    } catch (cause) {
      toast.error(apiErrorMessage(cause, "The project status could not be changed."));
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setBusyId(deleting.id);
    try {
      await deleteProjectAssignment(deleting.id);
      toast.success("Project deleted.");
      setDeleting(null);
    } catch (cause) {
      toast.error(apiErrorMessage(cause, "The project could not be deleted."));
      setDeleting(null);
    } finally {
      setBusyId(null);
    }
  };

  const hasFilters = Boolean(effectiveCourse || effectiveBatch || status || query.search || (institutions.length > 1 && effectiveInstitution));
  const clearFilters = () => {
    setFilterValues({ institutionId: ALL, courseId: ALL, batchId: ALL, status: ALL });
    query.clearSearch();
  };
  const scopeReady = optionsLoaded;

  if (unavailable) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-[8px] border border-[#E5E7EB] bg-white px-6 py-12 text-center" role="status">
        <span aria-hidden="true" className="flex h-10 w-10 items-center justify-center rounded-[8px] bg-[#FDF3F0] text-[#DE896A]">
          <ClipboardList className="h-5 w-5" />
        </span>
        <p className="text-[15px] font-semibold text-[#142B49]">{ASSIGNMENTS_UNAVAILABLE_MESSAGE}</p>
        <p className="max-w-md text-[13px] text-[#64748B]">You can still review trainee submissions in the Submissions tab.</p>
      </div>
    );
  }

  const columns: Column<AssignedProjectRow>[] = [
    {
      key: "title",
      header: "Title",
      minWidth: 210,
      flex: 2,
      tooltipValue: (r) => r.title,
      cell: (r) => (
        <Link href={assignmentHref(r.id)} className="group flex min-w-0 items-center gap-2.5">
          <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[7px] bg-[#FDF3F0] text-[#DE896A]">
            <ClipboardList className="h-4 w-4 stroke-[1.75]" />
          </span>
          <span className="block min-w-0 truncate text-[13.5px] font-medium text-[#142B49] group-hover:text-[#8C4438]">{r.title}</span>
        </Link>
      ),
    },
    {
      key: "courseName",
      header: "Course",
      minWidth: 150,
      flex: 1.1,
      tooltipValue: (r) => r.courseName ?? "",
      cell: (r) => <span className="block truncate text-[13px] text-[#142B49]">{r.courseName || "—"}</span>,
    },
    {
      key: "batches",
      header: "Batches",
      minWidth: 160,
      flex: 1.2,
      tooltipValue: (r) => r.batchNames.join(", "),
      cell: (r) => (
        <span className="block truncate text-[13px] text-[#142B49]">
          {r.batchNames.length === 0 ? "—" : r.batchNames.length <= 2 ? r.batchNames.join(", ") : `${r.batchNames[0]} +${r.batchNames.length - 1} more`}
        </span>
      ),
    },
    {
      key: "deadline",
      header: "Deadline",
      minWidth: 170,
      flex: 1.2,
      cell: (r) => <DeadlineCell deadline={r.deadline} status={r.status} />,
    },
    {
      key: "submissions",
      header: "Submitted",
      minWidth: 105,
      flex: 0.7,
      tooltipValue: (r) => `${submittedTotal(r)} of ${r.assignedTrainees} trainees submitted (${r.lateCount} late)`,
      cell: (r) => (
        <span className="whitespace-nowrap text-[13px] tabular-nums text-[#142B49]">
          {submittedTotal(r)}/{r.assignedTrainees}
        </span>
      ),
    },
    {
      key: "evaluated",
      header: "Evaluated",
      align: "center",
      headerClass: "[&_.ag-header-cell-label]:justify-center",
      minWidth: 105,
      maxWidth: 130,
      flex: 0.65,
      cell: (r) =>
        r.maxMarks == null ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="text-[13px] text-[#64748B]">—</span>
            </TooltipTrigger>
            <TooltipContent>Not graded</TooltipContent>
          </Tooltip>
        ) : (
          <Link
            href={`${assignmentHref(r.id)}#marks`}
            onClick={(event) => event.stopPropagation()}
            className="whitespace-nowrap text-[13px] tabular-nums text-[#142B49] hover:text-[#8C4438]"
          >
            {r.evaluatedCount} / {r.assignedTrainees}
          </Link>
        ),
    },
    {
      key: "status",
      header: "Status",
      minWidth: 100,
      flex: 0.7,
      cell: (r) => <StatusBadge status={r.status} />,
    },
  ];

  const iconAction = (label: string, icon: React.ReactNode, onClick: () => void, disabled = false, danger = false) => (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={`h-8 w-8 rounded-[6px] ${danger ? "text-[#64748B] hover:bg-red-50 hover:text-red-600" : "text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#142B49]"}`}
          aria-label={label}
          disabled={disabled}
          onClick={(event) => {
            event.stopPropagation();
            onClick();
          }}
        >
          {icon}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );

  const toolbar = (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2 sm:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,1fr)_auto] lg:flex lg:flex-wrap lg:items-center lg:gap-3 xl:flex-nowrap">
      <div className="col-span-3 min-w-0 sm:col-span-4 lg:min-w-[220px] lg:flex-1">
        <label htmlFor="asg-search" className="sr-only">
          Search assigned projects
        </label>
        <Input id="asg-search" type="search" placeholder="Search by title" className="h-11 rounded-[6px] text-[13px]" value={query.searchInput} onChange={(e) => query.setSearchInput(e.target.value)} />
      </div>

      <ScopeFilters scope={scope} />

      <div className="col-span-3 flex min-w-0 items-center gap-2 sm:col-span-4 lg:col-auto lg:shrink-0 lg:gap-3">
        <div className="min-w-0 flex-1 lg:w-[160px] lg:flex-none">
          <DropdownSelect aria-label="Status filter" className="h-11 rounded-[6px] text-[13px]" value={status} onValueChange={(v) => query.setFilter("status", v)} placeholder="All statuses" options={STATUS_OPTIONS} />
        </div>

        <div className="shrink-0">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button type="button" variant="outline" size="icon" className="h-11 w-11 shrink-0 rounded-[6px]" onClick={() => reload()} disabled={loading} aria-label="Refresh assigned projects">
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin text-[#DE896A] motion-reduce:animate-none" : ""}`} aria-hidden="true" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Refresh</TooltipContent>
        </Tooltip>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-w-0 space-y-4">
      {actionsSlot
        ? createPortal(
        <Button
          type="button"
          onClick={() => {
            setEditId(null);
            setFormOpen(true);
          }}
          disabled={scopeReady && institutions.length === 0}
          className="h-9 rounded-[6px] px-3.5 text-[13px]"
        >
          <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
          Assign project
        </Button>
,
        actionsSlot
      )
        : null}

      <DataTable<AssignedProjectRow>
        caption="Assigned projects"
        onRowClick={(row, event) => {
          const href = `/trainer/projects/assignments/${encodeURIComponent(row.id)}`;
          if (event && (event.ctrlKey || event.metaKey)) window.open(href, "_blank", "noopener");
          else router.push(href);
        }}
        columns={columns}
        rows={rows}
        rowKey={(r) => r.id}
        rowHeight={64}
        toolbar={toolbar}
        loading={loading && rows.length === 0}
        error={query.error}
        onRetry={() => reload()}
        emptyTitle={hasFilters ? "No matching projects" : scopeReady && institutions.length === 0 ? "No batches assigned" : "No projects assigned yet"}
        emptyHint={
          hasFilters
            ? "Try adjusting your search or clearing the filters."
            : scopeReady && institutions.length === 0
              ? "You are not assigned to any batch yet. Ask your administrator to assign you."
              : "Use “Assign project” to give your batches a project with a deadline."
        }
        emptyIcon={hasFilters ? SearchX : ClipboardList}
        emptyAction={
          hasFilters ? (
            <Button type="button" variant="outline" size="sm" onClick={clearFilters}>
              Clear filters
            </Button>
          ) : undefined
        }
        actionsWidth={232}
        actionsMinWidth={214}
        actionsHeaderClass="[&_.ag-header-cell-label]:justify-end"
        actions={(r) => {
          const hasSubmissions = submittedTotal(r) > 0;
          return (
            <div className="flex items-center justify-end gap-0.5">
              {iconAction(
                "Edit",
                <Pencil className="h-4 w-4" aria-hidden="true" />,
                () => {
                  setEditId(r.id);
                  setFormOpen(true);
                },
                editId === r.id && !editing
              )}
              {iconAction(
                r.status === "PUBLISHED" ? "Close project" : "Reopen project",
                r.status === "PUBLISHED" ? <Lock className="h-4 w-4" aria-hidden="true" /> : <LockOpen className="h-4 w-4" aria-hidden="true" />,
                () => void toggleStatus(r),
                busyId === r.id
              )}
              {r.mine && !hasSubmissions && iconAction("Delete", <Trash2 className="h-4 w-4" aria-hidden="true" />, () => setDeleting(r), busyId === r.id, true)}
              <Button asChild variant="ghost" size="sm" className="group h-[30px] rounded-[6px] px-2.5 text-[12.5px] font-medium text-[#8C4438] hover:bg-[#FDF3F0]">
                <Link href={assignmentHref(r.id)} aria-label={`View ${r.title}`} onClick={(event) => event.stopPropagation()}>
                  <span>View</span>
                  <ArrowRight className="ml-1 h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          );
        }}
        page={query.meta.page}
        totalPages={query.meta.totalPages}
        totalRecords={query.meta.totalRecords}
        onPage={query.setPage}
        pageSize={query.limit}
        onPageSize={query.setLimit}
      />

      <AssignmentFormDialog
        open={formOpen && (!editId || Boolean(editing))}
        onOpenChange={(open) => {
          setFormOpen(open);
          if (!open) setEditId(null);
        }}
        assignment={editing}
      />
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        title="Delete this project?"
        description={`“${deleting?.title ?? ""}” will be removed. This is only possible while no trainee has submitted to it.`}
        confirmLabel="Delete"
        variant="destructive"
        busy={busyId === deleting?.id && Boolean(deleting)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
