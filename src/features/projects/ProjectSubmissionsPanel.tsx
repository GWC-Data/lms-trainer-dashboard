"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, BarChart3, CheckCircle2, ClipboardCheck, Download, FileSpreadsheet, FileText, FolderOpen, RefreshCw, SearchX, Upload } from "lucide-react";
import { toast } from "sonner";
import { DataTable, type Column } from "@/components/data/DataTable";
import { StatusBadge } from "@/components/data/StatusBadge";
import { Button } from "@/components/ui/Button";
import { formatFileSize } from "@/components/ui/FileDropzone";
import { Input } from "@/components/ui/Input";
import { DropdownSelect } from "@/components/ui/Select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { AssignmentPickerDialog } from "@/features/assignments/AssignmentPickerDialog";
import { MarksUploadDialog, type MarksSource } from "@/features/assignments/MarksUploadDialog";
import {
  EditedMarker,
  MarksInputCell,
  RemarksInputCell,
  UnsavedMarksBar,
  saveDraftGroups,
  useDraftCount,
  useMarkDraftStore,
  type MarkBase,
} from "@/features/assignments/inlineMarks";
import { ReportKpiStrip } from "@/features/reports/ReportKpiStrip";
import { downloadAuthenticatedFile } from "@/features/workspace/api";
import { apiErrorMessage } from "@/lib/apiErrors";
import { confirmDiscardChanges, useLeaveGuard, waitForBodyPointerEvents } from "@/lib/confirmDiscard";
import { onDataChanged } from "@/lib/dataEvents";
import { useUrlParams } from "@/lib/useUrlParams";
import {
  listProjectAssignments,
  listProjectMarks,
  listProjects,
  previewProjectMarks,
  projectFileKindLabel,
  projectFilePath,
  projectMarksTemplatePath,
  saveProjectMarks,
  type ProjectAssignment,
  type ProjectMarkRow,
  type ProjectMarksSummary,
  type ProjectRecord,
} from "@/services/api/projectsApi";
import { useAppSelector } from "@/store/hooks";
import { DateTimeCell } from "./DateTimeCell";
import { formatSubmittedAt } from "./format";
import { ScopeFilters } from "./ScopeFilters";
import { ALL, useBatchScope } from "./useBatchScope";

const UNLINKED = "UNLINKED";
const STATUS_OPTIONS = [
  { value: ALL, label: "All statuses" },
  { value: "NOT_SUBMITTED", label: "Not submitted" },
  { value: "PENDING", label: "Awaiting evaluation" },
  { value: "EVALUATED", label: "Evaluated" },
  { value: UNLINKED, label: "Unlinked uploads" },
];

/** One table row: a trainee on an assigned project (from /project-marks) or an old upload with no project (from /projects). */
interface Row {
  key: string;
  projectAssignmentId: string | null;
  enrollmentId: string | null;
  version: number;
  remarks: string | null;
  projectTitle: string | null;
  traineeName: string | null;
  registrationNumber: string | null;
  courseName: string;
  batchName: string;
  submissionId: string | null;
  fileName: string | null;
  mimeType: string;
  sizeBytes: number | null;
  submittedAt: string | null;
  isLate: boolean;
  marks: number | null;
  maxMarks: number | null;
  status: "NOT_SUBMITTED" | "PENDING" | "EVALUATED" | typeof UNLINKED;
}

const fromMark = (r: ProjectMarkRow): Row => ({
  key: `${r.projectAssignmentId}:${r.enrollmentId}`,
  projectAssignmentId: r.projectAssignmentId,
  enrollmentId: r.enrollmentId,
  version: Number(r.version ?? 0),
  remarks: r.remarks ?? null,
  projectTitle: r.projectTitle,
  traineeName: r.traineeName,
  registrationNumber: r.registrationNumber,
  courseName: r.courseName,
  batchName: r.batchName,
  submissionId: r.submissionId,
  fileName: r.fileName,
  mimeType: "",
  sizeBytes: null,
  submittedAt: r.submittedAt,
  isLate: r.isLate,
  marks: r.marks,
  maxMarks: r.maxMarks,
  status: r.status,
});

