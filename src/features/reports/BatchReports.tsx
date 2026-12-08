"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Award,
  RefreshCw,
  SearchX,
  UserCheck,
  UserX,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { DropdownSelect } from "@/components/ui/Select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { DataTable, type Column } from "@/components/data/DataTable";
import { StatusBadge } from "@/components/data/StatusBadge";
import { formatPercent } from "@/features/detail/columns";
import { downloadAuthenticatedFile } from "@/features/workspace/api";
import { apiErrorMessage } from "@/lib/apiErrors";
import { isBatchCompleted, isBatchLiveOrPast } from "@/lib/batchStatus";
import { formatDateOnly } from "@/lib/dateOnly";
import type { Row } from "@/features/workspace/resources";
import {
  certificatesExportPath,
  getCertificateReport,
  getProgressReport,
  progressExportPath,
  type CertificateReport,
  type CertificateReportRow,
  type ProgressReport,
  type ProgressReportRow,
} from "@/services/api/batchReportsApi";
import {
  AcademicScopeFields,
  DownloadReportButton,
  ReportFilterCard,
  useAcademicBatchScope,
} from "./ReportFilterLayout";
import { ReportKpiStrip } from "./ReportKpiStrip";

const TRAINEE_STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "ACTIVE", label: "Active" },
  { value: "INACTIVE", label: "Inactive" },
];

const centeredHeader = "[&_.ag-header-cell-label]:justify-center";
const gridContainerClass = "[&_.ag-header-cell-text]:text-[13px] [&_.ag-header-cell-text]:font-medium";

const formatBatchStatuses = (batches: Array<{ status: string }>): string => {
  const labels = Array.from(
    new Set(
      batches
        .map((b) => b.status.trim())
        .filter(Boolean)
        .map((s) => s.charAt(0) + s.slice(1).toLowerCase())
    )
  );
  return labels.join(", ");
};

function useBatchReport<T>(
  fetcher: (batchId: string, signal: AbortSignal) => Promise<T>,
  batchId: string,
  refreshKey: number,
  failure: string
) {
  const [state, setState] = useState<{
    batchId: string;
    data: T | null;
    error: string;
    loading: boolean;
  }>({
    batchId: "",
    data: null,
    error: "",
    loading: false,
  });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!batchId) return;
    const controller = new AbortController();
    setState((s) => ({
      batchId,
      data: s.batchId === batchId ? s.data : null,
      error: "",
      loading: true,
    }));
    fetcher(batchId, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setState({ batchId, data, error: "", loading: false });
        }
      })
      .catch((cause) => {
        if (controller.signal.aborted) return;
        setState({
          batchId,
          data: null,
          error: apiErrorMessage(cause, failure),
          loading: false,
        });
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batchId, tick, refreshKey]);

  const current = batchId && state.batchId === batchId ? state : null;
  return {
    data: current?.data ?? null,
    error: current?.error ?? "",
    loading: Boolean(batchId) && (current === null || current.loading),
    reload: () => setTick((n) => n + 1),
  };
}

function useDownload(label: string) {
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const run = useCallback(
    async (path: string, fallbackName: string) => {
      if (lock.current) return;
      lock.current = true;
      setBusy(true);
      try {
        await downloadAuthenticatedFile(path, fallbackName);
        toast.success(`${label} downloaded`);
      } catch (cause) {
        toast.error(`The ${label.toLowerCase()} could not be generated`, {
          description: apiErrorMessage(cause),
        });
      } finally {
        lock.current = false;
        setBusy(false);
      }
    },
    [label]
  );
  return { busy, run };
}

