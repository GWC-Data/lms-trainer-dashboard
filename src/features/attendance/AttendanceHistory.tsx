"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { History, RefreshCw, SearchX } from "lucide-react";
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
import {
  ATTENDANCE_STATUS_STYLES,
  MUTED_NUMBER,
  MUTED_TILE,
  type AttendanceStatusKey,
} from "./statusStyles";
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
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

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
  const hasFilters = Boolean(institutionId || batchId || date);

  const clearFilters = () => {
    setInstitutionId("");
    setBatchId("");
    setDate("");
    setPage(1);
  };

  const columns: Column[] = [
    {
      key: "sessionDate",
      header: "Date",
      width: 118,
      minWidth: 112,
      cell: (row) => (
        <span className="whitespace-nowrap text-[13px] font-medium tabular-nums text-[#142B49]">
          {formatDateOnly(row.sessionDate) || "—"}
        </span>
      ),
    },
    {
      key: "institutionName",
      header: "Institution",
      minWidth: 150,
      maxWidth: 9999,
      flex: 3,
      tooltipValue: (row) => String(row.institutionName ?? ""),
      cell: (row) => <span className="block w-full truncate text-[13px] text-[#142B49]">{String(row.institutionName ?? "—")}</span>,
    },
    {
      key: "batchName",
      header: "Batch",
      minWidth: 160,
      maxWidth: 9999,
      flex: 3,
      tooltipValue: (row) => String(row.batchName ?? ""),
      cell: (row) => <span className="block w-full truncate text-[13px] font-medium text-[#142B49]">{String(row.batchName ?? "—")}</span>,
    },
    {
      key: "time",
      header: "Time",
      width: 118,
      minWidth: 112,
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
        width: key === "marked" ? 82 : 92,
        minWidth: 76,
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
      <ResponsiveFilters
        activeCount={[institutionId, batchId, date].filter(Boolean).length}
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
        <div className="w-full min-w-0 sm:w-auto sm:min-w-[200px] sm:flex-1">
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
        <div className="w-full min-w-0 sm:w-auto sm:min-w-[170px] sm:flex-1">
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
        actionsWidth={onEdit && canCorrect ? 270 : 140}
        actionsMinWidth={onEdit && canCorrect ? 250 : 132}
        actionsHeaderClass="[&_.ag-header-cell-label]:justify-end"
        actions={(row) =>
          String(row.status ?? "").toUpperCase() === "CANCELLED" ? null : (
            <div className="flex items-center justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setViewing(row)}
                className="h-[30px] rounded-[6px] px-2.5 text-[12px] font-medium"
              >
                View attendance
              </Button>
              {onEdit && canCorrect && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onEdit(row)}
                  className="h-[30px] rounded-[6px] px-2.5 text-[12px] font-medium"
                >
                  Edit attendance
                </Button>
              )}
            </div>
          )
        }
      />

      <SessionRegisterDialog
        session={viewing}
        canCorrect={canCorrect}
        onClose={() => setViewing(null)}
        onChanged={() => sessions.reload()}
      />
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------
// View attendance + corrections
// ---------------------------------------------------------------------------------------------------------

