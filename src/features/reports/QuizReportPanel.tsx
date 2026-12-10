"use client";

import { useMemo } from "react";
import { CheckCircle2, ClipboardList, Clock, FileCheck2, SearchX, Users } from "lucide-react";
import { DropdownSelect } from "@/components/ui/Select";
import { DataTable, type Column } from "@/components/data/DataTable";
import { formatPercent } from "@/features/detail/columns";
import { formatDateOnly } from "@/lib/dateOnly";
import {
  quizExportPath,
  type QuizReportCell,
  type QuizReportRow,
  type QuizReportSummary,
  type QuizState,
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

const STATE_LABEL: Record<QuizState, string> = {
  NOT_ATTEMPTED: "Not attempted",
  IN_PROGRESS: "In progress",
  SUBMITTED: "Pending evaluation",
  EVALUATED: "Completed",
};

const STATE_CLASS: Record<QuizState, string> = {
  NOT_ATTEMPTED: "bg-slate-100 text-slate-600",
  IN_PROGRESS: "bg-amber-50 text-amber-700",
  SUBMITTED: "bg-orange-50 text-orange-700",
  EVALUATED: "bg-emerald-50 text-emerald-700",
};

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "NOT_ATTEMPTED", label: STATE_LABEL.NOT_ATTEMPTED },
  { value: "IN_PROGRESS", label: STATE_LABEL.IN_PROGRESS },
  { value: "SUBMITTED", label: STATE_LABEL.SUBMITTED },
  { value: "EVALUATED", label: STATE_LABEL.EVALUATED },
];

const centeredHeader = "[&_.ag-header-cell-label]:justify-center";
const gridContainerClass = "[&_.ag-header-cell-text]:text-[13px] [&_.ag-header-cell-text]:font-medium";

function StatePill({ state }: { state: QuizState }) {
  return (
    <span
      className={`inline-flex h-[22px] w-fit items-center whitespace-nowrap rounded-[6px] px-2 text-[11.5px] font-medium leading-4 ${STATE_CLASS[state]}`}
    >
      {STATE_LABEL[state]}
    </span>
  );
}

const marksText = (cell: QuizReportCell) =>
  cell.state === "EVALUATED" && cell.obtainedMarks !== null
    ? `${cell.obtainedMarks} / ${cell.totalMarks ?? 0}`
    : "—";