const fromUpload = (p: ProjectRecord): Row => ({
  key: `upload:${p.id}`,
  projectAssignmentId: null,
  enrollmentId: null,
  version: 0,
  remarks: null,
  projectTitle: null,
  traineeName: p.traineeName,
  registrationNumber: p.registrationNumber,
  courseName: p.courseName,
  batchName: p.batchName,
  submissionId: p.id,
  fileName: p.fileName,
  mimeType: p.mimeType,
  sizeBytes: Number.isFinite(Number(p.sizeBytes)) && Number(p.sizeBytes) > 0 ? Number(p.sizeBytes) : null,
  submittedAt: p.createdAt,
  isLate: false,
  marks: null,
  maxMarks: null,
  status: UNLINKED,
});

/** The inline-edit identity of a row: only a submitted row of a graded project can take marks. */
const toBase = (r: Row): MarkBase => ({
  key: r.key,
  groupId: r.projectAssignmentId ?? "",
  enrollmentId: r.enrollmentId ?? "",
  traineeName: r.traineeName ?? "",
  maxMarks: r.maxMarks ?? 0,
  savedMarks: r.marks,
  savedRemarks: r.remarks,
  version: r.version,
});
const isEditable = (r: Row) => Boolean(r.projectAssignmentId && r.enrollmentId && r.submissionId && r.maxMarks !== null && r.status !== "NOT_SUBMITTED" && r.status !== UNLINKED);
const readOnlyReason = (r: Row) => (r.status === "NOT_SUBMITTED" ? "Not submitted" : r.maxMarks === null ? "Not graded" : undefined);

/** Where Back returns to from a submission: this tab with its current filters (only same-app Projects URLs are honoured). */
const currentBack = () => (typeof window === "undefined" ? "" : `${window.location.pathname}${window.location.search}`);

/**
 * A submitted row opens that trainee's submission (file preview, marks and remarks); a row with no submission opens the
 * project's marks register with that trainee highlighted; an old unlinked upload opens its own submission page.
 */
const rowHref = (r: Row) => {
  if (r.submissionId) {
    const back = currentBack();
    return `/trainer/projects/${encodeURIComponent(r.submissionId)}${back ? `?back=${encodeURIComponent(back)}` : ""}`;
  }
  const enrollment = r.enrollmentId ? `?enrollmentId=${encodeURIComponent(r.enrollmentId)}` : "";
  return `/trainer/projects/assignments/${encodeURIComponent(r.projectAssignmentId ?? "")}${enrollment}#marks`;
};
const fmt = (n: number) => String(Math.round(n * 100) / 100);

/** Old uploads are listed 100 at a time (the API maximum) and filtered here; this caps how many are read. */
const UNLINKED_PAGES = 5;

/**
 * Projects -> Submissions: one row per trainee per assigned project (submitted or not) with its marks, plus an
 * "Unlinked uploads" filter for old submissions that answer no assigned project. Row click opens the project's marks register
 * (or the submission, for an unlinked upload). Trainer-only: Download template / Upload marks for a graded project.
 */
