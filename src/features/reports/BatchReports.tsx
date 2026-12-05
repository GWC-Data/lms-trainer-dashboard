"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Award, Download, RefreshCw, SearchX, UserCheck, UserX, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { DropdownSelect } from "@/components/ui/Select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ResponsiveFilters } from "@/components/data/ResponsiveFilters";
import { DataTable, type Column } from "@/components/data/DataTable";
import { StatusBadge } from "@/components/data/StatusBadge";
import { formatPercent } from "@/features/detail/columns";
import { downloadAuthenticatedFile } from "@/features/workspace/api";
import { apiErrorMessage } from "@/lib/apiErrors";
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
import { ReportKpiStrip } from "./ReportKpiStrip";

/**
 * Reports -> Progress and Reports -> Certificates.
 *
 * Both are one batch at a time. The table and the Excel download come from the same server-side builder, which returns
 * the complete roster; search / status filters here only narrow what the table shows, never what is downloaded.
 */

const TRAINEE_STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "ACTIVE", label: "Active" },
  { value: "INACTIVE", label: "Inactive" },
];

const batchOf = (row: Row) => ({
  id: String(row.id ?? ""),
  name: String(row.name ?? "Batch"),
  code: String(row.code ?? ""),
  status: String(row.status ?? "").toUpperCase(),
  institutionId: String(row.institutionId ?? ""),
  institutionName: String(row.institutionName ?? "Institution"),
});
type BatchOption = ReturnType<typeof batchOf>;

/** Fetches one report for one batch. Data is only used while it belongs to the selected batch. */
function useBatchReport<T>(
  fetcher: (batchId: string, signal: AbortSignal) => Promise<T>,
  batchId: string,
  refreshKey: number,
  failure: string
) {
  const [state, setState] = useState<{ batchId: string; data: T | null; error: string; loading: boolean }>({
    batchId: "",
    data: null,
    error: "",
    loading: false,
  });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!batchId) return;
    const controller = new AbortController();
    setState((s) => ({ batchId, data: s.batchId === batchId ? s.data : null, error: "", loading: true }));
    fetcher(batchId, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setState({ batchId, data, error: "", loading: false });
      })
      .catch((cause) => {
        if (controller.signal.aborted) return;
        setState({ batchId, data: null, error: apiErrorMessage(cause, failure), loading: false });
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

/** One download at a time; the file name comes from the server (Content-Disposition). */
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
        toast.error(`The ${label.toLowerCase()} could not be generated`, { description: apiErrorMessage(cause) });
      } finally {
        lock.current = false;
        setBusy(false);
      }
    },
    [label]
  );
  return { busy, run };
}

function DownloadButton({ busy, disabled, onClick }: { busy: boolean; disabled: boolean; onClick: () => void }) {
  return (
    <Button
      type="button"
      onClick={onClick}
      disabled={disabled || busy}
      isLoading={busy}
      className="h-9 w-full px-3.5 text-[13px] font-medium sm:w-auto lg:ml-auto"
    >
      <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />
      {busy ? "Preparing report..." : "Download report"}
    </Button>
  );
}

function FieldLabel({ htmlFor, children }: { htmlFor: string; children: React.ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="mb-1 block text-[12px] font-medium text-[#142B49]">
      {children}
    </label>
  );
}

/** Search (+ optional extra filters) and refresh, above a client-paged table. */
function TableToolbar({
  id,
  placeholder,
  search,
  onSearch,
  disabled,
  loading,
  onRefresh,
  filters,
  filtersActive,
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
  filtersActive?: boolean;
  caption: string;
}) {
  return (
    <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
      <div className="min-w-0 flex-1 lg:min-w-[240px] lg:max-w-[360px]">
        <label htmlFor={id} className="sr-only">
          {placeholder}
        </label>
        <Input
          id={id}
          type="search"
          placeholder={placeholder}
          className="h-9 text-[13px]"
          disabled={disabled}
          value={search}
          onChange={(event) => onSearch(event.target.value)}
        />
      </div>
      <ResponsiveFilters
        active={filtersActive}
        trailing={
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-9 w-9 shrink-0"
                onClick={onRefresh}
                disabled={disabled || loading}
                aria-label={`Refresh ${caption.toLowerCase()}`}
              >
                <RefreshCw
                  className={`h-4 w-4 ${loading ? "animate-spin motion-reduce:animate-none text-[#DE896A]" : ""}`}
                  aria-hidden="true"
                />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Refresh {caption.toLowerCase()}</TooltipContent>
          </Tooltip>
        }
      >
        {filters}
      </ResponsiveFilters>
    </div>
  );
}

