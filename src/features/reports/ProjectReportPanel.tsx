"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Clock, FolderOpen, RefreshCw, SearchX, Timer, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { DropdownSelect } from "@/components/ui/Select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { DataTable, type Column } from "@/components/data/DataTable";
import { formatPercent } from "@/features/detail/columns";
import { downloadAuthenticatedFile } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { apiErrorMessage } from "@/lib/apiErrors";
import { isBatchCancelled } from "@/lib/batchStatus";
import { formatDateOnly } from "@/lib/dateOnly";
import {
  getProjectReport,
  projectReportExportPath,
  type ProjectCellStatus,
  type ProjectReport,
  type ProjectReportCell,
  type ProjectReportRow,
} from "@/services/api/projectsApi";
import {
  AcademicScopeFields,
  DownloadReportButton,
  ReportFilterCard,
  ReportFilterField,
  useAcademicBatchScope,
} from "./ReportFilterLayout";
import { ReportKpiStrip, type ReportKpiItem } from "./ReportKpiStrip";
import { readJson, shouldRestoreReports, writeJson } from "./reportsState";

const PANEL_STATE_KEY = "trainer.reports.projectPanel";

const STATUS_OPTIONS = [
  { value: "", label: "All" },
  { value: "SUBMITTED", label: "Submitted" },
  { value: "LATE", label: "Late" },
  { value: "PENDING", label: "Pending" },
  { value: "GRADED", label: "Graded" },
  { value: "NOT_GRADED", label: "Not graded" },
];

const CHIP_CLASS: Record<ProjectCellStatus, string> = {
  SUBMITTED: "bg-emerald-50 text-emerald-700",
  LATE: "bg-amber-50 text-amber-800",
  PENDING: "bg-slate-100 text-[#64748B]",
};
const CHIP_LABEL: Record<ProjectCellStatus, string> = { SUBMITTED: "Submitted", LATE: "Late", PENDING: "Not submitted" };

const centeredHeader = "[&_.ag-header-cell-label]:justify-center";
const gridContainerClass = "[&_.ag-header-cell-text]:text-[13px] [&_.ag-header-cell-text]:font-medium";

function Chip({ status, children }: { status: ProjectCellStatus; children?: React.ReactNode }) {
  return (
    <span className={`inline-flex h-[22px] w-fit items-center whitespace-nowrap rounded-[6px] px-2 text-[11.5px] font-medium leading-4 ${CHIP_CLASS[status]}`}>
      {children ?? CHIP_LABEL[status]}
    </span>
  );
}

/** One trainee x project cell: the mark when graded, otherwise the submission chip with its date. */
function Cell({ cell, onOpen }: { cell: ProjectReportCell; onOpen: (submissionId: string) => void }) {
  if (cell.status === "PENDING" || !cell.submissionId) return <Chip status="PENDING" />;
  const label =
    cell.marks !== null
      ? `${cell.marks}${cell.maxMarks ? ` / ${cell.maxMarks}` : ""}`
      : null;
  const date = cell.submittedAt ? formatDateOnly(cell.submittedAt) : "";
  return (
    <button
      type="button"
      onClick={() => onOpen(cell.submissionId!)}
      aria-label={`Open submission${label ? `, marks ${label}` : `, ${CHIP_LABEL[cell.status].toLowerCase()} ${date}`}`}
      className="flex min-h-8 max-w-full items-center justify-center gap-1.5 rounded-[6px] px-1 hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
    >
      {label ? (
        <>
          <span className="text-[13px] font-medium tabular-nums text-[#142B49]">{label}</span>
          {cell.status === "LATE" && <Chip status="LATE" />}
        </>
      ) : (
        <Chip status={cell.status}>
          {CHIP_LABEL[cell.status]} {date}
        </Chip>
      )}
    </button>
  );
}