export function ProjectSubmissionsPanel({ actionsSlot }: { actionsSlot?: HTMLElement | null } = {}) {
  const url = useUrlParams();
  const scope = useBatchScope({ institutionId: url.get("institutionId"), courseId: url.get("courseId"), batchId: url.get("batchId") });
  const { state: batchesState, error: batchesError, institutions, effectiveInstitution, effectiveCourse, effectiveBatch } = scope;

  const authUser = useAppSelector((state) => state.auth.user);
  const canEvaluate = String(authUser?.role ?? "").toUpperCase() === "TRAINER";

  const [projectId, setProjectId] = useState(url.get("projectAssignmentId"));
  const [status, setStatus] = useState(url.get("status"));
  const [searchInput, setSearchInput] = useState(url.get("q"));
  const [term, setTerm] = useState(url.get("q"));
  const [projects, setProjects] = useState<ProjectAssignment[]>([]);
  const [optionsLoading, setOptionsLoading] = useState(true);

  const [picker, setPicker] = useState<null | "upload" | "template">(null);
  const [uploadFor, setUploadFor] = useState<string | null>(null);
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [size, setSize] = useState(10);
  const [pageState, setPageState] = useState({ key: "", page: 1 });
  const [tick, setTick] = useState(0);

  // Inline marks: drafts live in a store so the column definitions stay stable while typing.
  const store = useMarkDraftStore();
  const draftCount = useDraftCount(store);
  const { setDirty, leave } = useLeaveGuard();
  const [saving, setSaving] = useState(false);
  useEffect(() => setDirty(draftCount > 0), [draftCount, setDirty]);

  const [rows, setRows] = useState<Row[]>([]);
  const [summary, setSummary] = useState<ProjectMarksSummary | null>(null);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, totalRecords: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const unlinkedMode = status === UNLINKED;

  useEffect(() => {
    const trimmed = searchInput.trim();
    const resolved = trimmed.length >= 2 ? trimmed : "";
    const id = window.setTimeout(() => setTerm(resolved), 350);
    return () => window.clearTimeout(id);
  }, [searchInput]);

  useEffect(() => onDataChanged(() => setTick((n) => n + 1), "/project-assignments"), []);
  useEffect(() => onDataChanged(() => setTick((n) => n + 1), "/projects"), []);

  // Project filter and the template/upload picker: the trainer's assigned projects in the current scope.
  useEffect(() => {
    if (batchesState === "loading") return;
    let cancelled = false;
    setOptionsLoading(true);
    listProjectAssignments({
      institutionId: effectiveInstitution || undefined,
      courseId: effectiveCourse || undefined,
      batchId: effectiveBatch || undefined,
      page: 1,
      limit: 100,
    })
      .then((result) => {
        if (!cancelled) setProjects(result.rows);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setOptionsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [batchesState, effectiveInstitution, effectiveCourse, effectiveBatch, tick]);

  const effectiveProject = projects.length === 0 || projects.some((p) => p.id === projectId) ? projectId : ALL;
  const gradedProjects = useMemo(() => projects.filter((p) => p.maxMarks !== null && p.maxMarks !== undefined), [projects]);

  const pickerItems = useMemo(
    () =>
      projects.map((p) => ({
        id: p.id,
        title: p.title,
        batchName: p.batches.map((b) => b.name).join(", ") || "Assigned batches",
        ...(p.maxMarks === null || p.maxMarks === undefined
          ? { blocked: { note: "Max marks not set", linkLabel: "Edit project to set max marks", href: `/trainer/projects/assignments/${encodeURIComponent(p.id)}?edit=1` } }
          : {}),
      })),
    [projects]
  );

  const scopeKey = [effectiveInstitution, effectiveCourse, effectiveBatch, effectiveProject, status, term].join("|");
  const filterKey = `${scopeKey}|${size}`;
  const page = pageState.key === filterKey ? pageState.page : 1;
  const setPage = (next: number) => setPageState({ key: filterKey, page: next });

  useEffect(() => {
    if (batchesState === "loading") return;
    url.set({
      tab: "submissions",
      institutionId: institutions.length > 1 ? effectiveInstitution : undefined,
      courseId: effectiveCourse,
      batchId: effectiveBatch,
      projectAssignmentId: effectiveProject,
      status,
      q: term,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batchesState, effectiveInstitution, effectiveCourse, effectiveBatch, effectiveProject, status, term]);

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

    const load = async () => {
      if (unlinkedMode) {
        const found: Row[] = [];
        for (let p = 1; p <= UNLINKED_PAGES; p += 1) {
          const result = await listProjects(
            { institutionId: effectiveInstitution, courseId: effectiveCourse, batchId: effectiveBatch, search: term, page: p, limit: 100 },
            controller.signal
          );
          found.push(...result.rows.filter((r) => !r.assignmentId).map(fromUpload));
          if (p >= result.pagination.totalPages) break;
        }
        if (controller.signal.aborted) return;
        const totalPages = Math.max(1, Math.ceil(found.length / size));
        const current = Math.min(page, totalPages);
        setRows(found.slice((current - 1) * size, current * size));
        setPagination({ page: current, totalPages, totalRecords: found.length });
        return;
      }
      const result = await listProjectMarks(
        {
          institutionId: effectiveInstitution,
          courseId: effectiveCourse,
          batchId: effectiveBatch,
          projectAssignmentId: effectiveProject,
          markStatus: status,
          search: term,
          page,
          limit: size,
        },
        controller.signal
      );
      if (controller.signal.aborted) return;
      const mapped = result.rows.map(fromMark);
      setRows(mapped);
      store.rebase(mapped.filter(isEditable).map(toBase));
      setPagination(result.pagination);
      if (result.summary) setSummary(result.summary);
    };

    load()
      .catch((cause) => {
        if (!controller.signal.aborted) setError(apiErrorMessage(cause, "Project submissions could not be loaded."));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [batchesState, batchesError, effectiveInstitution, effectiveCourse, effectiveBatch, effectiveProject, status, unlinkedMode, term, page, size, tick, store]);

  const hasFilters = Boolean(effectiveCourse || effectiveBatch || effectiveProject || status || term || (institutions.length > 1 && effectiveInstitution));
  const clearFilters = () => {
    scope.clear();
    setProjectId(ALL);
    setStatus(ALL);
    setSearchInput("");
    setTerm("");
  };
  const scopeReady = batchesState === "ready";
  const selectedProject = effectiveProject ? gradedProjects.find((p) => p.id === effectiveProject) : undefined;

  const downloadTemplate = async (id: string) => {
    if (downloadingTemplate) return;
    setDownloadingTemplate(true);
    try {
      await downloadAuthenticatedFile(projectMarksTemplatePath(id), "Project_Marks_template.xlsx");
    } catch (cause) {
      toast.error(apiErrorMessage(cause, "The template could not be generated."));
    } finally {
      setDownloadingTemplate(false);
    }
  };

  const start = (mode: "upload" | "template") => {
    if (selectedProject) {
      if (mode === "upload") setUploadFor(selectedProject.id);
      else void downloadTemplate(selectedProject.id);
    } else {
      setPicker(mode);
    }
  };

  const picked = async (id: string) => {
    const mode = picker;
    setPicker(null);
    await waitForBodyPointerEvents();
    if (mode === "upload") setUploadFor(id);
    else if (mode === "template") void downloadTemplate(id);
  };

  const uploadSource: MarksSource | undefined = useMemo(
    () =>
      uploadFor
        ? {
            templatePath: projectMarksTemplatePath(uploadFor),
            preview: (file) => previewProjectMarks(uploadFor, file),
            save: (entries) => saveProjectMarks(uploadFor, entries, "EXCEL"),
            noun: "project",
          }
        : undefined,
    [uploadFor]
  );

  const open = (r: Row, event?: MouseEvent | KeyboardEvent) => {
    if (event && (event.ctrlKey || event.metaKey)) window.open(rowHref(r), "_blank", "noopener");
    else void leave(rowHref(r));
  };

  const saveAll = useCallback(async () => {
    if (saving) return;
    setSaving(true);
    try {
      const result = await saveDraftGroups(store, (id, entries) => saveProjectMarks(id, entries, "MANUAL"));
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

  const download = async (r: Row) => {
    if (!r.submissionId || downloading) return;
    setDownloading(r.submissionId);
    try {
      await downloadAuthenticatedFile(projectFilePath(r.submissionId, true), r.fileName ?? "project");
    } catch (cause) {
      toast.error(apiErrorMessage(cause, "The document could not be downloaded."));
    } finally {
      setDownloading(null);
    }
  };

  const columns = useMemo<Column<Row>[]>(() => [
    {
      key: "traineeName",
      header: "Trainee",
      minWidth: 165,
      flex: 1.2,
      tooltipValue: (r) => [r.traineeName, r.registrationNumber].filter(Boolean).join(" · "),
      cell: (r) => (
        <div className="flex min-w-0 items-center">
          <EditedMarker store={store} rowKey={r.key} />
          <div className="min-w-0 leading-tight">
            <p className="truncate text-[13px] font-medium text-[#142B49]">{r.traineeName || "—"}</p>
            {r.registrationNumber && <p className="mt-[3px] truncate text-[12px] tabular-nums text-[#64748B]">{r.registrationNumber}</p>}
          </div>
        </div>
      ),
    },
    {
      key: "projectTitle",
      header: "Project",
      minWidth: 160,
      flex: 1.2,
      tooltipValue: (r) => r.projectTitle ?? undefined,
      cell: (r) =>
        r.projectTitle ? (
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="min-w-0 truncate text-[13px] font-medium text-[#142B49]">{r.projectTitle}</span>
            {r.isLate && <StatusBadge status="LATE" />}
          </div>
        ) : (
          <Tooltip>
            <TooltipTrigger asChild>
              <span tabIndex={0} className="inline-block cursor-default rounded-[4px] px-0.5 text-[13px] text-[#64748B]">
                —
              </span>
            </TooltipTrigger>
            <TooltipContent className="border border-[#E5E7EB] bg-white text-[#64748B] shadow-sm">Not linked to an assigned project</TooltipContent>
          </Tooltip>
        ),
    },
    {
      key: "fileName",
      header: "Submission",
      minWidth: 200,
      flex: 1.6,
      tooltipValue: (r) => r.fileName ?? "Not submitted",
      cell: (r) => {
        if (!r.fileName) return <span className="text-[13px] text-[#64748B]">Not submitted</span>;
        const meta = [projectFileKindLabel({ fileName: r.fileName, mimeType: r.mimeType })];
        if (r.sizeBytes) meta.push(formatFileSize(r.sizeBytes));
        return (
          <div className="flex min-w-0 items-center gap-2.5">
            <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[7px] bg-[#FDF3F0] text-[#DE896A]">
              <FolderOpen className="h-4 w-4 stroke-[1.75]" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[13.5px] font-medium text-[#142B49]">{r.fileName}</span>
              <span className="mt-0.5 flex items-center gap-1 truncate text-[12px] tabular-nums text-[#64748B]">
                <FileText className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>{meta.join(" · ")}</span>
              </span>
            </span>
          </div>
        );
      },
    },
    {
      key: "courseName",
      header: "Course & batch",
      minWidth: 160,
      flex: 1.25,
      tooltipValue: (r) => [r.courseName, r.batchName].filter(Boolean).join(" · "),
      cell: (r) => (
        <div className="min-w-0 leading-tight">
          <p className="truncate text-[13px] font-medium text-[#142B49]">{r.courseName || "—"}</p>
          {r.batchName && <p className="mt-[3px] truncate text-[12px] text-[#64748B]">{r.batchName}</p>}
        </div>
      ),
    },
    {
      key: "submittedAt",
      header: "Submitted on",
      minWidth: 124,
      flex: 0.9,
      tooltipValue: (r) => (r.submittedAt ? formatSubmittedAt(r.submittedAt) : ""),
      cell: (r) => <DateTimeCell value={r.submittedAt} />,
    },
    {
      key: "marks",
      header: "Marks / Max",
      align: "center",
      headerClass: "[&_.ag-header-cell-label]:justify-center",
      minWidth: 150,
      maxWidth: 200,
      cell: (r) =>
        r.maxMarks === null ? (
          r.projectAssignmentId ? (
            <span className="min-w-0 text-[12px] leading-tight text-[#94A3B8]">
              <span className="block">Max marks not set</span>
              <a href={`/trainer/projects/assignments/${encodeURIComponent(r.projectAssignmentId)}?edit=1`} className="text-[#8C4438] hover:underline">
                Edit project to set max marks
              </a>
            </span>
          ) : (
            <span className="text-[13px] text-[#64748B]">—</span>
          )
        ) : (
          <MarksInputCell store={store} base={toBase(r)} editable={canEvaluate && isEditable(r)} reason={readOnlyReason(r)} />
        ),
    },
    {
      key: "remarks",
      header: "Remarks",
      minWidth: 180,
      flex: 1.2,
      cell: (r) => (isEditable(r) ? <RemarksInputCell store={store} base={toBase(r)} editable={canEvaluate} /> : <span className="text-[13px] text-[#64748B]">—</span>),
    },
    {
      key: "status",
      header: "Status",
      align: "center",
      headerClass: "[&_.ag-header-cell-label]:justify-center",
      minWidth: 150,
      maxWidth: 172,
      cell: (r) => (r.status === UNLINKED ? <span className="text-[12.5px] text-[#64748B]">Unlinked</span> : <StatusBadge status={r.status} label={r.status === "PENDING" ? "Awaiting evaluation" : undefined} />),
    },
  ], [store, canEvaluate]);

  const toolbar = (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2 sm:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,1fr)_auto] lg:flex lg:flex-wrap lg:items-center lg:gap-3 xl:flex-nowrap">
      <div className="col-span-3 min-w-0 sm:col-span-4 lg:min-w-[220px] lg:flex-1">
        <label htmlFor="ps-search" className="sr-only">
          Search submissions
        </label>
        <Input
          id="ps-search"
          type="search"
          placeholder="Search trainee, reg. no. or project"
          className="h-11 rounded-[6px] text-[13px]"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
        />
      </div>

      <ScopeFilters scope={scope} />

      <div className="col-span-2 min-w-0 sm:col-span-2 lg:w-[190px] lg:shrink-0 xl:shrink xl:min-w-[150px]">
          <DropdownSelect
            aria-label="Project filter"
            className="h-11 rounded-[6px] text-[13px]"
            value={unlinkedMode ? ALL : effectiveProject}
            onValueChange={setProjectId}
            placeholder="All projects"
            disabled={unlinkedMode}
            options={[{ value: ALL, label: "All projects" }, ...projects.map((p) => ({ value: p.id, label: p.title }))]}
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

  const submitted = (summary?.evaluated ?? 0) + (summary?.pending ?? 0);

  return (
    <div className="min-w-0 space-y-4">
      <AssignmentPickerDialog
        open={picker !== null}
        onClose={() => setPicker(null)}
        items={pickerItems}
        loading={optionsLoading}
        onPick={(id) => void picked(id)}
        title="Choose project"
        searchLabel="Search projects"
        searchPlaceholder="Search project or batch"
        loadingText="Loading graded projects…"
        emptyTitle="No graded projects available"
        emptyNoResultsTitle="No matching projects"
        emptyHint="Only graded projects (with maximum marks set) in the current filters can be used."
        description={
          picker === "template"
            ? "Pick the project to download the marks template for."
            : "Pick the project to upload marks for. Only graded projects (with maximum marks) in the current filters are listed."
        }
      />

      <MarksUploadDialog
        open={uploadFor !== null}
        silent
        onClose={() => setUploadFor(null)}
        assignmentId={uploadFor ?? ""}
        source={uploadSource}
        hasEligibleTrainees
        onSaved={(saved) => {
          setTick((n) => n + 1);
          toast.success(`Marks saved for ${saved} trainee${saved === 1 ? "" : "s"}`);
        }}
        onMissing={() => setTick((n) => n + 1)}
      />

      {canEvaluate && actionsSlot
        ? createPortal(
        <div className="flex flex-wrap items-center justify-end gap-2">
        <Button type="button" variant="outline" className="h-9 rounded-[6px] px-3 text-[13px]" onClick={() => start("template")} disabled={downloadingTemplate}>
          <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />
          <span>Download template</span>
        </Button>
        <Button type="button" variant="outline" className="h-9 rounded-[6px] px-3 text-[13px]" onClick={() => start("upload")}>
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
          { label: "Submitted", value: submitted, icon: Upload, iconClass: "text-[#3B82F6]" },
          { label: "Awaiting evaluation", value: summary?.pending ?? 0, icon: ClipboardCheck, iconClass: "text-[#F59E0B]" },
          { label: "Evaluated", value: summary?.evaluated ?? 0, icon: CheckCircle2, iconClass: "text-[#10B981]" },
          { label: "Avg marks", value: summary?.avgMarks == null ? "—" : fmt(summary.avgMarks), icon: BarChart3, iconClass: "text-[#DE896A]" },
        ]}
      />

      <DataTable<Row>
        caption="Project submissions"
        columns={columns}
        rows={rows}
        rowKey={(r) => r.key}
        rowHeight={56}
        toolbar={toolbar}
        onRowClick={(r, event) => open(r, event)}
        loading={(loading || batchesState === "loading") && rows.length === 0}
        error={error}
        onRetry={() => (batchesState === "error" ? scope.retry() : setTick((n) => n + 1))}
        emptyTitle={hasFilters ? "No matching submissions" : scopeReady && institutions.length === 0 ? "No batches assigned" : "No project submissions yet"}
        emptyHint={
          hasFilters
            ? "Try adjusting your search or clearing the filters."
            : scopeReady && institutions.length === 0
              ? "You are not assigned to any batch yet. Ask your administrator to assign you."
              : "Assign a graded project to your batches; trainee submissions and marks appear here."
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
          <div className="flex items-center justify-end gap-1">
            {r.submissionId && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 rounded-[6px] text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#142B49]"
                    aria-label={`Download ${r.fileName ?? "submission"}`}
                    disabled={downloading === r.submissionId}
                    onClick={(event) => {
                      event.stopPropagation();
                      void download(r);
                    }}
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Download file</TooltipContent>
              </Tooltip>
            )}
            <Button asChild variant="ghost" size="sm" className="group h-[30px] rounded-[6px] px-2.5 text-[12.5px] font-medium text-[#8C4438] hover:bg-[#FDF3F0]">
              <a
                href={rowHref(r)}
                aria-label={r.submissionId ? `Open submission by ${r.traineeName ?? "trainee"}` : `Open marks register for ${r.projectTitle ?? "project"}`}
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
