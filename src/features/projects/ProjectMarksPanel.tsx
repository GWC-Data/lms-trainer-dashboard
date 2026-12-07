"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, BarChart3, CheckCircle2, ClipboardCheck, Download, FileSpreadsheet, RefreshCw, SearchX } from "lucide-react";
import { toast } from "sonner";
import { DataTable, type Column } from "@/components/data/DataTable";
import { StatusBadge } from "@/components/data/StatusBadge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { DropdownSelect } from "@/components/ui/Select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { AssignmentPickerDialog } from "@/features/assignments/AssignmentPickerDialog";
import { MarksUploadDialog, type MarksSource } from "@/features/assignments/MarksUploadDialog";
import { ReportKpiStrip } from "@/features/reports/ReportKpiStrip";
import { downloadAuthenticatedFile } from "@/features/workspace/api";
import { apiErrorMessage } from "@/lib/apiErrors";
import { waitForBodyPointerEvents } from "@/lib/confirmDiscard";
import { onDataChanged } from "@/lib/dataEvents";
import { useUrlParams } from "@/lib/useUrlParams";
import {
  listProjectAssignments,
  listProjectMarks,
  previewProjectMarks,
  projectMarksTemplatePath,
  saveProjectMarks,
  type ProjectAssignment,
  type ProjectMarkRow,
  type ProjectMarksSummary,
} from "@/services/api/projectsApi";
import { useAppSelector } from "@/store/hooks";
import { DateTimeCell } from "./DateTimeCell";
import { formatSubmittedAt } from "./format";
import { ScopeFilters } from "./ScopeFilters";
import { ALL, useBatchScope } from "./useBatchScope";

const STATUS_OPTIONS = [
  { value: ALL, label: "All statuses" },
  { value: "EVALUATED", label: "Evaluated" },
  { value: "PENDING", label: "Pending" },
  { value: "NOT_SUBMITTED", label: "Not submitted" },
];

const marksHref = (r: ProjectMarkRow) => `/trainer/projects/assignments/${encodeURIComponent(r.projectAssignmentId)}#marks`;
const rowKey = (r: ProjectMarkRow) => `${r.projectAssignmentId}:${r.enrollmentId}`;
const fmt = (n: number) => String(Math.round(n * 100) / 100);

/**
 * Projects -> Marks: cross-project trainee marks table across all graded project assignments in scope.
 * Mirrors Assignments -> Marks with KPIs (Evaluated / Pending / Avg marks), filters, template/Excel upload, and row navigation to #marks.
 */
