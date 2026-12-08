"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertCircle, ArrowLeft, RefreshCw, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import { Skeleton } from "@/components/ui/Skeleton";
import { Textarea } from "@/components/ui/textarea";
import { listAll } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { apiErrorMessage } from "@/lib/apiErrors";
import { formatDateOnly } from "@/lib/dateOnly";
import { cn } from "@/lib/utils";
import { REGISTER_STATUSES, correctSessionAttendance, type RegisterStatus } from "@/services/api/attendanceRegisterApi";
import { AttendanceTiles } from "./AttendanceTiles";
import { ATTENDANCE_STATUS_STYLES, attendanceStatusStyle, type AttendanceStatusKey } from "./statusStyles";

const REMARKS_MAX = 500;
const SELECTED_BG: Record<AttendanceStatusKey, string> = {
  PRESENT: "bg-emerald-100",
  ABSENT: "bg-rose-100",
  LATE: "bg-amber-100",
  EXCUSED: "bg-sky-100",
};

const hm = (value: unknown): string => String(value ?? "").slice(0, 5);
const nameOf = (row: Row): string =>
  [row.firstName, row.lastName].filter(Boolean).join(" ") || String(row.traineeName ?? "—");

interface Entry {
  status: RegisterStatus;
  remarks: string;
}

/**
 * "Edit attendance" for a session that was already taken (opened from Attendance history). The date, batch and times
 * are fixed; the trainer changes statuses / remarks for the trainees recorded on that session, then saves with one
 * reason. Past dates are fine: nothing here is limited by how old the session is.
 */