/** Client-side paging over the complete roster. */
function usePaging(total: number, resetKey: string) {
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  useEffect(() => setPage(1), [resetKey, size]);
  const totalPages = Math.max(1, Math.ceil(total / size));
  const safePage = Math.min(page, totalPages);
  return { page: safePage, size, totalPages, setPage, setSize, from: (safePage - 1) * size };
}

const containerClass = "rounded-none border-0 [&_.ag-header-cell-text]:text-[12px] [&_.ag-header-cell-text]:font-medium";
const centered = "[&_.ag-header-cell-label]:justify-center";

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
  const [batchId, setBatchId] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");

  // Everything below is derived, so a stale institution / batch pair is never queried.
  const eligible = useMemo(
    () => batches.map(batchOf).filter((b) => b.id && (b.status === "ACTIVE" || b.status === "COMPLETED")),
    [batches]
  );
  const institutions = useMemo(
    () =>
      Array.from(new Map(eligible.map((b) => [b.institutionId, b.institutionName])))
        .map(([id, name]) => ({ id, name }))
        .filter((i) => i.id)
        .sort((x, y) => x.name.localeCompare(y.name)),
    [eligible]
  );
  const institutionEff = institutions.some((i) => i.id === institutionId)
    ? institutionId
    : institutions.length === 1
    ? institutions[0].id
    : "";
  const institutionBatches = useMemo(
    () =>
      eligible
        .filter((b) => b.institutionId === institutionEff)
        // Active batches first, then by name.
        .sort((x, y) => Number(y.status === "ACTIVE") - Number(x.status === "ACTIVE") || x.name.localeCompare(y.name)),
    [eligible, institutionEff]
  );
  const batch = institutionBatches.find((b) => b.id === batchId) ?? institutionBatches[0];
  const batchEff = batch?.id ?? "";

  const report = useBatchReport<ProgressReport>(getProgressReport, batchEff, refreshKey, "The progress report could not be loaded.");
  const download = useDownload("Progress report");

  const needle = search.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      (report.data?.rows ?? []).filter(
        (r) =>
          (!status || r.status.toUpperCase() === status) &&
          (!needle || r.name.toLowerCase().includes(needle) || r.registrationNumber.toLowerCase().includes(needle))
      ),
    [report.data, status, needle]
  );
  const paging = usePaging(filtered.length, `${batchEff}|${needle}|${status}`);
  const pageRows = filtered.slice(paging.from, paging.from + paging.size);
  const hasFilters = Boolean(needle || status);

  const columns: Column<ProgressReportRow>[] = [
    {
      key: "registrationNumber",
      header: "Registration no.",
      minWidth: 140,
      maxWidth: 190,
      flex: 0.9,
      cell: (r) => <span className="truncate text-[13px] tabular-nums text-[#102747]">{r.registrationNumber || "—"}</span>,
    },
    {
      key: "name",
      header: "Trainee name",
      minWidth: 190,
      flex: 1.6,
      tooltipValue: (r) => r.name,
      cell: (r) => <span className="block w-full truncate text-[13px] font-medium text-[#142B49]">{r.name}</span>,
    },
    {
      key: "attendancePct",
      header: "Attendance",
      align: "center",
      headerClass: centered,
      minWidth: 100,
      maxWidth: 120,
      flex: 0.6,
      cell: (r) => (
        <span className="text-[13px] tabular-nums text-[#102747]" title={r.attendancePct === null ? "No attendance recorded in this batch" : undefined}>
          {r.attendancePct === null ? "—" : formatPercent(r.attendancePct) || "—"}
        </span>
      ),
    },
    {
      key: "overallProgressPct",
      header: "Progress",
      align: "center",
      headerClass: centered,
      minWidth: 96,
      maxWidth: 116,
      flex: 0.6,
      cell: (r) => <span className="text-[13px] tabular-nums text-[#102747]">{formatPercent(r.progressPct) || "—"}</span>,
    },
    {
      key: "status",
      header: "Status",
      align: "center",
      headerClass: centered,
      minWidth: 96,
      maxWidth: 116,
      flex: 0.55,
      cell: (r) => (
        <StatusBadge
          status={r.status}
          className="inline-flex h-[22px] w-fit items-center self-center rounded-[6px] px-2 text-[11.5px] font-medium leading-4"
        />
      ),
    },
  ];

  const empty = batchesError
    ? { title: "Batches could not be loaded", hint: batchesError }
    : !batchesLoaded
    ? { title: "Loading batches...", hint: "Fetching your assigned batches." }
    : eligible.length === 0
    ? {
        title: "No batches assigned",
        hint:
          batches.length === 0
            ? "The server returned no batches for your account. Progress reports appear once you are assigned to an active or completed batch."
            : `You have ${batches.length} batch${batches.length === 1 ? "" : "es"}, but none is active or completed (status: ${Array.from(new Set(batches.map((r) => String(r.status ?? "unknown")))).join(", ")}).`,
      }
    : !institutionEff
    ? { title: "Select an institution", hint: "Choose an institution, then a batch, to see progress." }
    : hasFilters
    ? { title: "Nothing matches your filters", hint: "Try adjusting your search or clearing the active filters." }
    : { title: "No trainees found", hint: "Trainees appear here once they are enrolled in this batch." };

  return (
    <div>
      <div className="border-b border-[#E5E7EB] bg-white px-4 py-3" role="group" aria-label="Progress report selection">
        <div className="flex flex-wrap items-end gap-x-3 gap-y-2.5">
          <div className="w-full sm:w-[220px]">
            <FieldLabel htmlFor="prog-institution">Institution</FieldLabel>
            <DropdownSelect
              id="prog-institution"
              className="h-9 text-[13px]"
              disabled={institutions.length === 0}
              value={institutionEff}
              onValueChange={(val) => {
                if (!val) return;
                setInstitutionId(val);
                setBatchId(""); // revalidated: falls back to the first eligible batch (active preferred)
              }}
              placeholder={batchesLoaded ? (institutions.length === 0 ? "No batches assigned" : "Select institution") : "Loading..."}
              options={institutions.map((i) => ({ value: i.id, label: i.name }))}
            />
          </div>
          <div className="w-full sm:w-[260px]">
            <FieldLabel htmlFor="prog-batch">Batch</FieldLabel>
            <DropdownSelect
              id="prog-batch"
              className="h-9 text-[13px]"
              disabled={!institutionEff}
              value={batchEff}
              onValueChange={(val) => val && setBatchId(val)}
              placeholder="Select batch"
              options={institutionBatches.map((b) => ({
                value: b.id,
                label: b.name,
                description: b.status === "COMPLETED" ? "Completed" : "Active",
              }))}
            />
          </div>
          <DownloadButton
            busy={download.busy}
            disabled={!batchEff}
            onClick={() => download.run(progressExportPath(batchEff), "Progress_report.xlsx")}
          />
        </div>
        <p className="mt-2 text-[12px] text-[#64748B]">
          Attendance and progress are for the selected batch only. The Excel report always contains every trainee of the
          batch; search and status only narrow the table.
        </p>
      </div>

      <ReportKpiStrip
        loading={Boolean(batchEff) && report.loading && !report.data}
        items={
          batchEff && (report.data || report.loading)
            ? [
                { label: "Total trainees", value: report.data?.summary.totalTrainees ?? 0, icon: Users, iconClass: "text-[#DE896A]" },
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
        rowHeight={52}
        actionsWidth={122}
        actionsHeaderClass="[&_.ag-header-cell-label]:justify-end"
        containerClassName={containerClass}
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
            filtersActive={Boolean(status)}
            filters={
              <div className="w-full sm:w-[138px]">
                <DropdownSelect
                  className="h-9 text-[13px]"
                  aria-label="Status filter"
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
          <Button asChild variant="outline" size="sm" className="h-[30px] rounded-[6px] px-2.5 text-[12.5px] font-medium">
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
  const [batchId, setBatchId] = useState("");
  const [search, setSearch] = useState("");

  // Completed = the batch's own lifecycle status (never inferred from its end date).
  const completed = useMemo(
    () =>
      batches
        .map(batchOf)
        .filter((b) => b.id && b.status === "COMPLETED")
        .sort((x, y) => x.institutionName.localeCompare(y.institutionName) || x.name.localeCompare(y.name)),
    [batches]
  );
  const multipleInstitutions = new Set(completed.map((b) => b.institutionId)).size > 1;
  const batch: BatchOption | undefined = completed.find((b) => b.id === batchId) ?? (completed.length === 1 ? completed[0] : undefined);
  const batchEff = batch?.id ?? "";

  const report = useBatchReport<CertificateReport>(getCertificateReport, batchEff, refreshKey, "The certificate report could not be loaded.");
  const download = useDownload("Certificate report");

  const needle = search.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      (report.data?.rows ?? []).filter(
        (r) => !needle || r.name.toLowerCase().includes(needle) || r.registrationNumber.toLowerCase().includes(needle)
      ),
    [report.data, needle]
  );
  const paging = usePaging(filtered.length, `${batchEff}|${needle}`);
  const pageRows = filtered.slice(paging.from, paging.from + paging.size);

  const columns: Column<CertificateReportRow>[] = [
    {
      key: "registrationNumber",
      header: "Registration no.",
      minWidth: 140,
      maxWidth: 200,
      flex: 0.9,
      cell: (r) => <span className="truncate text-[13px] tabular-nums text-[#102747]">{r.registrationNumber || "—"}</span>,
    },
    {
      key: "name",
      header: "Trainee name",
      minWidth: 190,
      flex: 1.6,
      tooltipValue: (r) => r.name,
      cell: (r) => <span className="block w-full truncate text-[13px] font-medium text-[#142B49]">{r.name}</span>,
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

  const noCompleted = batchesLoaded && completed.length === 0;
  const empty = batchesError
    ? { title: "Batches could not be loaded", hint: batchesError }
    : !batchesLoaded
    ? { title: "Loading batches...", hint: "Fetching your assigned batches." }
    : noCompleted
    ? { title: "No completed batches yet", hint: "Certificate reports will be available once your assigned batches are completed." }
    : !batchEff
    ? { title: "Select a completed batch", hint: "Choose a completed batch to see who has received a certificate." }
    : needle
    ? { title: "Nothing matches your search", hint: "Try a different name or registration number." }
    : { title: "No trainees found", hint: "This batch has no applicable trainees." };

  return (
    <div>
      <div className="border-b border-[#E5E7EB] bg-white px-4 py-3" role="group" aria-label="Certificate report selection">
        <div className="flex flex-wrap items-end gap-x-3 gap-y-2.5">
          <div className="w-full sm:w-[300px]">
            <FieldLabel htmlFor="cert-batch">Completed batch</FieldLabel>
            <DropdownSelect
              id="cert-batch"
              className="h-9 text-[13px]"
              disabled={completed.length === 0}
              value={batchEff}
              onValueChange={(val) => val && setBatchId(val)}
              placeholder={!batchesLoaded ? "Loading..." : completed.length === 0 ? "No completed batches" : "Select completed batch"}
              options={completed.map((b) => ({
                value: b.id,
                label: multipleInstitutions ? `${b.name} — ${b.institutionName}` : b.name,
                description: b.code || undefined,
              }))}
            />
          </div>
          <div className="w-full sm:w-[240px]">
            <FieldLabel htmlFor="cert-institution">Institution</FieldLabel>
            <Input
              id="cert-institution"
              readOnly
              tabIndex={-1}
              value={batch?.institutionName ?? ""}
              placeholder="Shown for the selected batch"
              className="h-9 cursor-default bg-[#F8FAFC] text-[13px] text-[#142B49]"
            />
          </div>
          <DownloadButton
            busy={download.busy}
            disabled={!batchEff}
            onClick={() => download.run(certificatesExportPath(batchEff), "Certificates_report.xlsx")}
          />
        </div>
        <p className="mt-2 text-[12px] text-[#64748B]">
          Every applicable trainee of the completed batch is listed, with or without a certificate. The Excel report
          contains the same complete list.
        </p>
      </div>

      <ReportKpiStrip
        loading={Boolean(batchEff) && report.loading && !report.data}
        items={
          batchEff && (report.data || report.loading)
            ? [
                { label: "Total trainees", value: report.data?.summary.totalTrainees ?? 0, icon: Users, iconClass: "text-[#DE896A]" },
                { label: "Certificates issued", value: report.data?.summary.issued ?? 0, icon: Award, iconClass: "text-[#10B981]" },
                { label: "Certificates not issued", value: report.data?.summary.notIssued ?? 0, icon: UserX, iconClass: "text-[#F59E0B]" },
              ]
            : []
        }
      />

      <DataTable<CertificateReportRow>
        caption="Certificate status"
        columns={columns}
        rows={batchEff ? pageRows : []}
        rowKey={(r) => r.registrationNumber}
        rowHeight={48}
        containerClassName={containerClass}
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
