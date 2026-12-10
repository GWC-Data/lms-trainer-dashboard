"use client";

import { useMemo } from "react";
import { CheckCircle2, ClipboardCheck, Clock, Percent, SearchX, Users } from "lucide-react";
import { DropdownSelect } from "@/components/ui/Select";
import { DataTable, type Column } from "@/components/data/DataTable";
import { formatPercent } from "@/features/detail/columns";
import { formatDateOnly } from "@/lib/dateOnly";
import {
  assignmentExportPath,
  type AssignmentReportCell,
  type AssignmentReportRow,
  type AssignmentReportSummary,
  type AssignmentState,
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

const STATE_LABEL: Record<AssignmentState, string> = {
  EVALUATED: "Evaluated",
  PENDING: "Pending evaluation",
};
const STATE_CLASS: Record<AssignmentState, string> = {
  EVALUATED: "bg-emerald-50 text-emerald-700",
  PENDING: "bg-orange-50 text-orange-700",
};
const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "EVALUATED", label: "Evaluated" },
  { value: "PENDING", label: "Pending evaluation" },
];

const centeredHeader = "[&_.ag-header-cell-label]:justify-center";
const gridContainerClass = "[&_.ag-header-cell-text]:text-[13px] [&_.ag-header-cell-text]:font-medium";

function Pill({ state }: { state: AssignmentState }) {
  return (
    <span
      className={`inline-flex h-[22px] w-fit items-center whitespace-nowrap rounded-[6px] px-2 text-[11.5px] font-medium leading-4 ${STATE_CLASS[state]}`}
    >
      {STATE_LABEL[state]}
    </span>
  );
}

const marksText = (c: AssignmentReportCell) =>
  c.state === "EVALUATED" && c.obtainedMarks !== null
    ? `${c.obtainedMarks} / ${c.maxMarks}`
    : "—";

