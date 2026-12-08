"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Clock, Eye, History, Pencil, RefreshCw, Search, SearchX, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import { DropdownSelect } from "@/components/ui/Select";
import { Skeleton } from "@/components/ui/Skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ResponsiveFilters } from "@/components/data/ResponsiveFilters";
import { DataTable, type Column } from "@/components/data/DataTable";
import { StatusBadge } from "@/components/data/StatusBadge";
import { useListQuery } from "@/hooks/useListQuery";
import { listAll, mutate } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { apiErrorMessage } from "@/lib/apiErrors";
import { onDataChanged } from "@/lib/dataEvents";
import { dateOnly, formatDateOnly } from "@/lib/dateOnly";
import { cn } from "@/lib/utils";
import { AttendanceTiles } from "./AttendanceTiles";
import { ATTENDANCE_STATUS_STYLES } from "./statusStyles";
import { apiClient } from "@/services/api/apiClient";
import { useAppSelector } from "@/store/hooks";

const hm = (value: unknown): string => String(value ?? "").slice(0, 5);
const num = (value: unknown): number => Number(value ?? 0) || 0;
const fullName = (row: Row): string =>
  [row.firstName, row.lastName].filter(Boolean).join(" ") || String(row.traineeName ?? "—");

const STATUS_CHOICES = ["PRESENT", "ABSENT", "LATE", "EXCUSED"];

