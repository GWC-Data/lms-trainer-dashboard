"use client";

import { CalendarClock, ClipboardList, Users } from "lucide-react";
import { DatePicker } from "@/components/ui/date-picker";
import { dateOnly, formatDateOnly } from "@/lib/dateOnly";
import {
  attendanceExportPath,
  type AttendanceReportRow,
  type AttendanceReportSummary,
} from "@/services/pages/reports";
import { AttendanceMatrixTable } from "./AttendanceMatrixTable";
import {
  AcademicScopeFields,
  DownloadReportButton,
  ReportFilterCard,
  ReportFilterField,
  RetryBatchesNote,
  useReportDownload,
  useReportPage,
} from "./ReportFilterLayout";
import { ReportKpiStrip } from "./ReportKpiStrip";

const MAX_RANGE_MESSAGE = "The date range cannot exceed 366 days. Choose a shorter range.";

const addDaysYmd = (ymd: string, days: number): string => {
  if (!ymd) return "";
  const d = new Date(`${ymd}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return "";
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

export function AttendanceReportPanel() {
  const report = useReportPage<AttendanceReportRow, AttendanceReportSummary>("attendance", {
    prefix: "att.",
    filterKeys: ["startDate", "endDate"],
    resetKeys: ["startDate", "endDate"],
    defaultLimit: 20,
  });
  const { query, summary, batch, batchEff, allBatches, eligible, batchesLoaded, batchesError } = report;
  const download = useReportDownload("Attendance report");

  const todayYmd = dateOnly(new Date());
  const attMin = batch ? dateOnly(batch.startDate) : "";
  const attEnd = batch ? dateOnly(batch.endDate) : "";
  const attNotStarted = Boolean(attMin && attMin > todayYmd);
  const attMax = attEnd ? (attEnd < todayYmd ? attEnd : todayYmd) : todayYmd;
  const attSevenDaysBack = attMax ? addDaysYmd(attMax, -6) : "";
  const attBatchEnded = Boolean(attEnd && attEnd < todayYmd);
  const attDefaultFrom =
    attBatchEnded && attMin
      ? attMin
      : attMin && attSevenDaysBack && attSevenDaysBack < attMin
      ? attMin
      : attSevenDaysBack;
  const attRangeReady = Boolean(batchEff) && !attNotStarted && Boolean(attMax);
  const attFrom = query.filters.startDate ?? "";
  const attTo = query.filters.endDate ?? "";

  const attFromEff = !attRangeReady
    ? ""
    : attFrom && (!attMin || attFrom >= attMin) && attFrom <= attMax
    ? attFrom
    : attDefaultFrom;

  const attToEff = !attRangeReady ? "" : attTo && attTo >= attFromEff && attTo <= attMax ? attTo : attMax;

  const attEnabled = Boolean(batchEff && attFromEff && attToEff);
  const matrixLoading = attEnabled && report.loading;
  const matrixError = summary?.rangeTooLong ? MAX_RANGE_MESSAGE : report.error;

  const handleFromDateChange = (nextFrom: string) => {
    const pullTo = Boolean(nextFrom && attToEff && nextFrom > attToEff);
    query.setFilterValues(
      pullTo ? { startDate: nextFrom, endDate: nextFrom <= attMax ? nextFrom : attMax } : { startDate: nextFrom }
    );
  };

  const handleToDateChange = (nextTo: string) => {
    const pullFrom = Boolean(nextTo && attFromEff && nextTo < attFromEff);
    query.setFilterValues(
      pullFrom ? { endDate: nextTo, startDate: attMin && nextTo < attMin ? attMin : nextTo } : { endDate: nextTo }
    );
  };

  const downloadAttendanceReport = () => {
    if (!attEnabled) return;
    const code = String(batch?.code || batch?.name || "batch").replace(/[^A-Za-z0-9_-]/g, "");
    void download.run(
      attendanceExportPath(batchEff, attFromEff, attToEff),
      `Attendance_${code}_${attFromEff}_to_${attToEff}.xlsx`
    );
  };

  return (
    <>
      <ReportFilterCard
        ariaLabel="Attendance report selection"
        hint={
          attNotStarted
            ? `Scheduled to start on ${formatDateOnly(attMin)}. Attendance opens from that date.`
            : "Date range defaults to the batch schedule (Asia/Kolkata)."
        }
        tooltip="The table previews up to 10 selected dates; when more than 10 dates are selected, the latest 5 appear here while the Excel export includes every date in range."
        actionNote={<RetryBatchesNote report={report} />}
      >
        <div className="flex flex-1 flex-wrap items-end gap-3">
          <AcademicScopeFields
            report={report}
            idPrefix="att"
            emptyInstitutionPlaceholder={allBatches.length === 0 ? "No batches assigned" : "No eligible batches"}
          />

          <ReportFilterField htmlFor="att-from" label="From date" className="w-full sm:w-[calc(50%-6px)] lg:w-[148px]">
            <DatePicker
              id="att-from"
              value={attFromEff}
              onChange={handleFromDateChange}
              min={attMin || undefined}
              max={attToEff || attMax || undefined}
              disabled={!attRangeReady}
              placeholder="From date"
            />
          </ReportFilterField>

          <ReportFilterField htmlFor="att-to" label="To date" className="w-full sm:w-[calc(50%-6px)] lg:w-[148px]">
            <DatePicker
              id="att-to"
              value={attToEff}
              onChange={handleToDateChange}
              min={attFromEff || attMin || undefined}
              max={attMax || undefined}
              disabled={!attRangeReady}
              placeholder="To date"
            />
          </ReportFilterField>

          <DownloadReportButton busy={download.busy} disabled={!attEnabled} onClick={downloadAttendanceReport} />
        </div>
      </ReportFilterCard>

      <ReportKpiStrip
        loading={matrixLoading && !summary}
        items={
          attEnabled && (summary || matrixLoading)
            ? [
                {
                  label: "Total trainees",
                  value: summary?.trainees ?? 0,
                  icon: Users,
                  iconClass: "text-[#DE896A]",
                },
                {
                  label: "Total sessions",
                  value: summary?.sessions ?? 0,
                  icon: CalendarClock,
                  iconClass: "text-[#6366F1]",
                },
                {
                  label: "Attendance records",
                  value: summary?.attendanceRecords ?? 0,
                  icon: ClipboardList,
                  iconClass: "text-[#10B981]",
                },
              ]
            : []
        }
      />

      <AttendanceMatrixTable
        batchName={batch?.name ?? ""}
        rows={attEnabled ? report.rows : []}
        summary={attEnabled ? summary : null}
        search={query.searchInput}
        onSearch={query.setSearchInput}
        page={query.page}
        totalPages={Math.max(1, query.meta.totalPages)}
        totalRecords={query.meta.totalRecords}
        pageSize={query.limit}
        onPage={query.setPage}
        onPageSize={query.setLimit}
        loading={matrixLoading}
        error={matrixError}
        onRetry={report.retry}
        onRefresh={report.retry}
        disabled={!attEnabled}
        isErrorState={Boolean(batchesError)}
        isNotStartedState={Boolean(batchEff && attNotStarted)}
        emptyTitle={
          batchesError
            ? "Batches could not be loaded"
            : !batchesLoaded
            ? "Loading batches..."
            : eligible.length === 0
            ? allBatches.length === 0
              ? "No batches assigned"
              : "No eligible batches available"
            : !batchEff
            ? "Select a batch"
            : "Batch has not started yet"
        }
        emptyHint={
          batchesError
            ? `${batchesError} Reload or retry loading batches.`
            : !batchesLoaded
            ? "Fetching your assigned batches."
            : eligible.length === 0
            ? "Attendance reports appear once you are assigned to an eligible batch."
            : !batchEff
            ? "Choose an institution, course, and batch to view attendance."
            : `Attendance reporting opens on ${formatDateOnly(attMin)}.`
        }
      />
    </>
  );
}
