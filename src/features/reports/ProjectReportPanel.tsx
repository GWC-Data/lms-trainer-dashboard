"use client";

import { useCallback, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Clock, FolderOpen, SearchX, Timer, Users } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { DropdownSelect } from "@/components/ui/Select";
import { DataTable, type Column } from "@/components/data/DataTable";
import { formatPercent } from "@/features/detail/columns";
import { formatDateOnly } from "@/lib/dateOnly";
import {
  projectExportPath,
  type ProjectCellStatus,
  type ProjectReportCell,
  type ProjectReportRow,
  type ProjectReportSummary,
} from "@/services/pages/reports";
import {
  AcademicScopeFields,
  DownloadReportButton,
  ReportFilterCard,
  ReportFilterField,
  ReportTableToolbar,
  RetryBatchesNote,
  useReportDownload,
  useReportPage,
} from "./ReportFilterLayout";
import { ReportKpiStrip, type ReportKpiItem } from "./ReportKpiStrip";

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

export function ProjectReportPanel() {
  const router = useRouter();
  const report = useReportPage<ProjectReportRow, ProjectReportSummary>("projects", {
    prefix: "prj.",
    filterKeys: ["projectId", "status"],
    resetKeys: ["projectId"],
  });
  const { query, summary: data, batchEff, institutionEff, courseEff } = report;
  const projects = useMemo(() => data?.projects ?? [], [data]);
  const projectPick = query.filters.projectId ?? "";
  const projectEff = projects.some((p) => p.id === projectPick) ? projectPick : "";
  const selectedProject = projects.find((p) => p.id === data?.selectedProjectId);
  const loading = Boolean(batchEff) && report.loading;
  const hasGraded = (data?.gradedProjects ?? 0) > 0;
  const download = useReportDownload("Project report");
  const canDownload = Boolean(institutionEff && courseEff && batchEff && data && projects.length > 0);
  const onOpenSubmission = useCallback(
    (submissionId: string) => router.push(`/trainer/projects/${encodeURIComponent(submissionId)}`),
    [router]
  );

  const kpis: ReportKpiItem[] = data
    ? [
        { label: "Trainee-project assignments", value: data.traineeProjectPairs, icon: Users, iconClass: "text-[#DE896A]" },
        { label: "Submitted", value: data.submitted, icon: CheckCircle2, iconClass: "text-[#10B981]" },
        { label: "Late", value: data.late, icon: Timer, iconClass: "text-[#F59E0B]" },
        { label: "Pending", value: data.pending, icon: Clock, iconClass: "text-[#64748B]" },
        ...(data.gradedProjects > 0 ? [{ label: "Graded", value: data.evaluated, icon: FolderOpen, iconClass: "text-[#6366F1]" }] : []),
      ]
    : [];

  const columns: Column<ProjectReportRow>[] = useMemo(() => {
    const shown = selectedProject ? [selectedProject] : projects;
    const fill = shown.length === 0;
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
      ...shown.map(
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
  }, [projects, selectedProject, hasGraded, onOpenSubmission]);

  const hasFilters = report.hasFilters;
  const noProjects = Boolean(data) && projects.length === 0;
  const empty = report.batchesError
    ? { title: "Batches could not be loaded", hint: report.batchesError }
    : !report.batchesLoaded
    ? { title: "Loading batches...", hint: "Fetching your assigned batches." }
    : report.eligible.length === 0
    ? { title: "No eligible batches", hint: "Project reports appear once you are assigned to an active, planned, or completed batch." }
    : noProjects
    ? { title: "No projects assigned to this batch yet.", hint: "" }
    : hasFilters
    ? { title: "Nothing matches your filters", hint: "Try adjusting your search or clearing the status filter." }
    : { title: "No trainees found", hint: "Trainees appear here once enrolled in this batch." };

  const toolbar = (
    <ReportTableToolbar
      id="prj-report-search"
      placeholder="Search trainee or registration no."
      search={query.searchInput}
      onSearch={query.setSearchInput}
      disabled={!batchEff}
      loading={loading}
      onRefresh={report.retry}
      caption="project report"
      onClear={hasFilters ? report.clearFilters : undefined}
    />
  );

  return (
    <div className="space-y-3.5">
      <ReportFilterCard
        ariaLabel="Project report selection"
        hint="Counts reflect trainee-project pairs across the batch."
        tooltip="Projects are the ones you assigned to the batch. Search and status narrow the table only; the Excel export always contains the full batch roster."
        actionNote={<RetryBatchesNote report={report} />}
      >
        <div className="flex flex-1 flex-wrap items-end gap-3">
          <AcademicScopeFields
            report={report}
            idPrefix="prj-rep"
            emptyInstitutionPlaceholder={report.allBatches.length === 0 ? "No batches assigned" : "No eligible batches"}
          />

          <ReportFilterField htmlFor="prj-rep-project" label="Project" className="w-full sm:w-[calc(50%-6px)] lg:min-w-[155px] lg:flex-1">
            <DropdownSelect
              id="prj-rep-project"
              className="h-9 rounded-[6px] text-[14px] max-sm:min-h-11"
              disabled={!batchEff || projects.length === 0}
              value={projectEff}
              onValueChange={(val) => query.setFilter("projectId", val)}
              placeholder="All projects"
              options={[
                { value: "", label: "All projects" },
                ...projects.map((p) => ({ value: p.id, label: p.title, description: p.maxMarks ? `${p.maxMarks} marks` : undefined })),
              ]}
            />
          </ReportFilterField>

          <ReportFilterField htmlFor="prj-rep-status" label="Submission status" className="w-full sm:w-[calc(50%-6px)] lg:min-w-[140px] lg:flex-[0.9]">
            <DropdownSelect
              id="prj-rep-status"
              className="h-9 rounded-[6px] text-[14px] max-sm:min-h-11"
              disabled={!batchEff}
              value={report.status}
              onValueChange={report.setStatus}
              placeholder="All"
              options={STATUS_OPTIONS}
            />
          </ReportFilterField>

          <DownloadReportButton
            busy={download.busy}
            disabled={!canDownload}
            onClick={() => download.run(projectExportPath(batchEff, projectEff || undefined), "Project_Report.xlsx")}
          />
        </div>
      </ReportFilterCard>

      <ReportKpiStrip loading={Boolean(batchEff) && loading && !data} items={batchEff && (data || loading) ? kpis : []} />

      <DataTable<ProjectReportRow>
        caption="Project report"
        columns={columns}
        rows={batchEff ? report.rows : []}
        rowKey={(r) => r.traineeId}
        rowHeight={46}
        toolbar={toolbar}
        loading={loading && !data}
        error={report.error}
        onRetry={report.retry}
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
        page={query.page}
        totalPages={Math.max(1, query.meta.totalPages)}
        totalRecords={query.meta.totalRecords}
        onPage={query.setPage}
        pageSize={query.limit}
        onPageSize={query.setLimit}
        containerClassName={gridContainerClass}
      />
    </div>
  );
}