export function AssignmentReportPanel() {
  const report = useReportPage<AssignmentReportRow, AssignmentReportSummary>("assignments", {
    prefix: "asg.",
    filterKeys: ["assignmentId", "status"],
    resetKeys: ["assignmentId"],
  });
  const { query, summary: data, batchEff, institutionEff, courseEff } = report;
  const assignments = useMemo(() => data?.assignments ?? [], [data]);
  const assignmentPick = query.filters.assignmentId ?? "";
  const assignmentEff = assignments.some((a) => a.id === assignmentPick) ? assignmentPick : "";
  const selectedAssignment = assignments.find((a) => a.id === data?.selectedAssignmentId);
  const single = Boolean(selectedAssignment);
  const loading = Boolean(batchEff) && report.loading;
  const download = useReportDownload("Assignment report");
  const canDownload = Boolean(institutionEff && courseEff && batchEff && data && assignments.length > 0);

  const kpis: ReportKpiItem[] = data
    ? [
        {
          label: single ? "Eligible trainees" : "Trainee-assignment pairs",
          value: data.total,
          icon: Users,
          iconClass: "text-[#DE896A]",
        },
        {
          label: single ? "Evaluated trainees" : "Evaluated",
          value: data.evaluated,
          icon: CheckCircle2,
          iconClass: "text-[#10B981]",
        },
        {
          label: "Pending evaluation",
          value: data.pending,
          icon: Clock,
          iconClass: "text-[#F59E0B]",
        },
        {
          label: "Average score",
          value: data.averagePercentage === null ? "—" : formatPercent(data.averagePercentage) || "—",
          icon: Percent,
          iconClass: "text-[#6366F1]",
        },
      ]
    : [];

  const columns: Column<AssignmentReportRow>[] = useMemo(() => {
    const fill = !selectedAssignment && assignments.length === 0;
    const pinnedReg: Column<AssignmentReportRow> = {
      key: "registrationNumber",
      header: "Reg. no.",
      ...(fill ? { minWidth: 110, flex: 20 } : { pinned: "left" as const, width: 124 }),
      tooltipValue: (r) => r.registrationNumber || undefined,
      cell: (r) => (
        <span className="truncate text-[12.5px] tabular-nums text-[#64748B]">
          {r.registrationNumber || "—"}
        </span>
      ),
    };
    const pinnedName: Column<AssignmentReportRow> = {
      key: "traineeName",
      header: "Trainee name",
      ...(fill ? { minWidth: 160, flex: 40 } : { pinned: "left" as const, width: 184 }),
      tooltipValue: (r) => r.name,
      cell: (r) => (
        <span className="truncate text-[13px] font-medium text-[#142B49]">{r.name}</span>
      ),
    };

    const selected = selectedAssignment;
    if (selected) {
      return [
        pinnedReg,
        pinnedName,
        {
          key: "max",
          header: "Max marks",
          align: "center",
          headerClass: centeredHeader,
          minWidth: 92,
          maxWidth: 108,
          flex: 0.5,
          cell: () => <span className="text-[13px] tabular-nums">{selected.maxMarks}</span>,
        },
        {
          key: "marks",
          header: "Marks",
          align: "center",
          headerClass: centeredHeader,
          minWidth: 84,
          maxWidth: 100,
          flex: 0.5,
          cell: (r) => (
            <span className="text-[13px] tabular-nums">
              {r.cells[0].obtainedMarks === null ? "—" : r.cells[0].obtainedMarks}
            </span>
          ),
        },
        {
          key: "percentage",
          header: "Score",
          align: "center",
          headerClass: centeredHeader,
          minWidth: 80,
          maxWidth: 94,
          flex: 0.5,
          cell: (r) => (
            <span className="text-[13px] tabular-nums">
              {r.cells[0].percentage == null ? "—" : formatPercent(r.cells[0].percentage) || "—"}
            </span>
          ),
        },
        {
          key: "status",
          header: "Status",
          align: "center",
          headerClass: centeredHeader,
          minWidth: 136,
          maxWidth: 154,
          flex: 0.75,
          cell: (r) => <Pill state={r.cells[0].state} />,
        },
        {
          key: "evaluatedAt",
          header: "Evaluated on",
          minWidth: 108,
          maxWidth: 124,
          flex: 0.6,
          cell: (r) => (
            <span className="whitespace-nowrap text-[13px] tabular-nums text-[#64748B]">
              {r.cells[0].evaluatedAt ? formatDateOnly(r.cells[0].evaluatedAt) : "—"}
            </span>
          ),
        },
        {
          key: "remarks",
          header: "Remarks",
          minWidth: 150,
          flex: 1.3,
          tooltipValue: (r) => r.cells[0].remarks ?? undefined,
          cell: (r) => (
            <span className="block w-full truncate text-[13px] text-[#475569]">
              {r.cells[0].remarks || "—"}
            </span>
          ),
        },
      ];
    }

    return [
      pinnedReg,
      pinnedName,
      ...assignments.map((a, i): Column<AssignmentReportRow> => ({
        key: `asg-${a.id}`,
        header: `${a.title} (${a.maxMarks})`,
        align: "center",
        headerClass: centeredHeader,
        minWidth: 136,
        flex: 1,
        cell: (r) => {
          const c = r.cells[i];
          return !c ? (
            <span>—</span>
          ) : c.state === "EVALUATED" ? (
            <span className="text-[13px] font-medium tabular-nums">{marksText(c)}</span>
          ) : (
            <Pill state="PENDING" />
          );
        },
      })),
      {
        key: "evaluated",
        header: "Evaluated",
        align: "center",
        headerClass: centeredHeader,
        minWidth: 96,
        flex: fill ? 20 : 0.55,
        cell: (r) => (
          <span className="text-[13px] tabular-nums">
            {r.evaluatedAssignments} / {r.totalAssignments}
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
        cell: (r) => <span className="text-[13px] tabular-nums">{r.pendingAssignments}</span>,
      },
    ];
  }, [assignments, selectedAssignment]);

  const hasFilters = report.hasFilters;
  const empty = report.batchesError
    ? { title: "Batches could not be loaded", hint: report.batchesError }
    : !report.batchesLoaded
    ? { title: "Loading batches...", hint: "Fetching your assigned batches." }
    : report.eligible.length === 0
    ? {
        title: "No eligible batches",
        hint: "Assignment reports appear once you are assigned to an active, planned, or completed batch.",
      }
    : Boolean(data) && assignments.length === 0
    ? {
        title: "No published assignments",
        hint: "This batch has no published assignments yet. Drafts are excluded.",
      }
    : hasFilters
    ? {
        title: "Nothing matches your filters",
        hint: "Try adjusting your search or clearing the status filter.",
      }
    : {
        title: "No trainees found",
        hint: "Trainees appear here once enrolled in this batch.",
      };

  const toolbar = (
    <ReportTableToolbar
      id="asg-report-search"
      placeholder="Search trainee or registration no."
      search={query.searchInput}
      onSearch={query.setSearchInput}
      disabled={!batchEff}
      loading={loading}
      onRefresh={report.retry}
      caption="assignment report"
      onClear={hasFilters ? report.clearFilters : undefined}
    />
  );

  return (
    <div className="space-y-3.5">
      <ReportFilterCard
        ariaLabel="Assignment report selection"
        hint={
          single
            ? "Counts reflect evaluated trainees for this assignment."
            : "Counts reflect trainee-assignment pairs across the batch."
        }
        tooltip="Classroom evaluations record marks directly. Search and evaluation status narrow the table only; the Excel export always contains the full batch roster."
        actionNote={<RetryBatchesNote report={report} />}
      >
        <div className="flex flex-1 flex-wrap items-end gap-3">
          <AcademicScopeFields
            report={report}
            idPrefix="asg-rep"
            emptyInstitutionPlaceholder={report.allBatches.length === 0 ? "No batches assigned" : "No eligible batches"}
          />

          <ReportFilterField
            htmlFor="asg-rep-assignment"
            label="Assignment"
            className="w-full sm:w-[calc(50%-6px)] lg:min-w-[155px] lg:flex-1"
          >
            <DropdownSelect
              id="asg-rep-assignment"
              className="h-9 rounded-[6px] text-[14px] max-sm:min-h-11"
              disabled={!batchEff || assignments.length === 0}
              value={assignmentEff}
              onValueChange={(val) => query.setFilter("assignmentId", val)}
              placeholder="All assignments"
              options={[
                { value: "", label: "All assignments" },
                ...assignments.map((a) => ({
                  value: a.id,
                  label: a.title,
                  description: `${a.maxMarks} marks`,
                })),
              ]}
            />
          </ReportFilterField>

          <ReportFilterField
            htmlFor="asg-rep-status"
            label="Evaluation status"
            className="w-full sm:w-[calc(50%-6px)] lg:min-w-[140px] lg:flex-[0.9]"
          >
            <DropdownSelect
              id="asg-rep-status"
              className="h-9 rounded-[6px] text-[14px] max-sm:min-h-11"
              disabled={!batchEff}
              value={report.status}
              onValueChange={report.setStatus}
              placeholder="All statuses"
              options={STATUS_OPTIONS}
            />
          </ReportFilterField>

          <DownloadReportButton
            busy={download.busy}
            disabled={!canDownload}
            onClick={() =>
              download.run(assignmentExportPath(batchEff, assignmentEff || undefined), "Assignment_Report.xlsx")
            }
          />
        </div>
      </ReportFilterCard>

      <ReportKpiStrip
        loading={Boolean(batchEff) && loading && !data}
        items={batchEff && (data || loading) ? kpis : []}
      />

      <DataTable<AssignmentReportRow>
        caption="Assignment report"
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
        emptyIcon={hasFilters ? SearchX : ClipboardCheck}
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