function TableToolbar({
  id,
  placeholder,
  search,
  onSearch,
  disabled,
  loading,
  onRefresh,
  filters,
  caption,
}: {
  id: string;
  placeholder: string;
  search: string;
  onSearch: (value: string) => void;
  disabled: boolean;
  loading: boolean;
  onRefresh: () => void;
  filters?: React.ReactNode;
  caption: string;
}) {
  return (
    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 flex-1 sm:max-w-[320px]">
        <label htmlFor={id} className="sr-only">
          {placeholder}
        </label>
        <Input
          id={id}
          type="search"
          placeholder={placeholder}
          className="h-9 rounded-[6px] text-[14px] max-sm:min-h-11"
          disabled={disabled}
          value={search}
          onChange={(event) => onSearch(event.target.value)}
        />
      </div>
      <div className="flex items-center gap-2">
        {filters}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-9 w-9 shrink-0 rounded-[6px] border-[#E5E7EB] max-sm:h-11 max-sm:w-11"
              onClick={onRefresh}
              disabled={disabled || loading}
              aria-label={`Refresh ${caption.toLowerCase()}`}
            >
              <RefreshCw
                className={`h-4 w-4 ${
                  loading ? "animate-spin text-[#DE896A] motion-reduce:animate-none" : "text-[#475569]"
                }`}
                aria-hidden="true"
              />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Refresh {caption.toLowerCase()}</TooltipContent>
        </Tooltip>
      </div>
    </div>
  );
}

function usePaging(total: number, resetKey: string) {
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  useEffect(() => setPage(1), [resetKey, size]);
  const totalPages = Math.max(1, Math.ceil(total / size));
  const safePage = Math.min(page, totalPages);
  return {
    page: safePage,
    size,
    totalPages,
    setPage,
    setSize,
    from: (safePage - 1) * size,
  };
}

// ---------------------------------------------------------------------------
// Progress
// ---------------------------------------------------------------------------

export function ProgressReportPanel({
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
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");

  const filterProgressBatches = useCallback(
    (b: { status: string }) => isBatchLiveOrPast(b),
    []
  );

  const scope = useAcademicBatchScope({
    batches,
    filterBatch: filterProgressBatches,
    institutionId,
    courseId,
    batchId,
  });

  const { allBatches, eligible, institutions, institutionEff, courses, courseEff, scopedBatches, batchEff } =
    scope;

  const report = useBatchReport<ProgressReport>(
    getProgressReport,
    batchEff,
    refreshKey,
    "The progress report could not be loaded."
  );
  const download = useDownload("Progress report");

  const needle = search.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      (report.data?.rows ?? []).filter(
        (r) =>
          (!status || r.status.toUpperCase() === status) &&
          (!needle ||
            r.name.toLowerCase().includes(needle) ||
            r.registrationNumber.toLowerCase().includes(needle))
      ),
    [report.data, status, needle]
  );
  const paging = usePaging(filtered.length, `${batchEff}|${needle}|${status}`);
  const pageRows = filtered.slice(paging.from, paging.from + paging.size);
  const hasFilters = Boolean(needle || status);

  const columns: Column<ProgressReportRow>[] = [
    {
      key: "registrationNumber",
      header: "Reg. no.",
      minWidth: 128,
      maxWidth: 168,
      flex: 0.75,
      cell: (r) => (
        <span className="truncate text-[12.5px] tabular-nums text-[#64748B]">
          {r.registrationNumber || "—"}
        </span>
      ),
    },
    {
      key: "name",
      header: "Trainee name",
      minWidth: 190,
      flex: 1.5,
      tooltipValue: (r) => r.name,
      cell: (r) => (
        <span className="block w-full truncate text-[13px] font-medium text-[#142B49]">
          {r.name}
        </span>
      ),
    },
    {
      key: "attendancePct",
      header: "Attendance",
      align: "center",
      headerClass: centeredHeader,
      minWidth: 100,
      maxWidth: 124,
      flex: 0.6,
      cell: (r) => (
        <span
          className="text-[13px] tabular-nums text-[#142B49]"
          title={r.attendancePct === null ? "No attendance recorded in this batch" : undefined}
        >
          {r.attendancePct === null ? "—" : formatPercent(r.attendancePct) || "—"}
        </span>
      ),
    },
    {
      key: "overallProgressPct",
      header: "Progress",
      align: "center",
      headerClass: centeredHeader,
      minWidth: 96,
      maxWidth: 120,
      flex: 0.6,
      cell: (r) => (
        <span className="text-[13px] tabular-nums text-[#142B49]">
          {formatPercent(r.progressPct) || "—"}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      align: "center",
      headerClass: centeredHeader,
      minWidth: 98,
      maxWidth: 120,
      flex: 0.55,
      cell: (r) => (
        <StatusBadge
          status={r.status}
          className="inline-flex h-[22px] w-fit items-center self-center rounded-[6px] px-2 text-[11.5px] font-medium leading-4"
        />
      ),
    },
  ];

  const statusBreakdown = formatBatchStatuses(allBatches);
  const empty = batchesError
    ? { title: "Batches could not be loaded", hint: batchesError }
    : !batchesLoaded
    ? { title: "Loading batches...", hint: "Fetching your assigned batches." }
    : allBatches.length === 0
    ? {
        title: "No batches assigned",
        hint: "Progress reports appear once you are assigned to an active, ended, or completed batch.",
      }
    : eligible.length === 0
    ? {
        title: "No active, ended, or completed batches available",
        hint: statusBreakdown
          ? `You have ${allBatches.length} assigned batch${allBatches.length === 1 ? "" : "es"} (${statusBreakdown}), which ${allBatches.length === 1 ? "is" : "are"} not eligible yet.`
          : "Progress reports become available once an assigned batch begins.",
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

  const noEligibleBatches = batchesLoaded && allBatches.length > 0 && eligible.length === 0;

  return (
    <div className="space-y-3.5">
      <ReportFilterCard
        ariaLabel="Progress report selection"
        hint="Progress and attendance metrics reflect the selected active, ended, or completed batch."
        tooltip="Search and trainee status narrow the on-screen table only. The Excel download includes the complete batch roster."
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
            idPrefix="prog"
            batchesLoaded={batchesLoaded}
            emptyInstitutionPlaceholder={
              noEligibleBatches ? "No eligible batches" : "No batches assigned"
            }
            emptyBatchPlaceholder={
              noEligibleBatches ? "No eligible batches" : "No eligible batches"
            }
            institutionValue={institutionEff}
            institutions={institutions}
            onInstitutionChange={(val) => {
              setInstitutionId(val);
              setCourseId("");
              setBatchId("");
            }}
            courseValue={courseEff}
            courses={courses}
            onCourseChange={(val) => {
              setCourseId(val);
              setBatchId("");
            }}
            batchValue={batchEff}
            batches={scopedBatches}
            onBatchChange={setBatchId}
          />

          <DownloadReportButton
            busy={download.busy}
            disabled={!batchEff}
            onClick={() => download.run(progressExportPath(batchEff), "Progress_report.xlsx")}
          />
        </div>
      </ReportFilterCard>

      <ReportKpiStrip
        loading={Boolean(batchEff) && report.loading && !report.data}
        items={
          batchEff && (report.data || report.loading)
            ? [
                {
                  label: "Total trainees",
                  value: report.data?.summary.totalTrainees ?? 0,
                  icon: Users,
                  iconClass: "text-[#DE896A]",
                },
                {
                  label: "Average attendance",
                  value: formatPercent(report.data?.summary.averageAttendancePct) || "—",
                  icon: UserCheck,
                  iconClass: "text-[#10B981]",
                },
              ]
            : []
        }
      />

      <DataTable<ProgressReportRow>
        caption="Trainee progress"
        columns={columns}
        rows={batchEff ? pageRows : []}
        rowKey={(r) => r.traineeId}
        rowHeight={46}
        actionsWidth={124}
        actionsHeaderClass="[&_.ag-header-cell-label]:justify-end"
        containerClassName={gridContainerClass}
        footerClassName="min-h-[44px] px-3 py-2"
        toolbar={
          <TableToolbar
            id="prog-search"
            placeholder="Search name or registration no."
            search={search}
            onSearch={setSearch}
            disabled={!batchEff}
            loading={report.loading}
            onRefresh={report.reload}
            caption="progress report"
            filters={
              <div className="w-[136px]">
                <DropdownSelect
                  className="h-9 rounded-[6px] text-[14px] max-sm:min-h-11"
                  aria-label="Status filter"
                  disabled={!batchEff}
                  value={status}
                  onValueChange={setStatus}
                  placeholder="All statuses"
                  options={TRAINEE_STATUS_OPTIONS}
                />
              </div>
            }
          />
        }
        loading={report.loading && !report.data}
        error={batchEff ? report.error : ""}
        onRetry={report.reload}
        emptyTitle={empty.title}
        emptyHint={empty.hint}
        emptyIcon={hasFilters && batchEff ? SearchX : Users}
        emptyAction={
          batchesError && onRetryBatches ? (
            <Button variant="outline" size="sm" onClick={onRetryBatches}>
              Try again
            </Button>
          ) : hasFilters && batchEff ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSearch("");
                setStatus("");
              }}
            >
              Clear filters
            </Button>
          ) : undefined
        }
        page={paging.page}
        totalPages={paging.totalPages}
        totalRecords={filtered.length}
        onPage={paging.setPage}
        pageSize={paging.size}
        onPageSize={paging.setSize}
        actions={(r) => (
          <Button
            asChild
            variant="outline"
            size="sm"
            className="h-[30px] rounded-[6px] px-2.5 text-[12px] font-medium"
          >
            <Link href={`/trainer/trainees/${encodeURIComponent(r.traineeId)}`}>
              <span>View profile</span>
              <ArrowUpRight className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </Button>
        )}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Certificates
// ---------------------------------------------------------------------------

export function CertificatesReportPanel({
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
  const [search, setSearch] = useState("");

  const filterCompleted = useCallback((b: { status: string }) => isBatchCompleted(b), []);

  const scope = useAcademicBatchScope({
    batches,
    filterBatch: filterCompleted,
    institutionId,
    courseId,
    batchId,
  });

  const { allBatches, eligible, institutions, institutionEff, courses, courseEff, scopedBatches, batchEff } =
    scope;

  const report = useBatchReport<CertificateReport>(
    getCertificateReport,
    batchEff,
    refreshKey,
    "The certificate report could not be loaded."
  );
  const download = useDownload("Certificate report");

  const needle = search.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      (report.data?.rows ?? []).filter(
        (r) =>
          !needle ||
          r.name.toLowerCase().includes(needle) ||
          r.registrationNumber.toLowerCase().includes(needle)
      ),
    [report.data, needle]
  );
  const paging = usePaging(filtered.length, `${batchEff}|${needle}`);
  const pageRows = filtered.slice(paging.from, paging.from + paging.size);

  const columns: Column<CertificateReportRow>[] = [
    {
      key: "registrationNumber",
      header: "Reg. no.",
      minWidth: 132,
      maxWidth: 180,
      flex: 0.8,
      cell: (r) => (
        <span className="truncate text-[12.5px] tabular-nums text-[#64748B]">
          {r.registrationNumber || "—"}
        </span>
      ),
    },
    {
      key: "name",
      header: "Trainee name",
      minWidth: 190,
      flex: 1.6,
      tooltipValue: (r) => r.name,
      cell: (r) => (
        <span className="block w-full truncate text-[13px] font-medium text-[#142B49]">
          {r.name}
        </span>
      ),
    },
    {
      key: "certificateStatus",
      header: "Certificate status",
      minWidth: 140,
      maxWidth: 170,
      flex: 0.8,
      cell: (r) => (
        <StatusBadge
          status={r.state}
          className="inline-flex h-[22px] w-fit items-center rounded-[6px] px-2 text-[11.5px] font-medium leading-4"
        />
      ),
    },
    {
      key: "issuedDate",
      header: "Issued date",
      minWidth: 120,
      maxWidth: 150,
      flex: 0.7,
      cell: (r) => (
        <span className="whitespace-nowrap text-[13px] tabular-nums text-[#64748B]">
          {r.issuedDate ? formatDateOnly(r.issuedDate) || r.issuedDate : "—"}
        </span>
      ),
    },
  ];

  const noCompleted = batchesLoaded && eligible.length === 0;
  const empty = batchesError
    ? { title: "Batches could not be loaded", hint: batchesError }
    : !batchesLoaded
    ? { title: "Loading batches...", hint: "Fetching your assigned batches." }
    : allBatches.length === 0
    ? {
        title: "No batches assigned",
        hint: "Certificate reports appear once an assigned batch is completed.",
      }
    : noCompleted
    ? {
        title: "No completed batches available",
        hint: "Certificate reports become available after a batch finishes and reaches Completed status.",
      }
    : needle
    ? {
        title: "Nothing matches your search",
        hint: "Try a different trainee name or registration number.",
      }
    : {
        title: "No trainees found",
        hint: "This completed batch has no applicable trainees.",
      };

  return (
    <div className="space-y-3.5">
      <ReportFilterCard
        ariaLabel="Certificate report selection"
        hint="Includes every applicable trainee for the selected completed batch."
        tooltip="The Excel export includes every trainee of the selected completed batch, regardless of table search."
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
            idPrefix="cert"
            batchLabel="Completed batch"
            batchesLoaded={batchesLoaded}
            emptyInstitutionPlaceholder={
              noCompleted ? "No completed batches" : "No batches assigned"
            }
            emptyBatchPlaceholder="No completed batches"
            institutionValue={institutionEff}
            institutions={institutions}
            onInstitutionChange={(val) => {
              setInstitutionId(val);
              setCourseId("");
              setBatchId("");
            }}
            courseValue={courseEff}
            courses={courses}
            onCourseChange={(val) => {
              setCourseId(val);
              setBatchId("");
            }}
            batchValue={batchEff}
            batches={scopedBatches}
            onBatchChange={setBatchId}
          />

          <DownloadReportButton
            busy={download.busy}
            disabled={!batchEff}
            onClick={() => download.run(certificatesExportPath(batchEff), "Certificates_report.xlsx")}
          />
        </div>
      </ReportFilterCard>

      <ReportKpiStrip
        loading={Boolean(batchEff) && report.loading && !report.data}
        items={
          batchEff && (report.data || report.loading)
            ? [
                {
                  label: "Total trainees",
                  value: report.data?.summary.totalTrainees ?? 0,
                  icon: Users,
                  iconClass: "text-[#DE896A]",
                },
                {
                  label: "Certificates issued",
                  value: report.data?.summary.issued ?? 0,
                  icon: Award,
                  iconClass: "text-[#10B981]",
                },
                {
                  label: "Not issued",
                  value: report.data?.summary.notIssued ?? 0,
                  icon: UserX,
                  iconClass: "text-[#F59E0B]",
                },
              ]
            : []
        }
      />

      <DataTable<CertificateReportRow>
        caption="Certificate status"
        columns={columns}
        rows={batchEff ? pageRows : []}
        rowKey={(r) => r.registrationNumber}
        rowHeight={46}
        containerClassName={gridContainerClass}
        footerClassName="min-h-[44px] px-3 py-2"
        toolbar={
          <TableToolbar
            id="cert-search"
            placeholder="Search name or registration no."
            search={search}
            onSearch={setSearch}
            disabled={!batchEff}
            loading={report.loading}
            onRefresh={report.reload}
            caption="certificate report"
          />
        }
        loading={report.loading && !report.data}
        error={batchEff ? report.error : ""}
        onRetry={report.reload}
        emptyTitle={empty.title}
        emptyHint={empty.hint}
        emptyIcon={needle && batchEff ? SearchX : Award}
        emptyAction={
          batchesError && onRetryBatches ? (
            <Button variant="outline" size="sm" onClick={onRetryBatches}>
              Try again
            </Button>
          ) : needle && batchEff ? (
            <Button variant="outline" size="sm" onClick={() => setSearch("")}>
              Clear search
            </Button>
          ) : undefined
        }
        page={paging.page}
        totalPages={paging.totalPages}
        totalRecords={filtered.length}
        onPage={paging.setPage}
        pageSize={paging.size}
        onPageSize={paging.setSize}
      />
    </div>
  );
}
