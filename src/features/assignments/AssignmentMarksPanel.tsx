"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { ArrowRight, BarChart3, CheckCircle2, ClipboardCheck, Download, FileSpreadsheet, RefreshCw, SearchX } from "lucide-react";
import { toast } from "sonner";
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
import { downloadAuthenticatedFile, listAll } from "@/features/workspace/api";
import { confirmDiscardChanges, useLeaveGuard, waitForBodyPointerEvents } from "@/lib/confirmDiscard";
import { useAppSelector } from "@/store/hooks";
import { marksTemplatePath, saveMarks } from "@/services/api/assignmentsApi";
import {
  EditedMarker,
  MarksInputCell,
  RemarksInputCell,
  UnsavedMarksBar,
  saveDraftGroups,
  useDraftCount,
  useMarkDraftStore,
  type MarkBase,
} from "./inlineMarks";
import { AssignmentPickerDialog } from "./AssignmentPickerDialog";
import { MarksUploadDialog } from "./MarksUploadDialog";
import { apiErrorMessage } from "@/lib/apiErrors";
import { useUrlParams } from "@/lib/useUrlParams";
import { listAssignmentMarks, type AssignmentMarkRow, type AssignmentMarksSummary } from "@/services/api/assessmentOverviewApi";

const STATUS_OPTIONS = [
  { value: ALL, label: "All statuses" },
  { value: "EVALUATED", label: "Evaluated" },
  { value: "PENDING", label: "Not evaluated" },
];

const marksHref = (r: AssignmentMarkRow) => `/trainer/assignments/${encodeURIComponent(r.assignmentId)}?enrollmentId=${encodeURIComponent(r.enrollmentId)}#marks`;
const rowKey = (r: AssignmentMarkRow) => `${r.assignmentId}:${r.enrollmentId}`;
const fmt = (n: number) => String(Math.round(n * 100) / 100);
const toBase = (r: AssignmentMarkRow): MarkBase => ({
  key: rowKey(r),
  groupId: r.assignmentId,
  enrollmentId: r.enrollmentId,
  traineeName: r.traineeName ?? "trainee",
  maxMarks: r.maxMarks,
  savedMarks: r.obtainedMarks,
  savedRemarks: r.remarks,
  version: r.version ?? 0,
});

/**
 * Assignments -> Marks: every trainee's mark (or pending slot) across the trainer's published assignments. Filters live in
 * the URL (?tab=marks&assignmentId=...). The server scopes rows to the trainer's batches before paging; a row opens that
 * assignment's Marks register.
 */
