"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  Eye,
  FileCheck2,
  RefreshCw,
  SearchX,
  Users,
} from "lucide-react";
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
  getQuizReport,
  quizExportPath,
  type QuizReport,
  type QuizReportCell,
  type QuizReportRow,
  type QuizState,
} from "@/services/api/batchReportsApi";
import {
  AcademicScopeFields,
  DownloadReportButton,
  ReportFilterCard,
  ReportFilterField,
  useAcademicBatchScope,
} from "./ReportFilterLayout";
import { ReportKpiStrip, type ReportKpiItem } from "./ReportKpiStrip";
import { readJson, shouldRestoreReports, writeJson } from "./reportsState";

const PANEL_STATE_KEY = "trainer.reports.quizPanel";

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

export function QuizReportPanel({
  batches,
  batchesLoaded,
  batchesError = "",
  onRetryBatches,
  refreshKey,
  onReview,
  canEvaluate,
}: {
  batches: Row[];
  batchesLoaded: boolean;
  batchesError?: string;
  onRetryBatches?: () => void;
  refreshKey: number;
  onReview: (submissionId: string) => void;
  canEvaluate: boolean;
}) {
  const [institutionId, setInstitutionId] = useState("");
  const [courseId, setCourseId] = useState("");
  const [batchId, setBatchId] = useState("");
  const [quizId, setQuizId] = useState("");
  const [status, setStatus] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [term, setTerm] = useState("");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [tick, setTick] = useState(0);
  const [restored, setRestored] = useState(false);

  useEffect(() => {
    if (shouldRestoreReports()) {
      const saved = readJson<{
        institutionId?: string;
        courseId?: string;
        batchId?: string;
        quizId?: string;
        status?: string;
        search?: string;
      }>(PANEL_STATE_KEY);
      if (saved) {
        setInstitutionId(saved.institutionId ?? "");
        setCourseId(saved.courseId ?? "");
        setBatchId(saved.batchId ?? "");
        setQuizId(saved.quizId ?? "");
        setStatus(saved.status ?? "");
        setSearchInput(saved.search ?? "");
        setTerm((saved.search ?? "").trim());
      }
    }
    setRestored(true);
  }, []);

  useEffect(() => {
    if (!restored) return;
    writeJson(PANEL_STATE_KEY, {
      institutionId,
      courseId,
      batchId,
      quizId,
      status,
      search: searchInput,
    });
  }, [restored, institutionId, courseId, batchId, quizId, status, searchInput]);

  useEffect(() => {
    const id = window.setTimeout(() => setTerm(searchInput.trim()), 400);
    return () => window.clearTimeout(id);
  }, [searchInput]);

  const filterNonCancelled = useCallback(
    (b: { status: string }) => !isBatchCancelled(b),
    []
  );
  const scope = useAcademicBatchScope({
    batches,
    filterBatch: filterNonCancelled,
    institutionId,
    courseId,
    batchId,
  });

  const { eligible, institutions, institutionEff, courses, courseEff, scopedBatches, batchEff } =
    scope;

  const [state, setState] = useState<{
    key: string;
    data: QuizReport | null;
    quizzes: QuizReport["quizzes"];
    error: string;
    loading: boolean;
    batchId: string;
  }>({ key: "", data: null, quizzes: [], error: "", loading: false, batchId: "" });

  const quizEff =
    state.batchId === batchEff && state.quizzes.some((q) => q.id === quizId) ? quizId : "";
  const requestQuiz = state.batchId === batchEff ? quizEff : "";

  const resetKey = `${batchEff}|${requestQuiz}|${status}|${term}|${size}`;
  useEffect(() => setPage(1), [resetKey]);

  useEffect(() => {
    if (!batchEff) return;
    const controller = new AbortController();
    setState((s) => ({
      ...s,
      loading: true,
      error: "",
      ...(s.batchId === batchEff ? {} : { data: null, quizzes: [], batchId: batchEff }),
    }));
    getQuizReport(
      batchEff,
      { quizId: requestQuiz, status, search: term, page, limit: size },
      controller.signal
    )
      .then((data) => {
        if (controller.signal.aborted) return;
        setState({
          key: resetKey,
          data,
          quizzes: data.quizzes,
          error: "",
          loading: false,
          batchId: batchEff,
        });
      })
      .catch((cause) => {
        if (controller.signal.aborted) return;
        setState((s) => ({
          ...s,
          data: null,
          error: apiErrorMessage(cause, "The quiz report could not be loaded."),
          loading: false,
        }));
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batchEff, requestQuiz, status, term, page, size, tick, refreshKey]);

  const data = state.batchId === batchEff ? state.data : null;
  const loading = Boolean(batchEff) && state.loading;
  const single = Boolean(data?.selectedQuiz);

  const [downloading, setDownloading] = useState(false);
  const lock = useRef(false);
  const canDownload = Boolean(
    batchEff && institutionEff && courseEff && data && state.quizzes.length > 0
  );
  const download = useCallback(async () => {
    if (!canDownload || lock.current) return;
    lock.current = true;
    setDownloading(true);
    try {
      await downloadAuthenticatedFile(
        quizExportPath(batchEff, quizEff || undefined),
        "Quiz_Report.xlsx"
      );
      toast.success("Quiz report downloaded");
    } catch (cause) {
      toast.error("The quiz report could not be generated", {
        description: apiErrorMessage(cause),
      });
    } finally {
      lock.current = false;
      setDownloading(false);
    }
  }, [canDownload, batchEff, quizEff]);

  const summary = data?.summary;
  const kpis: ReportKpiItem[] = summary
    ? single
      ? [
          { label: "Eligible trainees", value: summary.total, icon: Users, iconClass: "text-[#DE896A]" },
          { label: "Completed quizzes", value: summary.completed, icon: CheckCircle2, iconClass: "text-[#10B981]" },
          {
            label: "In progress / pending",
            value: summary.inProgress + summary.pendingEvaluation,
            icon: Clock,
            iconClass: "text-[#F59E0B]",
          },
          { label: "Not attempted", value: summary.notAttempted, icon: ClipboardList, iconClass: "text-[#64748B]" },
        ]
      : [
          {
            label: "Trainee-quiz assignments",
            value: summary.total,
            icon: Users,
            iconClass: "text-[#DE896A]",
          },
          {
            label: "Completed quizzes",
            value: summary.completed,
            icon: CheckCircle2,
            iconClass: "text-[#10B981]",
          },
          {
            label: "In progress / pending",
            value: summary.inProgress + summary.pendingEvaluation,
            icon: Clock,
            iconClass: "text-[#F59E0B]",
          },
          { label: "Not attempted", value: summary.notAttempted, icon: ClipboardList, iconClass: "text-[#64748B]" },
        ]
    : [];

  const columns: Column<QuizReportRow>[] = useMemo(() => {
    // With no per-quiz columns the table has only five columns: let them share the full width (18/34/16/14/18)
    // instead of pinning two fixed-width columns beside capped, narrow ones.
    const fill = !data?.selectedQuiz && (data?.quizzes ?? []).length === 0;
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

    const selected = data?.selectedQuiz;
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
            <span className="text-[13px] tabular-nums text-[#142B49]">{cell(r).attempts}</span>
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
              {cell(r).percentage === null ? "—" : formatPercent(cell(r).percentage) || "—"}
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

    const quizColumns: Column<QuizReportRow>[] = (data?.quizzes ?? []).map((q, index) => ({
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
  }, [data]);

  const hasFilters = Boolean(term || status);
  const noQuizzes = Boolean(data) && state.quizzes.length === 0;
  const empty = batchesError
    ? { title: "Batches could not be loaded", hint: batchesError }
    : !batchesLoaded
    ? { title: "Loading batches...", hint: "Fetching your assigned batches." }
    : eligible.length === 0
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
    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 flex-1 sm:max-w-[320px]">
        <label htmlFor="quiz-report-search" className="sr-only">
          Search trainee or registration no.
        </label>
        <Input
          id="quiz-report-search"
          type="search"
          placeholder="Search trainee or registration no."
          className="h-9 rounded-[6px] text-[14px] max-sm:min-h-11"
          disabled={!batchEff}
          value={searchInput}
          onChange={(event) => setSearchInput(event.target.value)}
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
              aria-label="Refresh quiz report"
            >
              <RefreshCw
                className={`h-4 w-4 ${
                  loading ? "animate-spin text-[#DE896A] motion-reduce:animate-none" : "text-[#475569]"
                }`}
                aria-hidden="true"
              />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Refresh quiz report</TooltipContent>
        </Tooltip>
      </div>
    </div>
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
        actionNote={
          batchesError && onRetryBatches ? (
            <button
              type="button"
              className="font-medium text-[#8C4438] underline"
              onClick={onRetryBatches}
            >
              Retry loading batches
            </button>
          ) : undefined
        }
      >
        <div className="flex flex-1 flex-wrap items-end gap-3">
          <AcademicScopeFields
            idPrefix="quiz"
            batchesLoaded={batchesLoaded}
            emptyInstitutionPlaceholder={scope.allBatches.length === 0 ? "No batches assigned" : "No eligible batches"}
            institutionValue={institutionEff}
            institutions={institutions}
            onInstitutionChange={(val) => {
              setInstitutionId(val);
              setCourseId("");
              setBatchId("");
              setQuizId("");
            }}
            courseValue={courseEff}
            courses={courses}
            onCourseChange={(val) => {
              setCourseId(val);
              setBatchId("");
              setQuizId("");
            }}
            batchValue={batchEff}
            batches={scopedBatches}
            onBatchChange={(val) => {
              setBatchId(val);
              setQuizId("");
            }}
          />

          <ReportFilterField
            htmlFor="quiz-quiz"
            label="Quiz"
            className="w-full sm:w-[calc(50%-6px)] lg:min-w-[155px] lg:flex-1"
          >
            <DropdownSelect
              id="quiz-quiz"
              className="h-9 rounded-[6px] text-[14px] max-sm:min-h-11"
              disabled={!batchEff || state.quizzes.length === 0}
              value={quizEff}
              onValueChange={setQuizId}
              placeholder="All quizzes"
              options={[
                { value: "", label: "All quizzes" },
                ...state.quizzes.map((q) => ({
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
              value={status}
              onValueChange={setStatus}
              placeholder="All statuses"
              options={STATUS_OPTIONS}
            />
          </ReportFilterField>

          <DownloadReportButton
            busy={downloading}
            disabled={!canDownload}
            onClick={download}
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
        rows={batchEff && data ? data.rows : []}
        rowKey={(r) => r.traineeId}
        rowHeight={46}
        actionsWidth={single ? 108 : undefined}
        actionsHeaderClass="[&_.ag-header-cell-label]:justify-end"
        toolbar={toolbar}
        loading={loading && !data}
        error={state.error}
        onRetry={() => setTick((n) => n + 1)}
        emptyTitle={empty.title}
        emptyHint={empty.hint}
        emptyIcon={hasFilters ? SearchX : FileCheck2}
        actions={
          single
            ? (r) => {
                const c = r.cells[0];
                return c?.reviewSubmissionId ? (
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-[30px] rounded-[6px] px-2.5 text-[12px] font-medium"
                    onClick={() => onReview(c.reviewSubmissionId as string)}
                  >
                    <Eye className="mr-1 h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
                    <span>{canEvaluate && c.state === "SUBMITTED" ? "Evaluate" : "Review"}</span>
                  </Button>
                ) : null;
              }
            : undefined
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
