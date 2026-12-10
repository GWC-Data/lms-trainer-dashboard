"use client";

import Link from "next/link";
import { ArrowUpRight, Award, SearchX, UserCheck, UserX, Users } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { DropdownSelect } from "@/components/ui/Select";
import { DataTable, type Column } from "@/components/data/DataTable";
import { StatusBadge } from "@/components/data/StatusBadge";
import { formatPercent } from "@/features/detail/columns";
import { formatDateOnly } from "@/lib/dateOnly";
import {
  certificatesExportPath,
  progressExportPath,
  type CertificateReportRow,
  type CertificateReportSummary,
  type ProgressReportRow,
  type ProgressReportSummary,
} from "@/services/pages/reports";
import {
  AcademicScopeFields,
  DownloadReportButton,
  ReportFilterCard,
  ReportTableToolbar,
  RetryBatchesNote,
  useReportDownload,
  useReportPage,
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

export function ProgressReportPanel() {
  const report = useReportPage<ProgressReportRow, ProgressReportSummary>("progress", {
    prefix: "prog.",
    filterKeys: ["status"],
  });
  const { query, summary: data, batchEff, allBatches, eligible, batchesLoaded, batchesError } = report;
  const loading = Boolean(batchEff) && report.loading;
  const download = useReportDownload("Progress report");
  const hasFilters = report.hasFilters;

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
  const tableError = batchEff ? report.error : "";

  return (
    <div className="space-y-3.5">
      <ReportFilterCard
        ariaLabel="Progress report selection"
        hint="Progress and attendance metrics reflect the selected active, ended, or completed batch."
        tooltip="Search and trainee status narrow the on-screen table only. The Excel download includes the complete batch roster."
        actionNote={<RetryBatchesNote report={report} />}
      >
        <div className="flex flex-1 flex-wrap items-end gap-3">
          <AcademicScopeFields
            report={report}
            idPrefix="prog"
            emptyInstitutionPlaceholder={noEligibleBatches ? "No eligible batches" : "No batches assigned"}
            emptyBatchPlaceholder="No eligible batches"
          />

          <DownloadReportButton
            busy={download.busy}
            disabled={!batchEff}
            onClick={() => download.run(progressExportPath(batchEff), "Progress_report.xlsx")}
          />
        </div>
      </ReportFilterCard>

      <ReportKpiStrip
        loading={loading && !data}
        items={
          batchEff && (data || loading)
            ? [
                {
                  label: "Total trainees",
                  value: data?.totalTrainees ?? 0,
                  icon: Users,
                  iconClass: "text-[#DE896A]",
                },
                {
                  label: "Average attendance",
                  value: formatPercent(data?.averageAttendancePct) || "—",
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
        rows={batchEff ? report.rows : []}
        rowKey={(r) => r.id}
        rowHeight={46}
        actionsWidth={124}
        actionsHeaderClass="[&_.ag-header-cell-label]:justify-end"
        containerClassName={gridContainerClass}
        footerClassName="min-h-[44px] px-3 py-2"
        toolbar={
          <ReportTableToolbar
            id="prog-search"
            placeholder="Search name or registration no."
            search={query.searchInput}
            onSearch={query.setSearchInput}
            disabled={!batchEff}
            loading={loading}
            onRefresh={report.retry}
            caption="progress report"
            filters={
              <div className="w-[136px]">
                <DropdownSelect
                  className="h-9 rounded-[6px] text-[14px] max-sm:min-h-11"
                  aria-label="Status filter"
                  disabled={!batchEff}
                  value={report.status}
                  onValueChange={report.setStatus}
                  placeholder="All statuses"
                  options={TRAINEE_STATUS_OPTIONS}
                />
              </div>
            }
          />
        }
        loading={loading && !data}
        error={tableError}
        onRetry={report.retry}
        emptyTitle={empty.title}
        emptyHint={empty.hint}
        emptyIcon={hasFilters && batchEff ? SearchX : Users}
        emptyAction={
          batchesError ? (
            <Button variant="outline" size="sm" onClick={report.retry}>
              Try again
            </Button>
          ) : hasFilters && batchEff ? (
            <Button variant="outline" size="sm" onClick={report.clearFilters}>
              Clear filters
            </Button>
          ) : undefined
        }
        page={query.page}
        totalPages={Math.max(1, query.meta.totalPages)}
        totalRecords={query.meta.totalRecords}
        onPage={query.setPage}
        pageSize={query.limit}
        onPageSize={query.setLimit}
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

export function CertificatesReportPanel() {
  const report = useReportPage<CertificateReportRow, CertificateReportSummary>("certificates", { prefix: "cert." });
  const { query, summary: data, batchEff, allBatches, eligible, batchesLoaded, batchesError } = report;
  const loading = Boolean(batchEff) && report.loading;
  const download = useReportDownload("Certificate report");
  const needle = query.search;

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
        actionNote={<RetryBatchesNote report={report} />}
      >
        <div className="flex flex-1 flex-wrap items-end gap-3">
          <AcademicScopeFields
            report={report}
            idPrefix="cert"
            batchLabel="Completed batch"
            emptyInstitutionPlaceholder={noCompleted ? "No completed batches" : "No batches assigned"}
            emptyBatchPlaceholder="No completed batches"
          />

          <DownloadReportButton
            busy={download.busy}
            disabled={!batchEff}
            onClick={() => download.run(certificatesExportPath(batchEff), "Certificates_report.xlsx")}
          />
        </div>
      </ReportFilterCard>

      <ReportKpiStrip
        loading={loading && !data}
        items={
          batchEff && (data || loading)
            ? [
                {
                  label: "Total trainees",
                  value: data?.totalTrainees ?? 0,
                  icon: Users,
                  iconClass: "text-[#DE896A]",
                },
                {
                  label: "Certificates issued",
                  value: data?.issued ?? 0,
                  icon: Award,
                  iconClass: "text-[#10B981]",
                },
                {
                  label: "Not issued",
                  value: data?.notIssued ?? 0,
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
        rows={batchEff ? report.rows : []}
        rowKey={(r) => r.id}
        rowHeight={46}
        containerClassName={gridContainerClass}
        footerClassName="min-h-[44px] px-3 py-2"
        toolbar={
          <ReportTableToolbar
            id="cert-search"
            placeholder="Search name or registration no."
            search={query.searchInput}
            onSearch={query.setSearchInput}
            disabled={!batchEff}
            loading={loading}
            onRefresh={report.retry}
            caption="certificate report"
          />
        }
        loading={loading && !data}
        error={batchEff ? report.error : ""}
        onRetry={report.retry}
        emptyTitle={empty.title}
        emptyHint={empty.hint}
        emptyIcon={needle && batchEff ? SearchX : Award}
        emptyAction={
          batchesError ? (
            <Button variant="outline" size="sm" onClick={report.retry}>
              Try again
            </Button>
          ) : needle && batchEff ? (
            <Button variant="outline" size="sm" onClick={query.clearSearch}>
              Clear search
            </Button>
          ) : undefined
        }
        page={query.page}
        totalPages={Math.max(1, query.meta.totalPages)}
        totalRecords={query.meta.totalRecords}
        onPage={query.setPage}
        pageSize={query.limit}
        onPageSize={query.setLimit}
      />
    </div>
  );
}
