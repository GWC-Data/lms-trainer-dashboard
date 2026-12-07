"use client";

import { useEffect, useMemo, useState } from "react";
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
import { listAll, mutate } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { apiErrorMessage } from "@/lib/apiErrors";
import { isBatchCancelled } from "@/lib/batchStatus";
import { onDataChanged } from "@/lib/dataEvents";
import { formatDateOnly } from "@/lib/dateOnly";
import { useAppSelector } from "@/store/hooks";
import { listAssignments, type AssignmentListSummary, type AssignmentRecord } from "@/services/api/assignmentsApi";

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "DRAFT", label: "Draft" },
  { value: "PUBLISHED", label: "Published" },
  { value: "CLOSED", label: "Closed" },
];

const centered = "[&_.ag-header-cell-label]:justify-center";

/**
 * Trainer Assignments: classroom assignments (not online submissions). The list is scoped on the server to the trainer's
 * batches; the filters narrow it by institution / course / batch / status / title before paging.
 */
export function AssignmentsListPanel({
  embedded = false,
  onBatchChange,
}: {
  /** The page header (title, Create button) and tabs are rendered by the parent. */
  embedded?: boolean;
  /** Reports the selected batch so the parent's Create button can pre-select it. */
  onBatchChange?: (batchId: string) => void;
} = {}) {
  const router = useRouter();
  const authUser = useAppSelector((state) => state.auth.user);
  const currentUserId = String(authUser?.id ?? "");
  const permissions = authUser?.permissions ?? [];
  const canRead = permissions.includes("assessment:read");
  const canCreate = permissions.includes("assessment:create");
  const canUpdate = permissions.includes("assessment:update");
  const canDelete = permissions.includes("assessment:delete");

  const [deleteTarget, setDeleteTarget] = useState<AssignmentRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [batches, setBatches] = useState<Row[]>([]);
  const [institutionPick, setInstitutionPick] = useState("");
  const [courseId, setCourseId] = useState("");
  const [batchId, setBatchId] = useState("");
  const [status, setStatus] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [term, setTerm] = useState("");
  // Page is tied to the filters it was chosen under, so changing a filter resets it in the same render (no second request).
  const [pageState, setPageState] = useState({ key: "", page: 1 });
  const [size, setSize] = useState(10);
  const [tick, setTick] = useState(0);
  useEffect(() => onBatchChange?.(batchId), [batchId, onBatchChange]);

  const [rows, setRows] = useState<AssignmentRecord[]>([]);
  const [summary, setSummary] = useState<AssignmentListSummary | null>(null);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, totalRecords: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  // The trainer's authorised batches (GET /batches is scoped to their assignments) feed Institution -> Course -> Batch.
  // Loading and a failed request are tracked apart from a genuinely empty assignment.
  const [batchesState, setBatchesState] = useState<"loading" | "error" | "ready">("loading");
  const [batchesError, setBatchesError] = useState("");
  const [batchesTick, setBatchesTick] = useState(0);

  useEffect(() => {
    if (!canRead) return;
    let cancelled = false;
    setBatchesState("loading");
    listAll("/batches")
      .then((rows) => {
        if (cancelled) return;
        setBatches(rows);
        setBatchesState("ready");
      })
      .catch((cause) => {
        if (cancelled) return;
        setBatches([]);
        setBatchesError(apiErrorMessage(cause, "Your assigned batches could not be loaded."));
        setBatchesState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [canRead, batchesTick]);

  useEffect(() => {
    const id = window.setTimeout(() => setTerm(searchInput.trim()), 400);
    return () => window.clearTimeout(id);
  }, [searchInput]);

  useEffect(() => onDataChanged(() => setTick((n) => n + 1), "/assignments"), []);

  // Dependent filters from the trainer's own batches (by id).
  const live = useMemo(() => batches.filter((b) => !isBatchCancelled(b)), [batches]);
  const institutions = useMemo(
    () =>
      Array.from(new Map(live.map((b) => [String(b.institutionId ?? ""), String(b.institutionName ?? "Institution")])))
        .map(([id, name]) => ({ id, name }))
        .filter((i) => i.id)
        .sort((x, y) => x.name.localeCompare(y.name)),
    [live]
  );
  // "" = All institutions (default with 2+); a single institution is always selected.
  const institutionId =
    institutions.length === 1 ? institutions[0].id : institutions.some((i) => i.id === institutionPick) ? institutionPick : "";
  const showInstitution = !institutionId && institutions.length > 1;
  const courses = useMemo(
    () =>
      Array.from(
        new Map(
          live.filter((b) => !institutionId || String(b.institutionId) === institutionId).map((b) => [String(b.courseId ?? ""), String(b.courseName ?? "Course")])
        )
      )
        .map(([id, name]) => ({ id, name }))
        .filter((c) => c.id)
        .sort((x, y) => x.name.localeCompare(y.name)),
    [live, institutionId]
  );
  const scopedBatches = useMemo(
    () =>
      live
        .filter((b) => (!institutionId || String(b.institutionId) === institutionId) && (!courseId || String(b.courseId) === courseId))
        .sort((x, y) => String(x.name).localeCompare(String(y.name))),
    [live, institutionId, courseId]
  );

  const filterKey = [institutionId, courseId, batchId, status, term, size].join("|");
  const page = pageState.key === filterKey ? pageState.page : 1;
  const setPage = (next: number) => setPageState({ key: filterKey, page: next });

  const scopeReady = batchesState === "ready";

  useEffect(() => {
    if (!canRead) return;
    // Wait for the batches so the first request already carries the selected institution (no unscoped duplicate).
    if (batchesState === "loading") return;
    if (batchesState === "error") {
      setRows([]);
      setLoading(false);
      setError(batchesError);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError("");
    listAssignments({ institutionId, courseId, batchId, status, search: term, page, limit: size }, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setRows(result.rows);
        setSummary(result.summary);
        setPagination(result.pagination);
      })
      .catch((cause) => {
        if (!controller.signal.aborted) setError(apiErrorMessage(cause, "Assignments could not be loaded."));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [canRead, batchesState, batchesError, institutionId, courseId, batchId, status, term, page, size, tick]);

  const hasFilters = Boolean(courseId || batchId || status || term);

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

  const columns: Column<AssignmentRecord>[] = [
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
        <Input id="asg-search" type="search" placeholder="Search assignments" className="h-11 text-[13px]" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
      </div>
      <ResponsiveFilters
        activeCount={[courseId, batchId, status].filter(Boolean).length}
        trailing={
          <Tooltip>
            <TooltipTrigger asChild>
              <Button type="button" variant="outline" size="icon" className="h-11 w-11 shrink-0" onClick={() => setTick((n) => n + 1)} disabled={loading} aria-label="Refresh assignments">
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
              onValueChange={(v) => {
                setInstitutionPick(v);
                setCourseId("");
                setBatchId("");
              }}
              placeholder="All institutions"
              options={[{ value: "", label: "All institutions" }, ...institutions.map((i) => ({ value: i.id, label: i.name }))]}
            />
          </div>
        ) : (
          <div
            aria-label="Institution"
            className="flex h-11 w-full items-center rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-[13px] text-[#64748B] sm:w-[220px] sm:shrink-0 xl:shrink xl:min-w-[150px]"
          >
            {batchesState === "loading" ? "Loading institutions…" : batchesState === "error" ? "Unable to load" : "No institutions assigned"}
          </div>
        )}
        <div className="w-full sm:w-[170px] sm:shrink-0 xl:shrink xl:min-w-[130px]">
          <DropdownSelect
            aria-label="Course filter"
            className="h-11 text-[13px]"
            value={courseId}
            onValueChange={(v) => {
              setCourseId(v);
              setBatchId("");
            }}
            placeholder="All courses"
            options={[{ value: "", label: "All courses" }, ...courses.map((c) => ({ value: c.id, label: c.name }))]}
          />
        </div>
        <div className="w-full sm:w-[170px] sm:shrink-0 xl:shrink xl:min-w-[130px]">
          <DropdownSelect
            aria-label="Batch filter"
            className="h-11 text-[13px]"
            value={batchId}
            onValueChange={setBatchId}
            placeholder="All batches"
            options={[{ value: "", label: "All batches" }, ...scopedBatches.map((b) => ({ value: String(b.id), label: String(b.name) }))]}
          />
        </div>
        <div className="w-full sm:w-[160px] sm:shrink-0">
          <DropdownSelect aria-label="Assignment status filter" className="h-11 text-[13px]" value={status} onValueChange={setStatus} placeholder="All statuses" options={STATUS_OPTIONS} />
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
        <DataTable<AssignmentRecord>
          // Whole-row click opens the detail page; a click on the Evaluated cell lands on its Marks register. Ctrl/Cmd+click opens a new tab.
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
          loading={(loading || batchesState === "loading") && rows.length === 0}
          error={error}
          onRetry={() => (batchesState === "error" ? setBatchesTick((n) => n + 1) : setTick((n) => n + 1))}
          emptyTitle={hasFilters ? "No matching assignments" : scopeReady && institutions.length === 0 ? "No batches assigned" : "No assignments yet"}
          emptyHint={hasFilters ? "Try adjusting your search or clearing the filters." : scopeReady && institutions.length === 0 ? "You are not assigned to any batch yet. Ask your administrator to assign you." : "Create an assignment for one of your batches to get started."}
          emptyIcon={hasFilters ? SearchX : ClipboardList}
          actionsWidth={canUpdate || canDelete ? 178 : 100}
          actionsHeaderClass="[&_.ag-header-cell-label]:justify-end"
          actions={(r) => {
            const canDeleteRow =
              canDelete &&
              Boolean(r.batchId) &&
              String(r.createdBy ?? "") === currentUserId &&
              r.hasActivity === false;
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
          page={pagination.page}
          totalPages={pagination.totalPages}
          totalRecords={pagination.totalRecords}
          onPage={setPage}
          pageSize={size}
          onPageSize={setSize}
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