export function ProjectMarksPanel() {
  const router = useRouter();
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
  const [size, setSize] = useState(10);
  const [pageState, setPageState] = useState({ key: "", page: 1 });
  const [tick, setTick] = useState(0);

  const [rows, setRows] = useState<ProjectMarkRow[]>([]);
  const [summary, setSummary] = useState<ProjectMarksSummary | null>(null);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, totalRecords: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const trimmed = searchInput.trim();
    const resolved = trimmed.length >= 2 ? trimmed : "";
    const id = window.setTimeout(() => setTerm(resolved), 350);
    return () => window.clearTimeout(id);
  }, [searchInput]);

  useEffect(() => onDataChanged(() => setTick((n) => n + 1), "/project-assignments"), []);
  useEffect(() => onDataChanged(() => setTick((n) => n + 1), "/projects"), []);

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
        if (!cancelled) setProjects(result.rows.filter((p) => p.maxMarks !== null && p.maxMarks !== undefined));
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

  const pickerItems = useMemo(
    () =>
      projects.map((p) => ({
        id: p.id,
        title: p.title,
        batchName: p.batches.map((b) => b.name).join(", ") || "Assigned batches",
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
      tab: "marks",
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
    listProjectMarks(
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
    )
      .then((result) => {
        if (controller.signal.aborted) return;
        setRows(result.rows);
        setPagination(result.pagination);
        if (result.summary) setSummary(result.summary);
      })
      .catch((cause) => {
        if (!controller.signal.aborted) setError(apiErrorMessage(cause, "Project marks could not be loaded."));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [batchesState, batchesError, effectiveInstitution, effectiveCourse, effectiveBatch, effectiveProject, status, term, page, size, tick]);

  const hasFilters = Boolean(effectiveCourse || effectiveBatch || effectiveProject || status || term || (institutions.length > 1 && effectiveInstitution));
  const clearFilters = () => {
    scope.clear();
    setProjectId(ALL);
    setStatus(ALL);
    setSearchInput("");
    setTerm("");
  };
  const scopeReady = batchesState === "ready";
  const selectedProject = effectiveProject ? projects.find((p) => p.id === effectiveProject) : undefined;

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

  const open = (r: ProjectMarkRow, event?: MouseEvent | KeyboardEvent) => {
    if (event && (event.ctrlKey || event.metaKey)) window.open(marksHref(r), "_blank", "noopener");
    else router.push(marksHref(r));
  };

  const columns: Column<ProjectMarkRow>[] = [
    {
      key: "traineeName",
      header: "Trainee",
      minWidth: 165,
      flex: 1.25,
      tooltipValue: (r) => [r.traineeName, r.registrationNumber].filter(Boolean).join(" · "),
      cell: (r) => (
        <div className="min-w-0 leading-tight">
          <p className="truncate text-[13px] font-medium text-[#142B49]">{r.traineeName || "—"}</p>
          {r.registrationNumber && <p className="mt-[3px] truncate text-[12px] tabular-nums text-[#64748B]">{r.registrationNumber}</p>}
        </div>
      ),
    },
    {
      key: "projectTitle",
      header: "Project",
      minWidth: 165,
      flex: 1.35,
      tooltipValue: (r) => r.projectTitle,
      cell: (r) => (
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="min-w-0 truncate text-[13px] font-medium text-[#142B49]">{r.projectTitle}</span>
          {r.isLate && <StatusBadge status="LATE" />}
        </div>
      ),
    },
    {
      key: "courseName",
      header: "Course & batch",
      minWidth: 165,
      flex: 1.3,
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
      minWidth: 104,
      maxWidth: 128,
      cell: (r) => (
        <span className="text-[13px] tabular-nums text-[#142B49]">{r.marks == null ? `— / ${fmt(r.maxMarks)}` : `${fmt(r.marks)} / ${fmt(r.maxMarks)}`}</span>
      ),
    },
    {
      key: "remarks",
      header: "Remarks",
      minWidth: 145,
      flex: 1.05,
      tooltipValue: (r) => r.remarks ?? "",
      cell: (r) => <span className="block truncate text-[13px] text-[#64748B]">{r.remarks || "—"}</span>,
    },
    {
      key: "status",
      header: "Status",
      align: "center",
      headerClass: "[&_.ag-header-cell-label]:justify-center",
      minWidth: 118,
      maxWidth: 138,
      cell: (r) => <StatusBadge status={r.status} />,
    },
    {
      key: "evaluatedAt",
      header: "Updated on",
      minWidth: 124,
      flex: 0.85,
      tooltipValue: (r) => (r.evaluatedAt ? formatSubmittedAt(r.evaluatedAt) : ""),
      cell: (r) => <DateTimeCell value={r.evaluatedAt} />,
    },
  ];

  const toolbar = (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2 sm:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,1fr)_auto] lg:flex lg:items-center lg:gap-2.5">
      <div className="col-span-3 min-w-0 sm:col-span-4 lg:w-[215px] lg:shrink-0 xl:w-[250px]">
        <label htmlFor="pm-search" className="sr-only">
          Search marks
        </label>
        <Input
          id="pm-search"
          type="search"
          placeholder="Search trainee or reg. no."
          className="h-9 rounded-[6px] text-[13px]"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
        />
      </div>

      <ScopeFilters scope={scope} />

      <div className="col-span-2 min-w-0 sm:col-span-2 lg:flex-[1.1]">
        <DropdownSelect
          aria-label="Project filter"
          className="h-9 rounded-[6px] text-[13px]"
          value={effectiveProject}
          onValueChange={setProjectId}
          placeholder="All projects"
          options={[{ value: ALL, label: "All projects" }, ...projects.map((p) => ({ value: p.id, label: p.title }))]}
        />
      </div>

      <div className="col-span-1 min-w-0 sm:col-span-1 lg:flex-[0.8]">
        <DropdownSelect aria-label="Status filter" className="h-9 rounded-[6px] text-[13px]" value={status} onValueChange={setStatus} placeholder="All statuses" options={STATUS_OPTIONS} />
      </div>

      <div className="flex items-center justify-self-end gap-2 lg:shrink-0">
        {canEvaluate && (
          <>
            <Button
              type="button"
              variant="outline"
              className="h-9 rounded-[6px] px-3 text-[13px]"
              onClick={() => start("template")}
              disabled={downloadingTemplate}
            >
              <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />
              <span className="max-sm:sr-only">Download template</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-9 rounded-[6px] px-3 text-[13px]"
              onClick={() => start("upload")}
            >
              <FileSpreadsheet className="mr-1.5 h-4 w-4" aria-hidden="true" />
              <span className="max-sm:sr-only">Upload marks</span>
            </Button>
          </>
        )}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-9 w-9 shrink-0 rounded-[6px]"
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
  );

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

      <ReportKpiStrip
        className="sm:gap-4"
        loading={loading && !summary}
        items={[
          { label: "Evaluated", value: summary?.evaluated ?? 0, icon: CheckCircle2, iconClass: "text-[#10B981]" },
          { label: "Pending", value: summary?.pending ?? 0, icon: ClipboardCheck, iconClass: "text-[#F59E0B]" },
          { label: "Avg marks", value: summary?.avgMarks == null ? "—" : fmt(summary.avgMarks), icon: BarChart3, iconClass: "text-[#DE896A]" },
        ]}
      />

      <DataTable<ProjectMarkRow>
        caption="Project marks"
        columns={columns}
        rows={rows}
        rowKey={rowKey}
        rowHeight={56}
        toolbar={toolbar}
        onRowClick={(r, event) => open(r, event)}
        loading={(loading || batchesState === "loading") && rows.length === 0}
        error={error}
        onRetry={() => (batchesState === "error" ? scope.retry() : setTick((n) => n + 1))}
        emptyTitle={hasFilters ? "No matching marks" : scopeReady && institutions.length === 0 ? "No batches assigned" : "No project marks yet"}
        emptyHint={
          hasFilters
            ? "Try adjusting your search or clearing the filters."
            : scopeReady && institutions.length === 0
              ? "You are not assigned to any batch yet. Ask your administrator to assign you."
              : "Assign a graded project (with maximum marks) to record marks once trainees submit."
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
                aria-label={`Open marks register for ${r.projectTitle}`}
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
    </div>
  );
}