export function EditAttendance({
  session,
  onCancel,
  onSaved,
}: {
  session: Row;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const sessionId = String(session.id);
  const [records, setRecords] = useState<Row[] | null>(null);
  const [original, setOriginal] = useState<Record<string, Entry>>({});
  const [entries, setEntries] = useState<Record<string, Entry>>({});
  const [loadError, setLoadError] = useState("");
  const [tick, setTick] = useState(0);
  const [search, setSearch] = useState("");
  const [reasonOpen, setReasonOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setRecords(null);
    setLoadError("");
    listAll("/attendance/records", { sessionId, sortBy: "name", sortOrder: "ASC" })
      .then((rows) => {
        if (cancelled) return;
        const base: Record<string, Entry> = {};
        for (const r of rows) {
          base[String(r.id)] = { status: String(r.status ?? "PRESENT").toUpperCase() as RegisterStatus, remarks: String(r.remarks ?? "") };
        }
        setRecords(rows);
        setOriginal(base);
        setEntries(base);
      })
      .catch((cause) => {
        if (!cancelled) setLoadError(apiErrorMessage(cause, "The attendance could not be loaded."));
      });
    return () => {
      cancelled = true;
    };
  }, [sessionId, tick]);

  const changedIds = useMemo(
    () =>
      Object.keys(entries).filter((id) => {
        const was = original[id];
        const now = entries[id];
        return was && (was.status !== now.status || was.remarks.trim() !== now.remarks.trim());
      }),
    [entries, original]
  );

  const term = search.trim().toLowerCase();
  const visible = useMemo(
    () =>
      (records ?? []).filter(
        (r) => !term || nameOf(r).toLowerCase().includes(term) || String(r.registrationNumber ?? "").toLowerCase().includes(term)
      ),
    [records, term]
  );

  const counts = useMemo(() => {
    const c: Record<RegisterStatus, number> = { PRESENT: 0, ABSENT: 0, LATE: 0, EXCUSED: 0 };
    for (const e of Object.values(entries)) c[e.status] += 1;
    return c;
  }, [entries]);

  const setEntry = (id: string, patch: Partial<Entry>) => setEntries((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));
  const reasonOk = reason.trim().length >= 3;

  const save = async () => {
    if (!reasonOk || saving) return;
    setSaving(true);
    setSaveError("");
    try {
      const result = await correctSessionAttendance(sessionId, {
        reason: reason.trim(),
        records: Object.entries(entries).map(([recordId, e]) => ({
          recordId,
          status: e.status,
          remarks: e.remarks.trim() || undefined,
        })),
      });
      toast.success(result.changed > 0 ? `Attendance updated for ${result.changed} trainee${result.changed === 1 ? "" : "s"}` : "No changes to save");
      setReasonOpen(false);
      onSaved();
    } catch (cause) {
      setSaveError(apiErrorMessage(cause, "The changes could not be saved."));
    } finally {
      setSaving(false);
    }
  };

  const details: Array<[string, string]> = [
    ["Institution", String(session.institutionName ?? "—")],
    ["Batch", String(session.batchName ?? "—")],
    ["Date", formatDateOnly(session.sessionDate) || "—"],
    ["Time", `${hm(session.startTime)}${session.endTime ? ` – ${hm(session.endTime)}` : ""}`],
  ];

  return (
    <div className="space-y-3.5">
      <section aria-label="Session being edited" className="rounded-[8px] border border-[#E5E7EB] bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-[16px] font-semibold leading-[22px] text-[#142B49]">Edit attendance</h2>
            <p className="mt-0.5 text-[12.5px] text-[#64748B]">
              Change the status or remarks of anyone on this session, then save with a reason. The date, batch and times cannot be changed here.
            </p>
          </div>
          <Button type="button" variant="outline" onClick={onCancel} disabled={saving} className="h-9 px-3.5 text-[13px]">
            <ArrowLeft className="mr-1.5 h-4 w-4" aria-hidden="true" /> Back to take attendance
          </Button>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 text-[13px] lg:grid-cols-4">
          {details.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-[12px] text-[#64748B]">{label}</dt>
              <dd className="mt-0.5 truncate font-medium text-[#142B49]" title={value}>
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-label="Attendance" className="rounded-[8px] border border-[#E5E7EB] bg-white">
        <div className="flex flex-col gap-3 border-b border-[#E5E7EB] p-4 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
          <p className="text-[13px] text-[#64748B]">
            {changedIds.length > 0 ? (
              <span className="font-medium text-[#8C4438]">
                {changedIds.length} change{changedIds.length === 1 ? "" : "s"} not saved yet
              </span>
            ) : (
              "No changes yet"
            )}
          </p>
          <div className="relative w-full sm:w-[260px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" aria-hidden="true" />
            <label htmlFor="edit-att-search" className="sr-only">
              Search trainees
            </label>
            <Input
              id="edit-att-search"
              type="search"
              placeholder="Search name or reg. no."
              className="h-9 rounded-[6px] pl-9 text-[13px]"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              disabled={!records || records.length === 0}
            />
          </div>
        </div>

        {loadError ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 p-4 text-[13px] text-red-700">
            <p className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{loadError}</span>
            </p>
            <Button type="button" size="sm" variant="outline" onClick={() => setTick((n) => n + 1)} className="h-8 bg-white px-3 text-[12.5px]">
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" /> Try again
            </Button>
          </div>
        ) : records === null ? (
          <div className="space-y-2 p-4" role="status" aria-label="Loading attendance">
            {Array.from({ length: 5 }, (_, i) => (
              <Skeleton key={i} className="h-9 w-full rounded-[6px]" />
            ))}
          </div>
        ) : (
          <>
            <div className="border-b border-[#E5E7EB] p-4 sm:px-5">
              <AttendanceTiles counts={{ total: records.length, present: counts.PRESENT, absent: counts.ABSENT, late: counts.LATE, excused: counts.EXCUSED }} />
            </div>
            <div className="max-h-[520px] overflow-auto [scrollbar-width:thin]">
              <table className="w-full min-w-[720px] table-fixed text-left text-[13px]">
                <colgroup>
                  <col className="w-[150px]" />
                  <col className="w-[24%]" />
                  <col className="w-[300px]" />
                  <col />
                </colgroup>
                <thead className="sticky top-0 z-10 border-b border-[#E5E7EB] bg-[#F6F7F9] text-[12px] font-medium text-[#475569]">
                  <tr className="h-10">
                    <th className="px-3 font-medium">Registration no.</th>
                    <th className="px-3 font-medium">Trainee</th>
                    <th className="px-3 font-medium">Status</th>
                    <th className="px-3 font-medium">Remarks</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((r) => {
                    const id = String(r.id);
                    const entry = entries[id] ?? { status: "PRESENT" as RegisterStatus, remarks: "" };
                    const changed = changedIds.includes(id);
                    return (
                      <tr key={id} className={cn("border-t border-[#F1F5F9] align-middle", attendanceStatusStyle(entry.status)?.row, changed && "ring-1 ring-inset ring-[#DE896A]/40")}>
                        <td className="px-3 py-2 tabular-nums text-[#334155]">
                          <span className="block truncate">{String(r.registrationNumber ?? "—")}</span>
                        </td>
                        <td className="px-3 py-2">
                          <p className="line-clamp-2 break-words font-medium text-[#142B49]">{nameOf(r)}</p>
                        </td>
                        <td className="px-3 py-2">
                          <div role="radiogroup" aria-label={`Status for ${nameOf(r)}`} className="inline-flex overflow-hidden rounded-[6px] border border-[#E5E7EB] bg-white">
                            {REGISTER_STATUSES.map((s) => {
                              const style = ATTENDANCE_STATUS_STYLES[s as AttendanceStatusKey];
                              const active = entry.status === s;
                              return (
                                <button
                                  key={s}
                                  type="button"
                                  role="radio"
                                  aria-checked={active}
                                  disabled={saving}
                                  onClick={() => setEntry(id, { status: s })}
                                  className={cn(
                                    "h-8 border-r border-[#E5E7EB] px-2.5 text-[12.5px] font-medium transition-colors last:border-r-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#DE896A] disabled:cursor-not-allowed",
                                    active ? cn(SELECTED_BG[s as AttendanceStatusKey], style.text, "font-semibold") : "bg-white text-[#64748B] hover:bg-[#F8FAFC]"
                                  )}
                                >
                                  {style.label}
                                </button>
                              );
                            })}
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          <Input
                            aria-label={`Remarks for ${nameOf(r)}`}
                            value={entry.remarks}
                            maxLength={REMARKS_MAX}
                            disabled={saving}
                            onChange={(e) => setEntry(id, { remarks: e.target.value })}
                            className="h-8 text-[12.5px]"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {visible.length === 0 && (
                <p className="px-6 py-8 text-center text-[13px] text-[#64748B]">
                  {records.length === 0 ? "No attendance was recorded for this session." : "No trainees match your search."}
                </p>
              )}
            </div>
            <div className="flex flex-col gap-2 border-t border-[#E5E7EB] p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <p className="text-[12px] text-[#64748B]">Every status change is recorded in the correction history with your reason.</p>
              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={onCancel} disabled={saving} className="h-9 px-4 text-[13px]">
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={changedIds.length === 0 || saving}
                  onClick={() => {
                    setSaveError("");
                    setReasonOpen(true);
                  }}
                  className="h-9 px-4 text-[13px] font-medium"
                >
                  Save changes
                </Button>
              </div>
            </div>
          </>
        )}
      </section>

      <Dialog open={reasonOpen} onOpenChange={(open) => !saving && setReasonOpen(open)}>
        <DialogContent className="max-w-[480px]">
          <DialogHeader className="space-y-1 border-b border-[#E5E7EB] px-5 py-4 pr-14">
            <DialogTitle className="text-[16px] font-semibold text-[#142B49]">Reason for the change</DialogTitle>
            <DialogDescription className="text-[12.5px] text-[#64748B]">
              {changedIds.length} trainee{changedIds.length === 1 ? "" : "s"} will be updated. The reason is kept with each status change.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 px-5 py-4">
            <label htmlFor="edit-att-reason" className="text-[13px] font-medium text-[#142B49]">
              Reason
            </label>
            <Textarea
              id="edit-att-reason"
              value={reason}
              maxLength={500}
              rows={3}
              placeholder="For example: marked present by mistake"
              onChange={(e) => setReason(e.target.value)}
              disabled={saving}
            />
            {saveError && (
              <p role="alert" className="text-[12.5px] text-red-700">
                {saveError}
              </p>
            )}
          </div>
          <DialogFooter className="border-t border-[#E5E7EB] px-5 py-3">
            <Button type="button" variant="outline" onClick={() => setReasonOpen(false)} disabled={saving} className="h-9 px-4 text-[13px]">
              Cancel
            </Button>
            <Button type="button" onClick={() => void save()} disabled={!reasonOk || saving} isLoading={saving} className="h-9 px-4 text-[13px] font-medium">
              Save changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