export default function AttendanceHistory({
  initialFilter,
  onEdit,
}: {
  /** Opens the session in Take attendance for editing; omitted when the trainer cannot take attendance. */
  onEdit?: (session: Row) => void;
  /** Opens the list already filtered (e.g. from "Attendance already taken" on Take attendance). */
  initialFilter?: { institutionId?: string; batchId?: string; date?: string };
}) {
  const permissions = useAppSelector((state) => state.auth.user?.permissions ?? []);
  const canCorrect = permissions.includes("attendance:correct");

  // Authorised batches -> institution and batch filters (no extra permission needed).
  const [batches, setBatches] = useState<Row[]>([]);
  useEffect(() => {
    let cancelled = false;
    listAll("/batches")
      .then((rows) => {
        if (!cancelled) setBatches(rows);
      })
      .catch(() => {
        if (!cancelled) setBatches([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const institutions = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of batches) {
      const id = String(b.institutionId ?? "");
      if (id) map.set(id, String(b.institutionName ?? "Institution"));
    }
    return [...map.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [batches]);

  const [institutionId, setInstitutionId] = useState(initialFilter?.institutionId ?? "");
  const [batchId, setBatchId] = useState(initialFilter?.batchId ?? "");
  const [date, setDate] = useState(initialFilter?.date ?? "");
  const [searchInput, setSearchInput] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  useEffect(() => {
    const id = window.setTimeout(() => {
      setSearchTerm(searchInput.trim());
      setPage(1);
    }, 400);
    return () => window.clearTimeout(id);
  }, [searchInput]);

  const visibleBatches = useMemo(
    () => (institutionId ? batches.filter((b) => String(b.institutionId) === institutionId) : batches),
    [batches, institutionId]
  );

  // The date filter only offers days inside the chosen batch's run; with no batch chosen, the span of the batches shown.
  const dateWindow = useMemo(() => {
    const picked = visibleBatches.filter((b) => String(b.id) === batchId);
    const pool = picked.length > 0 ? picked : visibleBatches;
    let min = "";
    let max = "";
    for (const b of pool) {
      const start = dateOnly(b.startDate);
      const end = dateOnly(b.endDate);
      if (start && (!min || start < min)) min = start;
      if (end && (!max || end > max)) max = end;
    }
    return { min: min || undefined, max: max || undefined };
  }, [visibleBatches, batchId]);

  const sessions = useListQuery(
    "/attendance/sessions",
    {
      institutionId: institutionId || undefined,
      batchId: batchId || undefined,
      date: date || undefined,
      search: searchTerm || undefined,
      // History = attendance actually taken; sessions that were only scheduled on the calendar are not listed.
      hasRecords: "true",
      sortBy: "sessionDate",
      sortOrder: "DESC",
    },
    page,
    pageSize,
    true
  );

  const [viewing, setViewing] = useState<Row | null>(null);
  const hasFilters = Boolean(institutionId || batchId || date || searchTerm);

  const clearFilters = () => {
    setSearchInput("");
    setSearchTerm("");
    setInstitutionId("");
    setBatchId("");
    setDate("");
    setPage(1);
  };

  const columns: Column[] = [
    {
      key: "sessionDate",
      header: "Date",
      width: 112,
      minWidth: 106,
      cell: (row) => (
        <span className="whitespace-nowrap text-[13px] font-medium tabular-nums text-[#142B49]">
          {formatDateOnly(row.sessionDate) || "—"}
        </span>
      ),
    },
    {
      key: "institutionName",
      header: "Institution",
      minWidth: 110,
      maxWidth: 9999,
      flex: 3,
      tooltipValue: (row) => String(row.institutionName ?? ""),
      cell: (row) => <span className="block w-full truncate text-[13px] text-[#142B49]">{String(row.institutionName ?? "—")}</span>,
    },
    {
      key: "batchName",
      header: "Batch",
      minWidth: 120,
      maxWidth: 9999,
      flex: 3,
      tooltipValue: (row) => String(row.batchName ?? ""),
      cell: (row) => <span className="block w-full truncate text-[13px] font-medium text-[#142B49]">{String(row.batchName ?? "—")}</span>,
    },
    {
      key: "time",
      header: "Time",
      width: 112,
      minWidth: 106,
      cell: (row) => (
        <span className="whitespace-nowrap text-[13px] tabular-nums text-[#334155]">
          {hm(row.startTime)}
          {row.endTime ? ` – ${hm(row.endTime)}` : ""}
        </span>
      ),
    },
    ...(
      [
        ["marked", "Total", "markedCount", null],
        ["present", "Present", "presentCount", ATTENDANCE_STATUS_STYLES.PRESENT],
        ["absent", "Absent", "absentCount", ATTENDANCE_STATUS_STYLES.ABSENT],
        ["late", "Late", "lateCount", ATTENDANCE_STATUS_STYLES.LATE],
        ["excused", "Excused", "excusedCount", ATTENDANCE_STATUS_STYLES.EXCUSED],
      ] as const
    ).map(
      ([key, header, field, tone]): Column => ({
        key,
        header,
        align: "right",
        width: key === "marked" ? 68 : 84,
        minWidth: 66,
        cell: (row) => {
          const value = num(row[field]);
          const zero = String(value) === "0";
          return (
            <span
              className={cn(
                "inline-flex min-w-[28px] items-center justify-center rounded-[6px] px-1.5 py-0.5 text-[13px] font-medium tabular-nums",
                tone === null ? "text-[#142B49]" : zero ? "text-[#94A3B8]" : cn(tone.text, tone.tile.split(" ").filter((c) => c.startsWith("bg-")).join(" "))
              )}
            >
              {value}
            </span>
          );
        },
      })
    ),
    {
      key: "status",
      header: "Status",
      width: 118,
      minWidth: 110,
      cell: (row) => <StatusBadge status={row.status} showDot />,
    },
  ];

  const toolbar = (
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center xl:flex-nowrap">
      <div className="w-full min-w-0 sm:w-auto sm:min-w-[220px] sm:flex-1">
        <label htmlFor="hist-search" className="sr-only">
          Search attendance history
        </label>
        <Input
          id="hist-search"
          type="search"
          placeholder="Search batch or topic"
          className="h-11 text-[13px]"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
        />
      </div>
      <ResponsiveFilters
        activeCount={[institutionId, batchId, date, searchTerm].filter(Boolean).length}
        trailing={
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-11 w-11 shrink-0"
                onClick={() => sessions.reload()}
                disabled={sessions.loading}
                aria-label="Refresh attendance history"
              >
                <RefreshCw className={`h-4 w-4 ${sessions.loading ? "animate-spin text-[#DE896A] motion-reduce:animate-none" : ""}`} aria-hidden="true" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Refresh history</TooltipContent>
          </Tooltip>
        }
      >
        <div className="w-full sm:w-[220px] sm:shrink-0 xl:shrink xl:min-w-[150px]">
          <DropdownSelect
            className="h-11 text-[13px]"
            aria-label="Filter by institution"
            value={institutionId}
            onValueChange={(v) => {
              setInstitutionId(v);
              setBatchId("");
              setPage(1);
            }}
            placeholder="All institutions"
            options={[{ value: "", label: "All institutions" }, ...institutions.map((i) => ({ value: i.id, label: i.name }))]}
          />
        </div>
        <div className="w-full sm:w-[190px] sm:shrink-0 xl:shrink xl:min-w-[130px]">
          <DropdownSelect
            className="h-11 text-[13px]"
            aria-label="Filter by batch"
            value={batchId}
            onValueChange={(v) => {
              setBatchId(v);
              setPage(1);
            }}
            placeholder="All batches"
            options={[{ value: "", label: "All batches" }, ...visibleBatches.map((b) => ({ value: String(b.id), label: String(b.name) }))]}
          />
        </div>
        <div className="w-full sm:w-[170px] sm:shrink-0 xl:shrink xl:min-w-[130px]">
          <DatePicker
            id="hist-date"
            className="h-11"
            value={date}
            min={dateWindow.min}
            max={dateWindow.max}
            clearable
            placeholder="Any date"
            onChange={(v) => {
              setDate(v);
              setPage(1);
            }}
          />
        </div>
      </ResponsiveFilters>
    </div>
  );

  return (
    <>
      <DataTable
        caption="Attendance history"
        columns={columns}
        rows={sessions.rows}
        rowKey={(row) => String(row.id)}
        // Whole-row click opens the same register as "View attendance" (cancelled sessions have none).
        onRowClick={(row) => {
          if (String(row.status ?? "").toUpperCase() !== "CANCELLED") setViewing(row);
        }}
        rowHeight={48}
        toolbar={toolbar}
        loading={sessions.loading}
        error={sessions.error}
        onRetry={sessions.reload}
        emptyTitle={hasFilters ? "No matching attendance" : "No attendance submitted yet"}
        emptyHint={
          hasFilters
            ? "Try changing or clearing the filters."
            : "Submitted attendance registers appear here."
        }
        emptyIcon={hasFilters ? SearchX : History}
        emptyAction={
          hasFilters ? (
            <Button variant="outline" size="sm" onClick={clearFilters}>
              Clear filters
            </Button>
          ) : undefined
        }
        page={page}
        totalPages={sessions.totalPages}
        totalRecords={sessions.totalRecords}
        onPage={setPage}
        pageSize={pageSize}
        onPageSize={(size) => {
          setPageSize(size);
          setPage(1);
        }}
        footerClassName="min-h-[44px] px-3 py-2"
        actionsWidth={onEdit && canCorrect ? 96 : 64}
        actionsMinWidth={onEdit && canCorrect ? 92 : 60}
        actionsHeaderClass="[&_.ag-header-cell-label]:justify-end"
        actions={(row) =>
          String(row.status ?? "").toUpperCase() === "CANCELLED" ? null : (
            <div className="flex items-center justify-end gap-1.5">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    aria-label="View attendance"
                    onClick={() => setViewing(row)}
                    className="h-8 w-8 rounded-[6px] p-0 text-[#475569] hover:text-[#142B49]"
                  >
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>View attendance</TooltipContent>
              </Tooltip>
              {onEdit && canCorrect && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      aria-label="Edit attendance"
                      onClick={() => onEdit(row)}
                      className="h-8 w-8 rounded-[6px] p-0 text-[#475569] hover:text-[#142B49]"
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Edit attendance</TooltipContent>
                </Tooltip>
              )}
            </div>
          )
        }
      />

      <SessionRegisterDialog
        session={viewing}
        onClose={() => setViewing(null)}
      />
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------
// View attendance + corrections
// ---------------------------------------------------------------------------------------------------------

function SessionRegisterDialog({
  session,
  onClose,
}: {
  session: Row | null;
  onClose: () => void;
}) {
  const sessionId = session ? String(session.id) : "";
  const [records, setRecords] = useState<Row[] | null>(null);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  const [historyFor, setHistoryFor] = useState<Row | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const load = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false;
    setRecords(null);
    setError("");
    setPage(1);
    // Reads the whole register for the session (listAll follows pagination).
    listAll("/attendance/records", { sessionId, sortBy: "name", sortOrder: "ASC" })
      .then((rows) => {
        if (!cancelled) setRecords(rows);
      })
      .catch((cause) => {
        if (!cancelled) setError(apiErrorMessage(cause, "The register could not be loaded."));
      });
    return () => {
      cancelled = true;
    };
  }, [sessionId, tick]);

  useEffect(() => (sessionId ? onDataChanged(load, "/attendance/records") : undefined), [sessionId, load]);

  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      (records ?? []).filter(
        (r) => !needle || fullName(r).toLowerCase().includes(needle) || String(r.registrationNumber ?? "").toLowerCase().includes(needle)
      ),
    [records, needle]
  );
  const hasCorrections = (records ?? []).some((r) => num(r.correctionCount) > 0);
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageStart = (currentPage - 1) * pageSize;
  const pageRecords = filtered.slice(pageStart, pageStart + pageSize);

  const counts = useMemo(() => {
    const c = { total: 0, present: 0, absent: 0, late: 0, excused: 0 };
    for (const r of records ?? []) {
      c.total += 1;
      const key = String(r.status ?? "").toLowerCase() as "present" | "absent" | "late" | "excused";
      if (key in c) c[key] += 1;
    }
    return c;
  }, [records]);

  const meta = session
    ? [
        { icon: CalendarDays, text: formatDateOnly(session.sessionDate) },
        { icon: Clock, text: `${hm(session.startTime)}${session.endTime ? ` – ${hm(session.endTime)}` : ""}` },
        ...(session.createdByName ? [{ icon: UserRound, text: `Submitted by ${String(session.createdByName)}` }] : []),
      ]
    : [];

  return (
    <>
      <Dialog open={Boolean(session)} onOpenChange={(open) => !open && onClose()}>
        <DialogContent onOpenAutoFocus={(e) => e.preventDefault()} className="max-h-[min(88dvh,820px)] min-h-[320px] w-[calc(100vw-1.5rem)] max-w-[1000px] gap-0 rounded-[12px] p-0">
          <DialogHeader className="shrink-0 space-y-2 border-b border-[#EEF1F5] px-5 pb-4 pt-5 pr-14 sm:px-6">
            <div className="flex flex-wrap items-center gap-2.5">
              <DialogTitle className="text-[18px] font-semibold leading-6 text-[#142B49]">
                {session ? String(session.batchName ?? "Attendance") : ""}
              </DialogTitle>
              <StatusBadge status={session?.status} />
            </div>
            <DialogDescription className="text-[13px] leading-5 text-[#64748B]">
              {session ? [String(session.institutionName ?? ""), String(session.courseName ?? "")].filter(Boolean).join(" · ") : ""}
            </DialogDescription>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-[#475569]">
              {meta.map(({ icon: Icon, text }) => (
                <span key={text} className="inline-flex items-center gap-1.5">
                  <Icon className="h-3.5 w-3.5 text-[#94A3B8]" aria-hidden="true" />
                  {text}
                </span>
              ))}
            </div>
          </DialogHeader>

          <div className="shrink-0 space-y-3 border-b border-[#EEF1F5] bg-[#FAFBFC] px-5 py-3.5 sm:px-6">
            <AttendanceTiles counts={counts} />
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" aria-hidden="true" />
              <Input
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search trainee or registration no."
                aria-label="Search trainees"
                className="h-9 bg-white pl-9 text-[13px]"
              />
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-auto">
            {error ? (
              <div role="alert" className="flex items-center gap-3 px-6 py-6 text-[13px] text-destructive">
                {error}
                <Button variant="outline" size="sm" onClick={load}>
                  Retry
                </Button>
              </div>
            ) : records === null ? (
              <div className="space-y-2 p-5" role="status" aria-label="Loading register">
                {[0, 1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-10 w-full rounded-[8px]" />
                ))}
              </div>
            ) : records.length === 0 ? (
              <p className="px-6 py-12 text-center text-[13px] text-[#64748B]">No attendance was recorded for this session.</p>
            ) : filtered.length === 0 ? (
              <p className="px-6 py-12 text-center text-[13px] text-[#64748B]">No trainees match your search.</p>
            ) : (
              <table className="w-full min-w-[560px] text-left text-[13px]">
                <thead className="sticky top-0 z-10 bg-white text-[11.5px] font-medium uppercase tracking-wide text-[#64748B] shadow-[0_1px_0_#EEF1F5]">
                  <tr className="h-10">
                    <th className="w-[52px] py-0 pl-5 pr-2 font-medium sm:pl-6">#</th>
                    <th className="px-3 font-medium">Trainee</th>
                    <th className="hidden px-3 font-medium md:table-cell">Registration no.</th>
                    <th className="w-[120px] px-3 font-medium">Status</th>
                    <th className="px-3 font-medium">Remarks</th>
                    {hasCorrections && <th className="w-[120px] px-3 pr-5 text-right font-medium sm:pr-6">History</th>}
                  </tr>
                </thead>
                <tbody>
                  {pageRecords.map((record, index) => {
                    const corrections = num(record.correctionCount);
                    const name = fullName(record);
                    return (
                      <tr key={String(record.id)} className="border-t border-[#F1F5F9] transition-colors hover:bg-[#FAFBFC]">
                        <td className="py-2.5 pl-5 pr-2 tabular-nums text-[#94A3B8] sm:pl-6">{pageStart + index + 1}</td>
                        <td className="px-3 py-2.5">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              aria-hidden="true"
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FBEDE8] text-[11.5px] font-semibold text-[#B45339]"
                            >
                              {initials(name)}
                            </span>
                            <div className="min-w-0">
                              <span className="block truncate font-medium text-[#142B49]">{name}</span>
                              <span className="block truncate text-[11.5px] tabular-nums text-[#94A3B8] md:hidden">
                                {String(record.registrationNumber ?? "")}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="hidden px-3 py-2.5 tabular-nums text-[#475569] md:table-cell">
                          {String(record.registrationNumber ?? "—")}
                        </td>
                        <td className="px-3 py-2.5">
                          <StatusBadge status={record.status} className="text-[11.5px]" />
                        </td>
                        <td className="max-w-[260px] px-3 py-2.5 text-[12.5px] text-[#475569]">
                          <span className="line-clamp-2 break-words">{String(record.remarks ?? "") || "—"}</span>
                        </td>
                        {hasCorrections && (
                          <td className="px-3 py-2.5 pr-5 text-right sm:pr-6">
                            {corrections > 0 && (
                              <button
                                type="button"
                                onClick={() => setHistoryFor(record)}
                                className="rounded-full bg-amber-50 px-2 py-0.5 text-[11.5px] font-medium text-amber-800 hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
                                aria-label={`View ${corrections} correction${corrections === 1 ? "" : "s"} for ${name}`}
                              >
                                {corrections} edited
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {records !== null && records.length > 0 && (
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-[#EEF1F5] bg-white px-5 py-3 text-[12.5px] text-[#64748B] sm:px-6">
              <div className="flex items-center gap-3">
                <span className="tabular-nums">
                  {filtered.length === 0 ? 0 : pageStart + 1}–{Math.min(pageStart + pageSize, filtered.length)} of {filtered.length}
                </span>
                <label className="flex items-center gap-1.5">
                  <span className="text-[12px]">Rows</span>
                  <select
                    aria-label="Rows per page"
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setPage(1);
                    }}
                    className="h-8 rounded-[6px] border border-[#E5E7EB] bg-white px-1.5 text-[12.5px] text-[#142B49] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
                  >
                    {[10, 25, 50, 100].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <nav aria-label="Register pages" className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label="Previous page"
                  disabled={currentPage <= 1}
                  onClick={() => setPage(currentPage - 1)}
                  className="h-8 w-8 rounded-[6px] p-0"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </Button>
                {pageWindow(currentPage, totalPages).map((entry, i) =>
                  entry === null ? (
                    <span key={`gap-${i}`} className="px-1 text-[#94A3B8]" aria-hidden="true">
                      …
                    </span>
                  ) : (
                    <button
                      key={entry}
                      type="button"
                      onClick={() => setPage(entry)}
                      aria-label={`Page ${entry}`}
                      aria-current={entry === currentPage ? "page" : undefined}
                      className={cn(
                        "h-8 min-w-8 rounded-[6px] px-2 text-[12.5px] font-medium tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]",
                        entry === currentPage ? "bg-[#DE896A] text-white" : "text-[#475569] hover:bg-[#F1F5F9]"
                      )}
                    >
                      {entry}
                    </button>
                  )
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label="Next page"
                  disabled={currentPage >= totalPages}
                  onClick={() => setPage(currentPage + 1)}
                  className="h-8 w-8 rounded-[6px] p-0"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </nav>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <CorrectionHistoryDialog record={historyFor} onClose={() => setHistoryFor(null)} />
    </>
  );
}

const initials = (name: string): string =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("") || "?";

/** Page numbers to show: first, last, and a window around the current page; null marks a gap. */
const pageWindow = (current: number, total: number): Array<number | null> => {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages = new Set([1, total, current - 1, current, current + 1]);
  const sorted = [...pages].filter((n) => n >= 1 && n <= total).sort((x, y) => x - y);
  const out: Array<number | null> = [];
  sorted.forEach((n, i) => {
    if (i > 0 && n - sorted[i - 1] > 1) out.push(null);
    out.push(n);
  });
  return out;
};

function CorrectionHistoryDialog({ record, onClose }: { record: Row | null; onClose: () => void }) {
  const [items, setItems] = useState<Row[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!record) return;
    let cancelled = false;
    setItems(null);
    setError("");
    apiClient
      .get<{ data?: Row[] }>(`/attendance/records/${encodeURIComponent(String(record.id))}/corrections`, {
        params: { t: Date.now() },
      })
      .then((res) => {
        if (!cancelled) setItems(res.data?.data ?? []);
      })
      .catch((cause) => {
        if (!cancelled) setError(apiErrorMessage(cause, "Correction history could not be loaded."));
      });
    return () => {
      cancelled = true;
    };
  }, [record]);

  const label = (v: unknown) => {
    const s = String(v ?? "");
    return s.charAt(0) + s.slice(1).toLowerCase();
  };

  return (
    <Dialog open={Boolean(record)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-[520px] p-0">
        <DialogHeader className="space-y-1 border-b border-[#E5E7EB] px-5 py-4 pr-14">
          <DialogTitle className="text-[16px] font-semibold text-[#142B49]">Correction history</DialogTitle>
          <DialogDescription className="text-[12.5px] text-[#64748B]">{record ? fullName(record) : ""}</DialogDescription>
        </DialogHeader>
        <div className="max-h-[50dvh] overflow-y-auto px-5 py-4">
          {error ? (
            <p role="alert" className="text-[13px] text-red-700">
              {error}
            </p>
          ) : items === null ? (
            <Skeleton className="h-16 w-full rounded-[6px]" />
          ) : items.length === 0 ? (
            <p className="text-[13px] text-[#64748B]">No corrections recorded.</p>
          ) : (
            <ul className="space-y-2.5">
              {items.map((item) => (
                <li key={String(item.id)} className="rounded-[6px] border border-[#E5E7EB] p-3 text-[12.5px]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone="neutral" className="h-5 rounded-[5px] px-1.5 text-[11px]">
                      {label(item.previousStatus)}
                    </Badge>
                    <span aria-hidden="true">→</span>
                    <Badge tone="orange" className="h-5 rounded-[5px] px-1.5 text-[11px]">
                      {label(item.newStatus)}
                    </Badge>
                  </div>
                  <p className="mt-1.5 break-words text-[#142B49]">{String(item.reason ?? "")}</p>
                  <p className="mt-1 text-[11.5px] text-[#64748B]">
                    {String(item.correctedByName ?? "—")} ·{" "}
                    {item.correctedAt ? new Date(String(item.correctedAt)).toLocaleString() : "—"}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