function SessionRegisterDialog({
  session,
  canCorrect,
  onClose,
  onChanged,
}: {
  session: Row | null;
  canCorrect: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const sessionId = session ? String(session.id) : "";
  const [records, setRecords] = useState<Row[] | null>(null);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  const [correcting, setCorrecting] = useState<Row | null>(null);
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

  const totalPages = Math.max(1, Math.ceil((records?.length ?? 0) / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageStart = (currentPage - 1) * pageSize;
  const pageRecords = (records ?? []).slice(pageStart, pageStart + pageSize);

  const counts = useMemo(() => {
    const c = { total: 0, present: 0, absent: 0, late: 0, excused: 0 };
    for (const r of records ?? []) {
      c.total += 1;
      const key = String(r.status ?? "").toLowerCase() as "present" | "absent" | "late" | "excused";
      if (key in c) c[key] += 1;
    }
    return c;
  }, [records]);

  return (
    <>
      <Dialog open={Boolean(session)} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="h-[90dvh] max-h-[90dvh] w-[calc(100%-1rem)] max-w-[1240px] p-0 sm:w-[calc(100%-2rem)]">
          <DialogHeader className="shrink-0 space-y-1 border-b border-[#E5E7EB] px-5 py-4 pr-14">
            <DialogTitle className="text-[18px] font-semibold leading-6 text-[#142B49]">
              {session ? String(session.batchName ?? "Attendance") : ""}
            </DialogTitle>
            <DialogDescription className="text-[12.5px] leading-5 text-[#64748B]">
              {session
                ? [
                    String(session.institutionName ?? ""),
                    String(session.courseName ?? ""),
                    formatDateOnly(session.sessionDate),
                    `${hm(session.startTime)}${session.endTime ? ` – ${hm(session.endTime)}` : ""}`,
                    session.createdByName ? `Submitted by ${String(session.createdByName)}` : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")
                : ""}
            </DialogDescription>
          </DialogHeader>

          <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="flex flex-wrap items-center gap-2 border-b border-[#F1F5F9] px-5 py-3 text-[12.5px]">
              <StatusBadge status={session?.status} />
              {[
                ["Total", counts.total, null],
                ["Present", counts.present, ATTENDANCE_STATUS_STYLES.PRESENT],
                ["Absent", counts.absent, ATTENDANCE_STATUS_STYLES.ABSENT],
                ["Late", counts.late, ATTENDANCE_STATUS_STYLES.LATE],
                ["Excused", counts.excused, ATTENDANCE_STATUS_STYLES.EXCUSED],
              ].map(([label, value, tone]) => {
                const style = tone as (typeof ATTENDANCE_STATUS_STYLES)[AttendanceStatusKey] | null;
                const zero = value === 0;
                return (
                  <span
                    key={String(label)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-[6px] border border-l-[3px] px-2.5 py-1 text-[#475569]",
                      !style ? "border-[#EEF1F5] border-l-[#94A3B8] bg-[#F8FAFC]" : zero ? MUTED_TILE : style.tile
                    )}
                  >
                    {style && !zero && <span aria-hidden="true" className={cn("h-1.5 w-1.5 rounded-full", style.dot)} />}
                    {label as string}{" "}
                    <b className={cn("ml-0.5 tabular-nums", !style ? "text-[#142B49]" : zero ? MUTED_NUMBER : style.text)}>{value as number}</b>
                  </span>
                );
              })}
            </div>

            {error ? (
              <div role="alert" className="flex items-center gap-3 px-5 py-6 text-[13px] text-destructive">
                {error}
                <Button variant="outline" size="sm" onClick={load}>
                  Retry
                </Button>
              </div>
            ) : records === null ? (
              <div className="space-y-2 p-5" role="status" aria-label="Loading register">
                {[0, 1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-9 w-full rounded-[6px]" />
                ))}
              </div>
            ) : records.length === 0 ? (
              <p className="px-5 py-10 text-center text-[13px] text-[#64748B]">No attendance was recorded for this session.</p>
            ) : (
              <table className="w-full min-w-[640px] table-fixed text-left text-[13px]">
                <colgroup>
                  <col className="w-[56px]" />
                  <col className="w-[26%]" />
                  <col className="w-[18%]" />
                  <col className="w-[110px]" />
                  <col />
                  <col className="w-[150px]" />
                </colgroup>
                <thead className="sticky top-0 z-10 border-b border-[#E5E7EB] bg-[#F6F7F9] text-[12px] font-medium text-[#475569]">
                  <tr className="h-10">
                    <th className="px-3 pl-5 font-medium">#</th>
                    <th className="px-3 font-medium">Trainee</th>
                    <th className="px-3 font-medium">Registration no.</th>
                    <th className="px-3 font-medium">Status</th>
                    <th className="px-3 font-medium">Remarks</th>
                    <th className="px-3 pr-5 text-right font-medium">Corrections</th>
                  </tr>
                </thead>
                <tbody>
                  {pageRecords.map((record, index) => {
                    const corrections = num(record.correctionCount);
                    return (
                      <tr key={String(record.id)} className="min-h-[48px] border-t border-[#F1F5F9] align-middle">
                        <td className="py-2 pl-5 pr-3 tabular-nums text-[#64748B]">{pageStart + index + 1}</td>
                        <td className="px-3 py-2">
                          <span className="line-clamp-2 break-words font-medium text-[#142B49]">{fullName(record)}</span>
                        </td>
                        <td className="px-3 py-2 tabular-nums text-[#334155]">
                          <span className="block truncate">{String(record.registrationNumber ?? "—")}</span>
                        </td>
                        <td className="px-3 py-2">
                          <StatusBadge status={record.status} className="text-[11.5px]" />
                        </td>
                        <td className="px-3 py-2 text-[12.5px] text-[#475569]">
                          <span className="line-clamp-2 break-words">{String(record.remarks ?? "") || "—"}</span>
                        </td>
                        <td className="px-3 py-2 pr-5">
                          <div className="flex items-center justify-end gap-1.5">
                            {corrections > 0 && (
                              <button
                                type="button"
                                onClick={() => setHistoryFor(record)}
                                className="rounded-[5px] bg-amber-50 px-1.5 py-0.5 text-[11.5px] font-medium text-amber-800 hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
                                aria-label={`View ${corrections} correction${corrections === 1 ? "" : "s"} for ${fullName(record)}`}
                              >
                                {corrections} corrected
                              </button>
                            )}
                            {canCorrect && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setCorrecting(record)}
                                className="h-7 rounded-[6px] px-2 text-[12px]"
                              >
                                Correct
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {records !== null && records.length > 10 && (
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[#E5E7EB] bg-white px-5 py-2.5 text-[12.5px] text-[#64748B]">
              <span className="tabular-nums">
                {pageStart + 1}–{Math.min(pageStart + pageSize, records.length)} of {records.length} trainees
              </span>
              <div className="flex items-center gap-2">
                <label htmlFor="register-page-size" className="text-[12px]">
                  Rows
                </label>
                <select
                  id="register-page-size"
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                  className="h-8 rounded-[6px] border border-[#E5E7EB] bg-white px-2 text-[12.5px] text-[#142B49] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
                >
                  {[10, 25, 50, 100].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
                <span className="tabular-nums">
                  Page {currentPage} of {totalPages}
                </span>
                <Button type="button" variant="outline" size="sm" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)} className="h-8 px-3 text-[12.5px]">
                  Previous
                </Button>
                <Button type="button" variant="outline" size="sm" disabled={currentPage >= totalPages} onClick={() => setPage(currentPage + 1)} className="h-8 px-3 text-[12.5px]">
                  Next
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <CorrectionDialog
        record={correcting}
        onClose={() => setCorrecting(null)}
        onSaved={() => {
          setCorrecting(null);
          load();
          onChanged();
        }}
      />
      <CorrectionHistoryDialog record={historyFor} onClose={() => setHistoryFor(null)} />
    </>
  );
}

function CorrectionDialog({ record, onClose, onSaved }: { record: Row | null; onClose: () => void; onSaved: () => void }) {
  const [status, setStatus] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setStatus("");
    setReason("");
    setError("");
  }, [record]);

  const current = String(record?.status ?? "");
  const reasonOk = reason.trim().length >= 3 && reason.trim().length <= 500;

  const save = async () => {
    if (!record || saving || !status || !reasonOk) return;
    setSaving(true);
    setError("");
    try {
      // PATCH /attendance/records/:id keeps the audit trail (attendance_corrections + audit log).
      await mutate("patch", `/attendance/records/${encodeURIComponent(String(record.id))}`, {
        status,
        reason: reason.trim(),
      });
      toast.success("Attendance corrected");
      onSaved();
    } catch (cause) {
      setError(apiErrorMessage(cause, "The correction could not be saved."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={Boolean(record)} onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent className="max-w-[460px] p-0">
        <DialogHeader className="space-y-1 border-b border-[#E5E7EB] px-5 py-4 pr-14">
          <DialogTitle className="text-[16px] font-semibold text-[#142B49]">Correct attendance</DialogTitle>
          <DialogDescription className="text-[12.5px] text-[#64748B]">
            {record ? `${fullName(record)} · currently ${current.charAt(0) + current.slice(1).toLowerCase()}` : ""}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 px-5 py-4">
          <div>
            <label htmlFor="corr-status" className="mb-1.5 block text-[12.5px] font-medium text-[#142B49]">
              New status
            </label>
            <DropdownSelect
              id="corr-status"
              className="h-9 text-[13px]"
              value={status}
              onValueChange={setStatus}
              placeholder="Select status"
              options={STATUS_CHOICES.filter((s) => s !== current).map((s) => ({
                value: s,
                label: s.charAt(0) + s.slice(1).toLowerCase(),
              }))}
            />
          </div>
          <div>
            <label htmlFor="corr-reason" className="mb-1.5 block text-[12.5px] font-medium text-[#142B49]">
              Reason <span className="font-normal text-[#64748B]">(required, kept in the audit history)</span>
            </label>
            <Input
              id="corr-reason"
              value={reason}
              maxLength={500}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Why is this being changed?"
              className="h-9 text-[13px]"
            />
          </div>
          {error && (
            <p role="alert" className="text-[12.5px] text-red-700">
              {error}
            </p>
          )}
        </div>
        <div className="flex justify-end gap-2 border-t border-[#E5E7EB] px-5 py-3">
          <Button variant="outline" onClick={onClose} disabled={saving} className="h-9 px-3.5 text-[13px]">
            Cancel
          </Button>
          <Button onClick={save} disabled={!status || !reasonOk || saving} isLoading={saving} className="h-9 px-4 text-[13px]">
            Save correction
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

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