export function ProjectReportPanel({
  batches,
  batchesLoaded,
  batchesError = "",
  onRetryBatches,
  refreshKey,
  onOpenSubmission,
}: {
  batches: Row[];
  batchesLoaded: boolean;
  batchesError?: string;
  onRetryBatches?: () => void;
  refreshKey: number;
  /** Opens the existing project viewer for a submission. */
  onOpenSubmission: (submissionId: string) => void;
}) {
  const [institutionId, setInstitutionId] = useState("");
  const [courseId, setCourseId] = useState("");
  const [batchId, setBatchId] = useState("");
  const [assignmentId, setAssignmentId] = useState("");
  const [status, setStatus] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [term, setTerm] = useState("");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [tick, setTick] = useState(0);
  const [restored, setRestored] = useState(false);

  // Filters survive a visit to the project viewer (same mechanism as the Quiz tab).
  useEffect(() => {
    if (shouldRestoreReports()) {
      const saved = readJson<{ institutionId?: string; courseId?: string; batchId?: string; assignmentId?: string; status?: string; search?: string }>(PANEL_STATE_KEY);
      if (saved) {
        setInstitutionId(saved.institutionId ?? "");
        setCourseId(saved.courseId ?? "");
        setBatchId(saved.batchId ?? "");
        setAssignmentId(saved.assignmentId ?? "");
        setStatus(saved.status ?? "");
        setSearchInput(saved.search ?? "");
        setTerm((saved.search ?? "").trim());
      }
    }
    setRestored(true);
  }, []);

  useEffect(() => {
    if (!restored) return;
    writeJson(PANEL_STATE_KEY, { institutionId, courseId, batchId, assignmentId, status, search: searchInput });
  }, [restored, institutionId, courseId, batchId, assignmentId, status, searchInput]);

  useEffect(() => {
    const id = window.setTimeout(() => setTerm(searchInput.trim()), 400);
    return () => window.clearTimeout(id);
  }, [searchInput]);

  const filterNonCancelled = useCallback((b: { status: string }) => !isBatchCancelled(b), []);
  const scope = useAcademicBatchScope({ batches, filterBatch: filterNonCancelled, institutionId, courseId, batchId });
  const { eligible, institutions, institutionEff, courses, courseEff, scopedBatches, batchEff } = scope;

  const [state, setState] = useState<{
    batchId: string;
    data: ProjectReport | null;
    projects: ProjectReport["projects"];
    error: string;
    loading: boolean;
  }>({ batchId: "", data: null, projects: [], error: "", loading: false });

  const projectsKnown = state.batchId === batchEff;
  const projectEff = projectsKnown && state.projects.some((p) => p.id === assignmentId) ? assignmentId : "";

  useEffect(() => setPage(1), [batchEff, projectEff, status, term, size]);

  useEffect(() => {
    if (!batchEff) return;
    const controller = new AbortController();
    setState((s) => ({
      ...s,
      loading: true,
      error: "",
      ...(s.batchId === batchEff ? {} : { data: null, projects: [], batchId: batchEff }),
    }));
    getProjectReport(batchEff, { assignmentId: projectEff, status, search: term, page, limit: size }, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setState({ batchId: batchEff, data, projects: data.projects, error: "", loading: false });
      })
      .catch((cause) => {
        if (!controller.signal.aborted) {
          setState((s) => ({ ...s, data: null, error: apiErrorMessage(cause, "The project report could not be loaded."), loading: false }));
        }
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batchEff, projectEff, status, term, page, size, tick, refreshKey]);

  const data = projectsKnown ? state.data : null;
  const loading = Boolean(batchEff) && state.loading;
  const hasGraded = (data?.summary.gradedProjects ?? 0) > 0;

  const [downloading, setDownloading] = useState(false);
  const lock = useRef(false);
  const canDownload = Boolean(institutionEff && courseEff && batchEff && data && state.projects.length > 0);
  const download = useCallback(async () => {
    if (!canDownload || lock.current) return;
    lock.current = true;
    setDownloading(true);
    try {
      await downloadAuthenticatedFile(projectReportExportPath(batchEff, projectEff || undefined), "Project_Report.xlsx");
      toast.success("Project report downloaded");
    } catch (cause) {
      toast.error("The project report could not be generated", { description: apiErrorMessage(cause) });
    } finally {
      lock.current = false;
      setDownloading(false);
    }
  }, [canDownload, batchEff, projectEff]);

  const summary = data?.summary;
  const kpis: ReportKpiItem[] = summary
    ? [
        { label: "Trainee-project assignments", value: summary.traineeProjectPairs, icon: Users, iconClass: "text-[#DE896A]" },
        { label: "Submitted", value: summary.submitted, icon: CheckCircle2, iconClass: "text-[#10B981]" },
        { label: "Late", value: summary.late, icon: Timer, iconClass: "text-[#F59E0B]" },
        { label: "Pending", value: summary.pending, icon: Clock, iconClass: "text-[#64748B]" },
        ...(summary.gradedProjects > 0 ? [{ label: "Graded", value: summary.evaluated, icon: FolderOpen, iconClass: "text-[#6366F1]" }] : []),
      ]
    : [];

  const columns: Column<ProjectReportRow>[] = useMemo(() => {
    const projects = data?.projects ? (data.selectedProject ? [data.selectedProject] : state.projects) : state.projects;
    const fill = projects.length === 0;
    return [
      {
        key: "registrationNumber",
        header: "Reg. no.",
        ...(fill ? { minWidth: 110, flex: 20 } : { pinned: "left" as const, width: 124 }),
        tooltipValue: (r) => r.registrationNumber || undefined,
        cell: (r) => <span className="truncate text-[12.5px] tabular-nums text-[#64748B]">{r.registrationNumber || "—"}</span>,
      },
      {
        key: "traineeName",
        header: "Trainee name",
        ...(fill ? { minWidth: 160, flex: 40 } : { pinned: "left" as const, width: 184 }),
        tooltipValue: (r) => r.name,
        cell: (r) => <span className="truncate text-[13px] font-medium text-[#142B49]">{r.name}</span>,
      },
      ...projects.map(
        (p, i): Column<ProjectReportRow> => ({
          key: `prj-${p.id}`,
          header: p.maxMarks ? `${p.title} (max ${p.maxMarks})` : p.title,
          align: "center",
          headerClass: centeredHeader,
          minWidth: 170,
          flex: 1,
          cell: (r) => (r.cells[i] ? <Cell cell={r.cells[i]} onOpen={onOpenSubmission} /> : <span>—</span>),
        })
      ),
      {
        key: "submitted",
        header: "Submitted",
        align: "center",
        headerClass: centeredHeader,
        minWidth: 96,
        flex: fill ? 20 : 0.55,
        cell: (r) => (
          <span className="text-[13px] tabular-nums">
            {r.submitted + r.late} / {r.cells.length}
          </span>
        ),
      },
      {
        key: "pending",
        header: "Pending",
        align: "center",
        headerClass: centeredHeader,
        minWidth: 82,
        flex: fill ? 20 : 0.45,
        cell: (r) => <span className="text-[13px] tabular-nums">{r.pending}</span>,
      },
      ...(hasGraded
        ? [
            {
              key: "totalMarks",
              header: "Total marks",
              align: "center" as const,
              headerClass: centeredHeader,
              minWidth: 110,
              flex: 0.6,
              cell: (r: ProjectReportRow) => (
                <span className="text-[13px] tabular-nums">{r.totalMarks === null ? "—" : `${r.totalMarks} / ${r.totalMax ?? 0}`}</span>
              ),
            } satisfies Column<ProjectReportRow>,
          ]
        : []),
      {
        key: "completion",
        header: "Completion",
        align: "center",
        headerClass: centeredHeader,
        minWidth: 100,
        flex: fill ? 20 : 0.55,
        cell: (r) => <span className="text-[13px] tabular-nums">{r.completionPct === null ? "—" : formatPercent(r.completionPct) || "—"}</span>,
      },
    ];
  }, [data, state.projects, hasGraded, onOpenSubmission]);

  const hasFilters = Boolean(term || status);
  const noProjects = Boolean(data) && state.projects.length === 0;
  const empty = batchesError
    ? { title: "Batches could not be loaded", hint: batchesError }
    : !batchesLoaded
    ? { title: "Loading batches...", hint: "Fetching your assigned batches." }
    : eligible.length === 0
    ? { title: "No eligible batches", hint: "Project reports appear once you are assigned to an active, planned, or completed batch." }
    : noProjects
    ? { title: "No projects assigned to this batch yet.", hint: "" }
    : hasFilters
    ? { title: "Nothing matches your filters", hint: "Try adjusting your search or clearing the status filter." }
    : { title: "No trainees found", hint: "Trainees appear here once enrolled in this batch." };

  const toolbar = (
    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 flex-1 sm:max-w-[320px]">
        <label htmlFor="prj-report-search" className="sr-only">
          Search trainee or registration no.
        </label>
        <Input
          id="prj-report-search"
          type="search"
          placeholder="Search trainee or registration no."
          className="h-9 rounded-[6px] text-[14px] max-sm:min-h-11"
          disabled={!batchEff}
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
        />
      </div>
      <div className="flex items-center gap-2">
        {hasFilters && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-9 rounded-[6px] text-[14px] max-sm:min-h-11"
            onClick={() => {
              setSearchInput("");
              setTerm("");
              setStatus("");
            }}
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
              onClick={() => setTick((n) => n + 1)}
              disabled={!batchEff || loading}
              aria-label="Refresh project report"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin text-[#DE896A] motion-reduce:animate-none" : "text-[#475569]"}`} aria-hidden="true" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Refresh project report</TooltipContent>
        </Tooltip>
      </div>
    </div>
  );

  return (
    <div className="space-y-3.5">
      <ReportFilterCard
        ariaLabel="Project report selection"
        hint="Counts reflect trainee-project pairs across the batch."
        tooltip="Projects are the ones you assigned to the batch. Search and status narrow the table only; the Excel export always contains the full batch roster."
        actionNote={
          batchesError && onRetryBatches ? (
            <button type="button" className="font-medium text-[#8C4438] underline" onClick={onRetryBatches}>
              Retry loading batches
            </button>
          ) : undefined
        }
      >
        <div className="flex flex-1 flex-wrap items-end gap-3">
          <AcademicScopeFields
            idPrefix="prj-rep"
            batchesLoaded={batchesLoaded}
            emptyInstitutionPlaceholder={scope.allBatches.length === 0 ? "No batches assigned" : "No eligible batches"}
            institutionValue={institutionEff}
            institutions={institutions}
            onInstitutionChange={(val) => {
              setInstitutionId(val);
              setCourseId("");
              setBatchId("");
              setAssignmentId("");
            }}
            courseValue={courseEff}
            courses={courses}
            onCourseChange={(val) => {
              setCourseId(val);
              setBatchId("");
              setAssignmentId("");
            }}
            batchValue={batchEff}
            batches={scopedBatches}
            onBatchChange={(val) => {
              setBatchId(val);
              setAssignmentId("");
            }}
          />

          <ReportFilterField htmlFor="prj-rep-project" label="Project" className="w-full sm:w-[calc(50%-6px)] lg:min-w-[155px] lg:flex-1">
            <DropdownSelect
              id="prj-rep-project"
              className="h-9 rounded-[6px] text-[14px] max-sm:min-h-11"
              disabled={!batchEff || state.projects.length === 0}
              value={projectEff}
              onValueChange={setAssignmentId}
              placeholder="All projects"
              options={[
                { value: "", label: "All projects" },
                ...state.projects.map((p) => ({ value: p.id, label: p.title, description: p.maxMarks ? `${p.maxMarks} marks` : undefined })),
              ]}
            />
          </ReportFilterField>

          <ReportFilterField htmlFor="prj-rep-status" label="Submission status" className="w-full sm:w-[calc(50%-6px)] lg:min-w-[140px] lg:flex-[0.9]">
            <DropdownSelect
              id="prj-rep-status"
              className="h-9 rounded-[6px] text-[14px] max-sm:min-h-11"
              disabled={!batchEff}
              value={status}
              onValueChange={setStatus}
              placeholder="All"
              options={STATUS_OPTIONS}
            />
          </ReportFilterField>

          <DownloadReportButton busy={downloading} disabled={!canDownload} onClick={download} />
        </div>
      </ReportFilterCard>

      <ReportKpiStrip loading={Boolean(batchEff) && loading && !data} items={batchEff && (data || loading) ? kpis : []} />

      <DataTable<ProjectReportRow>
        caption="Project report"
        columns={columns}
        rows={batchEff && data ? data.rows : []}
        rowKey={(r) => r.traineeId}
        rowHeight={46}
        toolbar={toolbar}
        loading={loading && !data}
        error={state.error}
        onRetry={() => setTick((n) => n + 1)}
        emptyTitle={empty.title}
        emptyHint={empty.hint}
        emptyIcon={hasFilters ? SearchX : FolderOpen}
        emptyAction={
          noProjects && !hasFilters ? (
            <Button asChild variant="outline" size="sm">
              <Link href="/trainer/projects">Projects → Assign project</Link>
            </Button>
          ) : undefined
        }
        page={data?.pagination.page ?? 1}
        totalPages={data?.pagination.totalPages ?? 1}
        totalRecords={data?.pagination.totalRecords ?? 0}
        onPage={setPage}
        pageSize={size}
        onPageSize={setSize}
        containerClassName={gridContainerClass}
      />
    </div>
  );
}
