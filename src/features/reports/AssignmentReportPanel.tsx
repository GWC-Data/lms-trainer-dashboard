"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Percent,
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
  assignmentExportPath,
  getAssignmentReport,
  type AssignmentReport,
  type AssignmentReportCell,
  type AssignmentReportRow,
  type AssignmentState,
} from "@/services/api/assignmentsApi";
import {
  AcademicScopeFields,
  DownloadReportButton,
  ReportFilterCard,
  ReportFilterField,
  useAcademicBatchScope,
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

export function AssignmentReportPanel({
  batches,
  batchesLoaded,
  batchesError = "",
  onRetryBatches,
  refreshKey,
}: {
  batches: Row[];
  batchesLoaded: boolean;
  batchesError?: string;
  onRetryBatches?: () => void;
  refreshKey: number;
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
    batchId: string;
    data: AssignmentReport | null;
    assignments: AssignmentReport["assignments"];
    error: string;
    loading: boolean;
  }>({
    batchId: "",
    data: null,
    assignments: [],
    error: "",
    loading: false,
  });

  const assignmentKnown = state.batchId === batchEff;
  const assignmentEff =
    assignmentKnown && state.assignments.some((a) => a.id === assignmentId) ? assignmentId : "";

  useEffect(() => setPage(1), [batchEff, assignmentEff, status, term, size]);

  useEffect(() => {
    if (!batchEff) return;
    const controller = new AbortController();
    setState((s) => ({
      ...s,
      loading: true,
      error: "",
      ...(s.batchId === batchEff ? {} : { data: null, assignments: [], batchId: batchEff }),
    }));
    getAssignmentReport(
      batchEff,
      { assignmentId: assignmentEff, status, search: term, page, limit: size },
      controller.signal
    )
      .then((data) => {
        if (!controller.signal.aborted) {
          setState({
            batchId: batchEff,
            data,
            assignments: data.assignments,
            error: "",
            loading: false,
          });
        }
      })
      .catch((cause) => {
        if (!controller.signal.aborted) {
          setState((s) => ({
            ...s,
            data: null,
            error: apiErrorMessage(cause, "The assignment report could not be loaded."),
            loading: false,
          }));
        }
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batchEff, assignmentEff, status, term, page, size, tick, refreshKey]);

  const data = assignmentKnown ? state.data : null;
  const loading = Boolean(batchEff) && state.loading;
  const single = Boolean(data?.selectedAssignment);

  const [downloading, setDownloading] = useState(false);
  const lock = useRef(false);
  const canDownload = Boolean(
    institutionEff && courseEff && batchEff && data && state.assignments.length > 0
  );
  const download = useCallback(async () => {
    if (!canDownload || lock.current) return;
    lock.current = true;
    setDownloading(true);
    try {
      await downloadAuthenticatedFile(
        assignmentExportPath(batchEff, assignmentEff || undefined),
        "Assignment_Report.xlsx"
      );
      toast.success("Assignment report downloaded");
    } catch (cause) {
      toast.error("The assignment report could not be generated", {
        description: apiErrorMessage(cause),
      });
    } finally {
      lock.current = false;
      setDownloading(false);
    }
  }, [canDownload, batchEff, assignmentEff]);

  const summary = data?.summary;
  const kpis: ReportKpiItem[] = summary
    ? [
        {
          label: single ? "Eligible trainees" : "Trainee-assignment pairs",
          value: summary.total,
          icon: Users,
          iconClass: "text-[#DE896A]",
        },
        {
          label: single ? "Evaluated trainees" : "Evaluated",
          value: summary.evaluated,
          icon: CheckCircle2,
          iconClass: "text-[#10B981]",
        },
        {
          label: "Pending evaluation",
          value: summary.pending,
          icon: Clock,
          iconClass: "text-[#F59E0B]",
        },
        {
          label: "Average score",
          value: summary.averagePercentage === null ? "—" : formatPercent(summary.averagePercentage) || "—",
          icon: Percent,
          iconClass: "text-[#6366F1]",
        },
      ]
    : [];

  const columns: Column<AssignmentReportRow>[] = useMemo(() => {
    // With no per-assignment columns the table has only four columns: let them share the full width.
    const fill = !data?.selectedAssignment && (data?.assignments ?? []).length === 0;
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

    const selected = data?.selectedAssignment;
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
              {r.cells[0].percentage === null ? "—" : formatPercent(r.cells[0].percentage) || "—"}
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
      ...(data?.assignments ?? []).map((a, i): Column<AssignmentReportRow> => ({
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
  }, [data]);

  const hasFilters = Boolean(term || status);
  const empty = batchesError
    ? { title: "Batches could not be loaded", hint: batchesError }
    : !batchesLoaded
    ? { title: "Loading batches...", hint: "Fetching your assigned batches." }
    : eligible.length === 0
    ? {
        title: "No eligible batches",
        hint: "Assignment reports appear once you are assigned to an active, planned, or completed batch.",
      }
    : Boolean(data) && state.assignments.length === 0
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
    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 flex-1 sm:max-w-[320px]">
        <label htmlFor="asg-report-search" className="sr-only">
          Search trainee or registration no.
        </label>
        <Input
          id="asg-report-search"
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
              aria-label="Refresh assignment report"
            >
              <RefreshCw
                className={`h-4 w-4 ${
                  loading ? "animate-spin text-[#DE896A] motion-reduce:animate-none" : "text-[#475569]"
                }`}
                aria-hidden="true"
              />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Refresh assignment report</TooltipContent>
        </Tooltip>
      </div>
    </div>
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
            idPrefix="asg-rep"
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

          <ReportFilterField
            htmlFor="asg-rep-assignment"
            label="Assignment"
            className="w-full sm:w-[calc(50%-6px)] lg:min-w-[155px] lg:flex-1"
          >
            <DropdownSelect
              id="asg-rep-assignment"
              className="h-9 rounded-[6px] text-[14px] max-sm:min-h-11"
              disabled={!batchEff || state.assignments.length === 0}
              value={assignmentEff}
              onValueChange={setAssignmentId}
              placeholder="All assignments"
              options={[
                { value: "", label: "All assignments" },
                ...state.assignments.map((a) => ({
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

      <DataTable<AssignmentReportRow>
        caption="Assignment report"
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
        emptyIcon={hasFilters ? SearchX : ClipboardCheck}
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
