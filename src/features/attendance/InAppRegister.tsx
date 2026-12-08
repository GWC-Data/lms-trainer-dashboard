"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, RefreshCw, Search } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input } from "@/components/ui/Input";
import { Skeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/utils";
import {
  REGISTER_STATUSES,
  getAttendanceRoster,
  type InAppRoster,
  type RegisterStatus,
} from "@/services/api/attendanceRegisterApi";
import { AttendanceTiles } from "./AttendanceTiles";
import { ATTENDANCE_STATUS_STYLES, attendanceStatusStyle, type AttendanceStatusKey } from "./statusStyles";

const REMARKS_MAX = 500;

/** Selected segment fill per status (a literal class each, so Tailwind keeps them). */
const SELECTED_BG: Record<AttendanceStatusKey, string> = {
  PRESENT: "bg-emerald-100",
  ABSENT: "bg-rose-100",
  LATE: "bg-amber-100",
  EXCUSED: "bg-sky-100",
};

interface Entry {
  status: RegisterStatus;
  remarks: string;
}

/**
 * "Mark in app": the roster of trainees eligible on the chosen date, a Present / Absent / Late / Excused control per
 * trainee, remarks, search, "Mark all present" and a live summary. Submit asks for confirmation, then the parent saves
 * (POST /attendance/register, the same service as the Excel submit) so both paths share one success / already-taken state.
 */
export function InAppRegister({
  batchId,
  sessionDate,
  missing,
  blockedReason,
  onValidate,
  submitting,
  submitError,
  errorMessage,
  onSubmit,
}: {
  batchId: string;
  sessionDate: string;
  /** What is still to be chosen before the roster can load ("Select a batch"); empty when it can. */
  missing: string;
  /** Why submitting is not possible right now (e.g. the chosen time is already taken); disables Submit and is shown beside it. */
  blockedReason?: string;
  /** Called on Submit: checks the start / end time (shows inline errors under them) and returns true when they are fine. */
  onValidate: () => boolean;
  submitting: boolean;
  submitError: string;
  errorMessage: (cause: unknown, fallback?: string) => string;
  onSubmit: (entries: Array<{ enrollmentId: string; status: RegisterStatus; remarks?: string }>) => void;
}) {
  const [roster, setRoster] = useState<InAppRoster | null>(null);
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(false);
  const [tick, setTick] = useState(0);
  const [entries, setEntries] = useState<Record<string, Entry>>({});
  const [search, setSearch] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);

  const disabled = Boolean(missing);
  const key = `${batchId}|${sessionDate}`;
  useEffect(() => {
    setRoster(null);
    setEntries({});
    setSearch("");
    if (disabled) return;
    const controller = new AbortController();
    setLoading(true);
    setLoadError("");
    getAttendanceRoster(batchId, sessionDate, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setRoster(data);
        setEntries(Object.fromEntries(data.trainees.map((t) => [t.enrollmentId, { status: "PRESENT" as RegisterStatus, remarks: "" }])));
      })
      .catch((cause) => {
        if (controller.signal.aborted) return;
        setLoadError(errorMessage(cause, "The trainee roster could not be loaded."));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, disabled, tick]);

  const trainees = useMemo(() => roster?.trainees ?? [], [roster]);
  const term = search.trim().toLowerCase();
  const visible = useMemo(
    () => trainees.filter((t) => !term || t.name.toLowerCase().includes(term) || t.registrationNumber.toLowerCase().includes(term)),
    [trainees, term]
  );

  const counts = useMemo(() => {
    const c: Record<RegisterStatus, number> = { PRESENT: 0, ABSENT: 0, LATE: 0, EXCUSED: 0 };
    for (const t of trainees) c[entries[t.enrollmentId]?.status ?? "PRESENT"] += 1;
    return c;
  }, [trainees, entries]);

  const remarksTooLong = trainees.some((t) => (entries[t.enrollmentId]?.remarks.length ?? 0) > REMARKS_MAX);
  // Times are only needed to submit, so the button stays enabled and the click explains what is missing.
  const canSubmit = !disabled && !blockedReason && !submitting && trainees.length > 0 && !remarksTooLong;

  const setEntry = (id: string, patch: Partial<Entry>) => setEntries((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));
  const markAllPresent = () => setEntries((prev) => Object.fromEntries(Object.entries(prev).map(([id, e]) => [id, { ...e, status: "PRESENT" as RegisterStatus }])));

  const summaryText = REGISTER_STATUSES.map((s) => `${counts[s]} ${ATTENDANCE_STATUS_STYLES[s as AttendanceStatusKey].label}`).join(" · ");

  if (missing) {
    return (
      <section aria-label="Mark in app" className="rounded-[8px] border border-[#E5E7EB] bg-white p-4 sm:p-5">
        <h2 className="text-[16px] font-semibold leading-[22px] text-[#142B49]">Mark in app</h2>
        <p className="mt-1 text-[12.5px] text-[#64748B]">
          {missing} to load the trainee roster.
        </p>
      </section>
    );
  }

  return (
    <section aria-label="Mark in app" className="rounded-[8px] border border-[#E5E7EB] bg-white">
      <div className="flex flex-col gap-3 border-b border-[#E5E7EB] p-4 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <h2 className="text-[16px] font-semibold leading-[22px] text-[#142B49]">Mark in app</h2>
          <p className="mt-0.5 text-[12.5px] text-[#64748B]">Everyone starts as Present. Change the status of anyone who was not, then submit.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-[240px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" aria-hidden="true" />
            <label htmlFor="inapp-search" className="sr-only">
              Search trainees
            </label>
            <Input
              id="inapp-search"
              type="search"
              placeholder="Search name or reg. no."
              className="h-9 rounded-[6px] pl-9 text-[13px]"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              disabled={trainees.length === 0}
            />
          </div>
          <Button type="button" variant="outline" onClick={markAllPresent} disabled={trainees.length === 0 || submitting} className="h-9 px-3.5 text-[13px]">
            <CheckCircle2 className="mr-1.5 h-4 w-4 text-emerald-600" aria-hidden="true" />
            Mark all present
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-2 p-4" role="status" aria-label="Loading roster">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="h-9 w-[130px] rounded-[6px]" />
              <Skeleton className="h-9 w-[22%] rounded-[6px]" />
              <Skeleton className="h-9 w-[260px] rounded-[6px]" />
              <Skeleton className="h-9 flex-1 rounded-[6px]" />
            </div>
          ))}
        </div>
      ) : loadError ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 p-4 text-[13px] text-red-700">
          <p className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{loadError}</span>
          </p>
          <Button type="button" size="sm" variant="outline" onClick={() => setTick((n) => n + 1)} className="h-8 bg-white px-3 text-[12.5px]">
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" /> Try again
          </Button>
        </div>
      ) : (
        <>
          <div className="border-b border-[#E5E7EB] p-4 sm:px-5">
            <AttendanceTiles counts={{ total: trainees.length, present: counts.PRESENT, absent: counts.ABSENT, late: counts.LATE, excused: counts.EXCUSED }} />
          </div>
          <div className="max-h-[480px] overflow-auto [scrollbar-width:thin]">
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
                {visible.map((t) => {
                  const entry = entries[t.enrollmentId] ?? { status: "PRESENT" as RegisterStatus, remarks: "" };
                  return (
                    <tr key={t.enrollmentId} className={cn("border-t border-[#F1F5F9] align-middle", attendanceStatusStyle(entry.status)?.row)}>
                      <td className="px-3 py-2 tabular-nums text-[#334155]">
                        <span className="block truncate">{t.registrationNumber || "—"}</span>
                      </td>
                      <td className="px-3 py-2">
                        <p className="line-clamp-2 break-words font-medium text-[#142B49]">{t.name || "—"}</p>
                      </td>
                      <td className="px-3 py-2">
                        <div role="radiogroup" aria-label={`Status for ${t.name}`} className="inline-flex overflow-hidden rounded-[6px] border border-[#E5E7EB] bg-white">
                          {REGISTER_STATUSES.map((s) => {
                            const style = ATTENDANCE_STATUS_STYLES[s as AttendanceStatusKey];
                            const active = entry.status === s;
                            return (
                              <button
                                key={s}
                                type="button"
                                role="radio"
                                aria-checked={active}
                                disabled={submitting}
                                onClick={() => setEntry(t.enrollmentId, { status: s })}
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
                          aria-label={`Remarks for ${t.name}`}
                          value={entry.remarks}
                          maxLength={REMARKS_MAX}
                          disabled={submitting}
                          onChange={(e) => setEntry(t.enrollmentId, { remarks: e.target.value })}
                          className="h-8 text-[12.5px]"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {visible.length === 0 && (
              <p className="px-6 py-8 text-center text-[13px] text-[#64748B]">{trainees.length === 0 ? "No trainees are eligible on this date." : "No trainees match your search."}</p>
            )}
          </div>

          <div className="flex flex-col gap-2 border-t border-[#E5E7EB] p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div className="min-w-0 text-[12.5px]">
              {submitError ? (
                <p role="alert" className="mt-1 text-[13px] text-red-700">
                  {submitError}
                </p>
              ) : blockedReason ? (
                <p role="status" className="text-[12.5px] text-red-700">
                  {blockedReason}
                </p>
              ) : (
                <p className="text-[12px] text-[#64748B]">Remarks may be visible to trainees. The session is closed after submission.</p>
              )}
            </div>
            <Button type="button" onClick={() => {
                if (onValidate()) setConfirmOpen(true);
              }}
              disabled={!canSubmit} isLoading={submitting} className="h-9 shrink-0 px-4 text-[13px] font-medium">
              {submitting ? "Submitting…" : "Submit attendance"}
            </Button>
          </div>
        </>
      )}

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Submit attendance?"
        description={`${summaryText}. The session is closed after submission; later changes are corrections with a reason in Attendance history.`}
        confirmLabel="Submit attendance"
        onConfirm={() => {
          setConfirmOpen(false);
          onSubmit(
            trainees.map((t) => ({
              enrollmentId: t.enrollmentId,
              status: entries[t.enrollmentId]?.status ?? "PRESENT",
              remarks: entries[t.enrollmentId]?.remarks.trim() || undefined,
            }))
          );
        }}
      />
    </section>
  );
}