export function AssignmentMarksPanel({ actionsSlot }: { actionsSlot?: HTMLElement | null } = {}) {
  const router = useRouter();
  const url = useUrlParams();
  const scope = useBatchScope({ institutionId: url.get("institutionId"), courseId: url.get("courseId"), batchId: url.get("batchId") });
  const { state: batchesState, error: batchesError, institutions, effectiveInstitution, effectiveCourse, effectiveBatch } = scope;

  const [assignmentId, setAssignmentId] = useState(url.get("assignmentId"));
  const [status, setStatus] = useState(url.get("status"));
  const [searchInput, setSearchInput] = useState(url.get("q"));
  const [term, setTerm] = useState(url.get("q"));
  const [options, setOptions] = useState<Array<{ id: string; title: string; batchName: string; batchStatus: string }>>([]);
  const [optionsLoading, setOptionsLoading] = useState(true);
  const canEvaluate = (useAppSelector((state) => state.auth.user?.permissions) ?? []).includes("assessment:evaluate");
  // Upload / template flow: "choose" is the picker (shown when no assignment is selected), then the dialog or the download.
  const [picker, setPicker] = useState<null | "upload" | "template">(null);
  const [uploadFor, setUploadFor] = useState<string | null>(null);
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);
  const [size, setSize] = useState(10);
  const [pageState, setPageState] = useState({ key: "", page: 1 });
  const [tick, setTick] = useState(0);

  const [rows, setRows] = useState<AssignmentMarkRow[]>([]);
  const [summary, setSummary] = useState<AssignmentMarksSummary | null>(null);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, totalRecords: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Inline marks: drafts live in a store (stable column definitions keep the inputs focused while typing).
  const store = useMarkDraftStore();
  const draftCount = useDraftCount(store);
  const { setDirty, leave } = useLeaveGuard();
  const [saving, setSaving] = useState(false);
  useEffect(() => setDirty(draftCount > 0), [draftCount, setDirty]);

  useEffect(() => {
    const trimmed = searchInput.trim();
    const resolved = trimmed.length >= 2 ? trimmed : "";
    const id = window.setTimeout(() => setTerm(resolved), 350);
    return () => window.clearTimeout(id);
  }, [searchInput]);

  useEffect(() => {
    if (batchesState === "loading") return;
    let cancelled = false;
    setOptionsLoading(true);
    listAll("/assignments", {
      ...(effectiveInstitution ? { institutionId: effectiveInstitution } : {}),
      ...(effectiveCourse ? { courseId: effectiveCourse } : {}),
      ...(effectiveBatch ? { batchId: effectiveBatch } : {}),
    })
      .then((list) => {
        if (!cancelled)
          setOptions(
            list
              .filter((a) => a.status !== "DRAFT")
              .map((a) => ({ id: String(a.id), title: String(a.title ?? "Assignment"), batchName: String(a.batchName ?? ""), batchStatus: String(a.batchStatus ?? "") }))
          );
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setOptionsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [batchesState, effectiveInstitution, effectiveCourse, effectiveBatch, tick]);
  const effectiveAssignment = options.length === 0 || options.some((a) => a.id === assignmentId) ? assignmentId : ALL;

  const scopeKey = [effectiveInstitution, effectiveCourse, effectiveBatch, effectiveAssignment, status, term].join("|");
  const filterKey = `${scopeKey}|${size}`;
  const page = pageState.key === filterKey ? pageState.page : 1;
  const setPage = (next: number) => setPageState({ key: filterKey, page: next });

  useEffect(() => {
    if (batchesState === "loading") return;
    url.set({
      tab: "marks",
      institutionId: institutions.length > 1 ? effectiveInstitution : undefined,
      courseId: effectiveCourse,
      batchId: effectiveBatch,
      assignmentId: effectiveAssignment,
      status,
      q: term,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batchesState, effectiveInstitution, effectiveCourse, effectiveBatch, effectiveAssignment, status, term]);

  useEffect(() => {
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
    listAssignmentMarks(
      { institutionId: effectiveInstitution, courseId: effectiveCourse, batchId: effectiveBatch, assignmentId: effectiveAssignment, markStatus: status, search: term, page, limit: size },
      controller.signal
    )
      .then((result) => {
        if (controller.signal.aborted) return;
        setRows(result.rows);
        store.rebase(result.rows.map(toBase));
        setPagination(result.pagination);
        // Totals cover the whole filtered set (not the page), so they follow every filter, as on Projects.
        if (result.summary) setSummary(result.summary);
      })
      .catch((cause) => {
        if (!controller.signal.aborted) setError(apiErrorMessage(cause, "Assignment marks could not be loaded."));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [batchesState, batchesError, effectiveInstitution, effectiveCourse, effectiveBatch, effectiveAssignment, status, term, page, size, tick, scopeKey, store]);

  const hasFilters = Boolean(effectiveCourse || effectiveBatch || effectiveAssignment || status || term || (institutions.length > 1 && effectiveInstitution));
  const clearFilters = () => {
    scope.clear();
    setAssignmentId(ALL);
    setStatus(ALL);
    setSearchInput("");
    setTerm("");
  };
  const scopeReady = batchesState === "ready";
  // Marks can be entered only for published assignments on active or planned batches (the picker lists only those).
  const uploadable = options.filter((a) => a.batchStatus === "ACTIVE" || a.batchStatus === "PLANNED");
  const selectedUploadable = effectiveAssignment ? uploadable.find((a) => a.id === effectiveAssignment) : undefined;
  const selectedBlocked = Boolean(effectiveAssignment) && !selectedUploadable;
  const blockedHint = "Marks can be uploaded only for published assignments on active or planned batches.";
  const downloadTemplate = async (id: string) => {
    if (downloadingTemplate) return;
    setDownloadingTemplate(true);
    try {
      await downloadAuthenticatedFile(marksTemplatePath(id), "Marks_template.xlsx");
    } catch (cause) {
      toast.error(apiErrorMessage(cause, "The template could not be generated."));
    } finally {
      setDownloadingTemplate(false);
    }
  };
  const start = (mode: "upload" | "template") => {
    if (selectedUploadable) {
      if (mode === "upload") setUploadFor(selectedUploadable.id);
      else void downloadTemplate(selectedUploadable.id);
    } else setPicker(mode);
  };
  const picked = async (id: string) => {
    const mode = picker;
    setPicker(null);
    // Let the picker finish closing before the next dialog opens (Radix restores body pointer events on close).
    await waitForBodyPointerEvents();
    if (mode === "upload") setUploadFor(id);
    else if (mode === "template") void downloadTemplate(id);
  };
  // Marks can be edited here only where they can be uploaded: published assignments on active or planned batches.
  useEffect(() => {
    store.setAllowedGroups(optionsLoading ? null : new Set(uploadable.map((a) => a.id)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, optionsLoading, options]);

  const open = (r: AssignmentMarkRow, event?: MouseEvent | KeyboardEvent) => {
    if (event && (event.ctrlKey || event.metaKey)) window.open(marksHref(r), "_blank", "noopener");
    else void leave(marksHref(r));
  };

  const saveAll = useCallback(async () => {
    if (saving) return;
    setSaving(true);
    try {
      const result = await saveDraftGroups(store, (id, entries) => saveMarks(id, entries, "MANUAL"));
      if (result.saved > 0) toast.success(`Marks saved for ${result.saved} trainee${result.saved === 1 ? "" : "s"}`);
      if (result.failedRows > 0) toast.error(`${result.failedRows} row${result.failedRows === 1 ? "" : "s"} could not be saved`, { description: "See the message on each row." });
      setTick((n) => n + 1);
    } finally {
      setSaving(false);
    }
  }, [saving, store]);

  const discardAll = useCallback(async () => {
    if (await confirmDiscardChanges()) store.clear();
  }, [store]);

  const columns = useMemo<Column<AssignmentMarkRow>[]>(() => [
    {
      key: "traineeName",
      header: "Trainee",
      minWidth: 170,
      flex: 1.3,
      tooltipValue: (r) => [r.traineeName, r.registrationNumber].filter(Boolean).join(" · "),
      cell: (r) => (
        <div className="flex min-w-0 items-center">
          <EditedMarker store={store} rowKey={rowKey(r)} />
          <div className="min-w-0 leading-tight">
          <p className="truncate text-[13px] font-medium text-[#142B49]">{r.traineeName || "—"}</p>
          {r.registrationNumber && <p className="mt-[3px] truncate text-[12px] tabular-nums text-[#64748B]">{r.registrationNumber}</p>}
          </div>
        </div>
      ),
    },
    {
      key: "assignmentTitle",
      header: "Assignment",
      minWidth: 170,
      flex: 1.4,
      tooltipValue: (r) => r.assignmentTitle,
      cell: (r) => <span className="block truncate text-[13px] font-medium text-[#142B49]">{r.assignmentTitle}</span>,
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
      key: "marks",
      header: "Marks / Max",
      align: "center",
      headerClass: "[&_.ag-header-cell-label]:justify-center",
      minWidth: 150,
      maxWidth: 170,
      cell: (r) => <MarksInputCell store={store} base={toBase(r)} editable={canEvaluate} />,
    },
    {
      key: "remarks",
      header: "Remarks",
      minWidth: 200,
      flex: 1.4,
      cell: (r) => <RemarksInputCell store={store} base={toBase(r)} editable={canEvaluate} />,
    },
    {
      key: "status",
      header: "Status",
      align: "center",
      headerClass: "[&_.ag-header-cell-label]:justify-center",
      minWidth: 120,
      maxWidth: 140,
      cell: (r) => <StatusBadge status={r.status} label={r.status === "PENDING" ? "Not evaluated" : undefined} />,
    },
    {
      key: "evaluatedAt",
      header: "Updated on",
      minWidth: 124,
      flex: 0.9,
      tooltipValue: (r) => (r.evaluatedAt ? formatSubmittedAt(r.evaluatedAt) : ""),
      cell: (r) => <DateTimeCell value={r.evaluatedAt} />,
    },
  ], [store, canEvaluate]);

  const toolbar = (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2 sm:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,1fr)_auto] lg:flex lg:flex-wrap lg:items-center lg:gap-3 xl:flex-nowrap">
      <div className="col-span-3 min-w-0 sm:col-span-4 lg:min-w-[220px] lg:flex-1">
        <label htmlFor="am-search" className="sr-only">
          Search marks
        </label>
        <Input
          id="am-search"
          type="search"
          placeholder="Search trainee or reg. no."
          className="h-11 rounded-[6px] text-[13px]"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
        />
      </div>

      <ScopeFilters scope={scope} />

      <div className="col-span-2 min-w-0 sm:col-span-2 lg:w-[190px] lg:shrink-0 xl:shrink xl:min-w-[150px]">
          <DropdownSelect
            aria-label="Assignment filter"
            className="h-11 rounded-[6px] text-[13px]"
            value={effectiveAssignment}
            onValueChange={setAssignmentId}
            placeholder="All assignments"
            options={[{ value: ALL, label: "All assignments" }, ...options.map((a) => ({ value: a.id, label: a.title }))]}
          />
      </div>

      <div className="col-span-3 flex min-w-0 items-center gap-2 sm:col-span-4 lg:col-auto lg:shrink-0 lg:gap-3">
        <div className="min-w-0 flex-1 lg:w-[160px] lg:flex-none">
          <DropdownSelect aria-label="Status filter" className="h-11 rounded-[6px] text-[13px]" value={status} onValueChange={setStatus} placeholder="All statuses" options={STATUS_OPTIONS} />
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
              aria-label="Refresh marks"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin text-[#DE896A] motion-reduce:animate-none" : ""}`} aria-hidden="true" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Refresh marks</TooltipContent>
        </Tooltip>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-w-0 space-y-4">
      <AssignmentPickerDialog
        open={picker !== null}
        onClose={() => setPicker(null)}
        items={uploadable}
        loading={optionsLoading}
        onPick={(id) => void picked(id)}
        description={
          picker === "template"
            ? "Pick the assignment to download the marks template for."
            : "Pick the assignment to upload marks for. Only published assignments on active or planned batches in the current filters are listed."
        }
      />
      {(
        <MarksUploadDialog
          open={uploadFor !== null}
          silent
          onClose={() => setUploadFor(null)}
          assignmentId={uploadFor ?? ""}
          hasEligibleTrainees
          onSaved={(saved) => {
            setTick((n) => n + 1);
            toast.success(`Marks saved for ${saved} trainee${saved === 1 ? "" : "s"}`);
          }}
          onMissing={() => setTick((n) => n + 1)}
        />
      )}
      {canEvaluate && actionsSlot
        ? createPortal(
        <div className="flex flex-wrap items-center justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          className="h-9 rounded-[6px] px-3 text-[13px]"
          onClick={() => start("template")}
          disabled={selectedBlocked || downloadingTemplate}
          title={selectedBlocked ? blockedHint : undefined}
        >
          <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />
          <span>Download template</span>
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-9 rounded-[6px] px-3 text-[13px]"
          onClick={() => start("upload")}
          disabled={selectedBlocked}
          title={selectedBlocked ? blockedHint : undefined}
        >
          <FileSpreadsheet className="mr-1.5 h-4 w-4" aria-hidden="true" />
          <span>Upload marks</span>
        </Button>
        </div>,
        actionsSlot
      )
        : null}

      <ReportKpiStrip
        className="sm:gap-4"
        loading={loading && !summary}
        items={[
          { label: "Evaluated", value: summary?.evaluated ?? 0, icon: CheckCircle2, iconClass: "text-[#10B981]" },
          { label: "Not evaluated", value: summary?.pending ?? 0, icon: ClipboardCheck, iconClass: "text-[#F59E0B]" },
          { label: "Avg marks", value: summary?.avgMarks == null ? "—" : fmt(summary.avgMarks), icon: BarChart3, iconClass: "text-[#DE896A]" },
        ]}
      />

      <DataTable<AssignmentMarkRow>
        caption="Assignment marks"
        columns={columns}
        rows={rows}
        rowKey={rowKey}
        rowHeight={56}
        toolbar={toolbar}
        // A row opens that assignment's Marks register; Ctrl/Cmd+click opens it in a new tab.
        onRowClick={(r, event) => open(r, event)}
        loading={(loading || batchesState === "loading") && rows.length === 0}
        error={error}
        onRetry={() => (batchesState === "error" ? scope.retry() : setTick((n) => n + 1))}
        emptyTitle={hasFilters ? "No matching marks" : scopeReady && institutions.length === 0 ? "No batches assigned" : "No marks to show yet"}
        emptyHint={
          hasFilters
            ? "Try adjusting your search or clearing the filters."
            : scopeReady && institutions.length === 0
              ? "You are not assigned to any batch yet. Ask your administrator to assign you."
              : "Publish an assignment for one of your batches to record marks."
        }
        emptyIcon={hasFilters ? SearchX : ClipboardCheck}
        emptyAction={
          hasFilters ? (
            <Button type="button" variant="outline" size="sm" onClick={clearFilters}>
              Clear filters
            </Button>
          ) : undefined
        }
        actionsWidth={110}
        actionsMinWidth={100}
        actionsHeaderClass="[&_.ag-header-cell-label]:justify-end"
        actions={(r) => (
          <div className="flex items-center justify-end">
            <Button asChild variant="ghost" size="sm" className="group h-[30px] rounded-[6px] px-2.5 text-[12.5px] font-medium text-[#8C4438] hover:bg-[#FDF3F0]">
              <a
                href={marksHref(r)}
                aria-label={`Open marks register for ${r.assignmentTitle}`}
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  open(r, event.nativeEvent);
                }}
              >
                <span>Open</span>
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

      <UnsavedMarksBar store={store} saving={saving} onSave={() => void saveAll()} onDiscard={() => void discardAll()} />
    </div>
  );
}