export function QuizReportPanel() {
  const report = useReportPage<QuizReportRow, QuizReportSummary>("quizzes", {
    prefix: "quiz.",
    filterKeys: ["quizId", "status"],
    resetKeys: ["quizId"],
  });
  const { query, summary: data, batchEff, institutionEff, courseEff } = report;
  const quizzes = useMemo(() => data?.quizzes ?? [], [data]);
  const quizPick = query.filters.quizId ?? "";
  const quizEff = quizzes.some((q) => q.id === quizPick) ? quizPick : "";
  const selectedQuiz = quizzes.find((q) => q.id === data?.selectedQuizId);
  const single = Boolean(selectedQuiz);
  const loading = Boolean(batchEff) && report.loading;
  const download = useReportDownload("Quiz report");
  const canDownload = Boolean(batchEff && institutionEff && courseEff && data && quizzes.length > 0);

  const kpis: ReportKpiItem[] = data
    ? single
      ? [
          { label: "Eligible trainees", value: data.total, icon: Users, iconClass: "text-[#DE896A]" },
          { label: "Completed quizzes", value: data.completed, icon: CheckCircle2, iconClass: "text-[#10B981]" },
          {
            label: "In progress / pending",
            value: data.inProgress + data.pendingEvaluation,
            icon: Clock,
            iconClass: "text-[#F59E0B]",
          },
          { label: "Not attempted", value: data.notAttempted, icon: ClipboardList, iconClass: "text-[#64748B]" },
        ]
      : [
          {
            label: "Trainee-quiz assignments",
            value: data.total,
            icon: Users,
            iconClass: "text-[#DE896A]",
          },
          {
            label: "Completed quizzes",
            value: data.completed,
            icon: CheckCircle2,
            iconClass: "text-[#10B981]",
          },
          {
            label: "In progress / pending",
            value: data.inProgress + data.pendingEvaluation,
            icon: Clock,
            iconClass: "text-[#F59E0B]",
          },
          { label: "Not attempted", value: data.notAttempted, icon: ClipboardList, iconClass: "text-[#64748B]" },
        ]
    : [];

  const columns: Column<QuizReportRow>[] = useMemo(() => {
    const fill = !selectedQuiz && quizzes.length === 0;
    const pinnedReg: Column<QuizReportRow> = {
      key: "registrationNumber",
      header: "Reg. no.",
      ...(fill ? { minWidth: 110, flex: 18 } : { pinned: "left" as const, width: 124 }),
      tooltipValue: (r) => r.registrationNumber || undefined,
      cell: (r) => (
        <span className="truncate text-[12.5px] tabular-nums text-[#64748B]">
          {r.registrationNumber || "—"}
        </span>
      ),
    };
    const pinnedName: Column<QuizReportRow> = {
      key: "traineeName",
      header: "Trainee name",
      ...(fill ? { minWidth: 160, flex: 34 } : { pinned: "left" as const, width: 184 }),
      tooltipValue: (r) => r.name,
      cell: (r) => (
        <span className="truncate text-[13px] font-medium text-[#142B49]">{r.name}</span>
      ),
    };

    const selected = selectedQuiz;
    if (selected) {
      const cell = (r: QuizReportRow) => r.cells[0];
      return [
        pinnedReg,
        pinnedName,
        {
          key: "quizTitle",
          header: "Quiz",
          minWidth: 140,
          flex: 1.3,
          tooltipValue: () => selected.title,
          cell: () => (
            <span className="block w-full truncate text-[13px] text-[#142B49]">
              {selected.title}
            </span>
          ),
        },
        {
          key: "attemptNumber",
          header: "Attempts",
          align: "center",
          headerClass: centeredHeader,
          minWidth: 84,
          maxWidth: 96,
          flex: 0.45,
          cell: (r) => (
            <span className="text-[13px] tabular-nums text-[#142B49]">{cell(r).attempts ?? 0}</span>
          ),
        },
        {
          key: "marks",
          header: "Marks",
          align: "center",
          headerClass: centeredHeader,
          minWidth: 90,
          maxWidth: 108,
          flex: 0.55,
          cell: (r) => (
            <span className="text-[13px] tabular-nums text-[#142B49]">{marksText(cell(r))}</span>
          ),
        },
        {
          key: "percentage",
          header: "Score",
          align: "center",
          headerClass: centeredHeader,
          minWidth: 78,
          maxWidth: 92,
          flex: 0.5,
          cell: (r) => (
            <span className="text-[13px] tabular-nums text-[#142B49]">
              {cell(r).percentage == null ? "—" : formatPercent(cell(r).percentage) || "—"}
            </span>
          ),
        },
        {
          key: "result",
          header: "Result",
          align: "center",
          headerClass: centeredHeader,
          minWidth: 74,
          maxWidth: 88,
          flex: 0.45,
          cell: (r) => {
            const result = cell(r).result;
            return (
              <span
                className={`text-[13px] font-medium ${
                  result === "PASS"
                    ? "text-emerald-700"
                    : result === "FAIL"
                    ? "text-red-600"
                    : "text-[#64748B]"
                }`}
              >
                {result === "PASS" ? "Pass" : result === "FAIL" ? "Fail" : "—"}
              </span>
            );
          },
        },
        {
          key: "submittedAt",
          header: "Submitted",
          minWidth: 104,
          maxWidth: 120,
          flex: 0.6,
          cell: (r) => (
            <span className="whitespace-nowrap text-[13px] tabular-nums text-[#64748B]">
              {cell(r).submittedAt ? formatDateOnly(cell(r).submittedAt) : "—"}
            </span>
          ),
        },
        {
          key: "status",
          header: "Status",
          align: "center",
          headerClass: centeredHeader,
          minWidth: 128,
          maxWidth: 148,
          flex: 0.75,
          cell: (r) => <StatePill state={cell(r).state} />,
        },
      ];
    }

    const quizColumns: Column<QuizReportRow>[] = quizzes.map((q, index) => ({
      key: `quiz-${q.id}`,
      header: `${q.title} (${q.totalMarks})`,
      align: "center",
      headerClass: centeredHeader,
      minWidth: 136,
      flex: 1,
      tooltipValue: (r) =>
        `${q.title}: ${STATE_LABEL[r.cells[index]?.state ?? "NOT_ATTEMPTED"]}`,
      cell: (r) => {
        const c = r.cells[index];
        if (!c) return <span className="text-[#64748B]">—</span>;
        return c.state === "EVALUATED" ? (
          <span className="text-[13px] font-medium tabular-nums text-[#142B49]">
            {marksText(c)}
          </span>
        ) : (
          <StatePill state={c.state} />
        );
      },
    }));

    return [
      pinnedReg,
      pinnedName,
      ...quizColumns,
      {
        key: "completed",
        header: "Completed",
        align: "center",
        headerClass: centeredHeader,
        minWidth: 92,
        flex: fill ? 16 : 0.55,
        cell: (r) => (
          <span className="text-[13px] tabular-nums text-[#142B49]">
            {r.completedQuizzes} / {r.totalQuizzes}
          </span>
        ),
      },
      {
        key: "pending",
        header: "Pending",
        align: "center",
        headerClass: centeredHeader,
        minWidth: 78,
        flex: fill ? 14 : 0.45,
        cell: (r) => (
          <span className="text-[13px] tabular-nums text-[#142B49]">{r.pendingQuizzes}</span>
        ),
      },
      {
        key: "completionPct",
        header: "Completion",
        align: "center",
        headerClass: centeredHeader,
        minWidth: 94,
        flex: fill ? 18 : 0.55,
        cell: (r) => (
          <span className="text-[13px] tabular-nums text-[#142B49]">
            {r.completionPct === null ? "—" : formatPercent(r.completionPct) || "—"}
          </span>
        ),
      },
    ];
  }, [quizzes, selectedQuiz]);

  const hasFilters = report.hasFilters;
  const noQuizzes = Boolean(data) && quizzes.length === 0;
  const empty = report.batchesError
    ? { title: "Batches could not be loaded", hint: report.batchesError }
    : !report.batchesLoaded
    ? { title: "Loading batches...", hint: "Fetching your assigned batches." }
    : report.eligible.length === 0
    ? { title: "No eligible batches", hint: "Quiz reports appear once you are assigned to an active, planned, or completed batch." }
    : noQuizzes
    ? {
        title: "No published quizzes",
        hint: "This batch has no published quizzes yet. Draft quizzes are excluded.",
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
      id="quiz-report-search"
      placeholder="Search trainee or registration no."
      search={query.searchInput}
      onSearch={query.setSearchInput}
      disabled={!batchEff}
      loading={loading}
      onRefresh={report.retry}
      caption="quiz report"
      onClear={hasFilters ? report.clearFilters : undefined}
    />
  );

  return (
    <div className="space-y-3.5">
      <ReportFilterCard
        ariaLabel="Quiz report selection"
        hint={
          single
            ? "Counts reflect unique trainees for the selected quiz."
            : "Counts reflect trainee-quiz pairs across the batch."
        }
        tooltip="Each trainee is counted once per eligible quiz. Search and submission status narrow the table only; the Excel export always contains the full batch roster."
        actionNote={<RetryBatchesNote report={report} />}
      >
        <div className="flex flex-1 flex-wrap items-end gap-3">
          <AcademicScopeFields
            report={report}
            idPrefix="quiz"
            emptyInstitutionPlaceholder={report.allBatches.length === 0 ? "No batches assigned" : "No eligible batches"}
          />

          <ReportFilterField
            htmlFor="quiz-quiz"
            label="Quiz"
            className="w-full sm:w-[calc(50%-6px)] lg:min-w-[155px] lg:flex-1"
          >
            <DropdownSelect
              id="quiz-quiz"
              className="h-9 rounded-[6px] text-[14px] max-sm:min-h-11"
              disabled={!batchEff || quizzes.length === 0}
              value={quizEff}
              onValueChange={(val) => query.setFilter("quizId", val)}
              placeholder="All quizzes"
              options={[
                { value: "", label: "All quizzes" },
                ...quizzes.map((q) => ({
                  value: q.id,
                  label: q.title,
                  description: `${q.totalMarks} marks`,
                })),
              ]}
            />
          </ReportFilterField>

          <ReportFilterField
            htmlFor="quiz-status"
            label="Submission status"
            className="w-full sm:w-[calc(50%-6px)] lg:min-w-[140px] lg:flex-[0.9]"
          >
            <DropdownSelect
              id="quiz-status"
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
            onClick={() => download.run(quizExportPath(batchEff, quizEff || undefined), "Quiz_Report.xlsx")}
          />
        </div>
      </ReportFilterCard>

      <ReportKpiStrip
        loading={Boolean(batchEff) && loading && !data}
        items={batchEff && (data || loading) ? kpis : []}
      />

      <DataTable<QuizReportRow>
        caption="Quiz report"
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
        emptyIcon={hasFilters ? SearchX : FileCheck2}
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
