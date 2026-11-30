"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { DropdownSelect } from "@/components/ui/Select";
import { StatusBadge } from "@/components/data/StatusBadge";
import { listAll, mutate } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { onDataChanged } from "@/lib/dataEvents";
import { parseApiError } from "@/lib/apiErrors";
import { formatDateOnly } from "@/lib/dateOnly";
import { formatTime12 } from "@/components/ui/time-input";

const STATUSES = [
  { value: "PRESENT", label: "Present" },
  { value: "ABSENT", label: "Absent" },
  { value: "LATE", label: "Late" },
  { value: "EXCUSED", label: "Excused" },
] as const;

export const sessionLabel = (row: Row): string =>
  `${formatDateOnly(row.sessionDate)} · ${formatTime12(String(row.startTime ?? ""))} · ${String(row.batchCode ?? row.batchName ?? "")}${row.topic ? ` · ${String(row.topic)}` : ""}`;

/**
 * Attendance register. Sessions are loaded via cached `listAll` (across all pages, not capped at 50)
 * and reload only on session-list writes. Roster (`/enrollments`) loads per batch, and saving attendance
 * refreshes only `/attendance/records`.
 */
export default function AttendanceRegister({ canMark, sessionId, onSessionChange }: { canMark: boolean; sessionId: string; onSessionChange: (id: string) => void }) {
  const [sessionRows, setSessionRows] = useState<Row[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [sessionsError, setSessionsError] = useState("");
  const [sessionTick, setSessionTick] = useState(0);

  const loadSessions = useCallback(() => {
    setSessionTick((v) => v + 1);
  }, []);

  useEffect(() => onDataChanged(loadSessions, "/attendance/sessions"), [loadSessions]);

  useEffect(() => {
    let cancelled = false;
    setSessionsLoading(true);
    setSessionsError("");
    listAll("/attendance/sessions")
      .then((rows) => {
        if (!cancelled) setSessionRows(rows);
      })
      .catch((cause) => {
        if (!cancelled) setSessionsError(parseApiError(cause, "Unable to load sessions.").message);
      })
      .finally(() => {
        if (!cancelled) setSessionsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sessionTick]);

  const session = sessionRows.find((row) => String(row.id) === sessionId);
  const batchId = String(session?.batchId ?? "");

  const [roster, setRoster] = useState<Row[]>([]);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [rosterLoading, setRosterLoading] = useState(false);
  const [recordsLoading, setRecordsLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [recordsTick, setRecordsTick] = useState(0);

  useEffect(() => onDataChanged(() => setRecordsTick((value) => value + 1), "/attendance/records"), []);

  // Load enrolled roster only when the selected batch changes
  useEffect(() => {
    let cancelled = false;
    if (!batchId) {
      setRoster([]);
      return;
    }
    setRosterLoading(true);
    setError("");
    listAll("/enrollments", { batchId, enrollmentStatus: "ACTIVE" })
      .then((enrollments) => {
        if (!cancelled) setRoster(enrollments);
      })
      .catch((cause) => {
        if (!cancelled) setError(parseApiError(cause, "Unable to load the batch roster.").message);
      })
      .finally(() => {
        if (!cancelled) setRosterLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [batchId]);

  // Load attendance records when session changes or attendance records are saved
  useEffect(() => {
    let cancelled = false;
    if (!sessionId) {
      setDraft({});
      return;
    }
    setRecordsLoading(true);
    listAll("/attendance/records", { sessionId })
      .then((records) => {
        if (!cancelled) {
          setDraft(Object.fromEntries(records.map((row) => [String(row.traineeId), String(row.status)])));
        }
      })
      .catch((cause) => {
        if (!cancelled) setError(parseApiError(cause, "Unable to load attendance records.").message);
      })
      .finally(() => {
        if (!cancelled) setRecordsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sessionId, recordsTick]);

  const loading = rosterLoading || recordsLoading;

  const name = (row: Row) => [row.firstName, row.lastName].filter(Boolean).join(" ") || String(row.email ?? "Trainee");
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? roster.filter((row) => `${name(row)} ${String(row.registrationNumber ?? "")}`.toLowerCase().includes(q)) : roster;
  }, [roster, search]);

  const editable = canMark && session?.status === "OPEN";
  const marked = Object.keys(draft).length;

  const save = async () => {
    if (saving) return;
    const records = roster.filter((row) => draft[String(row.traineeId)]).map((row) => ({ traineeId: String(row.traineeId), status: draft[String(row.traineeId)] }));
    if (!records.length) { setError("Choose an attendance status for at least one trainee."); return; }
    setSaving(true); setError("");
    try {
      let saved = 0; let skipped = 0;
      for (let offset = 0; offset < records.length; offset += 500) {
        const result = await mutate("post", `/attendance/sessions/${encodeURIComponent(sessionId)}/records`, { records: records.slice(offset, offset + 500) });
        saved += Number((result.data as Row)?.marked ?? 0);
        const skip = (result.data as Row)?.skipped;
        if (Array.isArray(skip)) skipped += skip.length;
      }
      toast.success(`Attendance saved for ${saved} trainee${saved === 1 ? "" : "s"}${skipped ? `; ${skipped} skipped` : ""}.`);
    } catch (cause) {
      setError(parseApiError(cause, "Unable to save attendance.").message);
    } finally { setSaving(false); }
  };

  return (
    <section className="space-y-4" aria-label="Attendance register">
      <div className="rounded-2xl border border-slate-300 bg-white p-4 shadow-md hover:shadow-lg hover:border-orange-400 transition-all">
        <label htmlFor="reg-session" className="mb-1.5 block text-sm font-semibold text-slate-600">Class session</label>
        <DropdownSelect
          id="reg-session"
          value={sessionId}
          onValueChange={onSessionChange}
          disabled={sessionsLoading && sessionRows.length === 0}
          placeholder={sessionsLoading ? "Loading sessions…" : sessionRows.length ? "Select a session" : "No class sessions yet"}
          options={[
            { value: "", label: sessionsLoading ? "Loading sessions…" : sessionRows.length ? "Select a session" : "No class sessions yet" },
            ...sessionRows.map((row) => ({ value: String(row.id), label: sessionLabel(row) })),
          ]}
        />
        {sessionsError && <p role="alert" className="mt-2 text-xs text-destructive">{sessionsError} <button type="button" className="font-semibold underline hover:text-[#FF6500]" onClick={loadSessions}>Retry</button></p>}
        {!sessionsLoading && !sessionsError && sessionRows.length === 0 && <p className="mt-2 text-helper text-slate-600">Create a class session first; it will appear here.</p>}
      </div>

      {session && (
        <div className="rounded-2xl border border-slate-300 bg-white shadow-md hover:shadow-lg hover:border-orange-400 transition-all overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-900">{String(session.topic || "Class session")}</p>
              <p className="text-helper text-slate-600 tabular-nums">
                {String(session.batchName ?? "")} · {formatDateOnly(session.sessionDate)} · {formatTime12(String(session.startTime ?? ""))}{session.endTime ? ` – ${formatTime12(String(session.endTime))}` : ""}
              </p>
            </div>
            <div className="flex items-center gap-3 text-helper text-slate-600">
              <StatusBadge status={session.status} className="border-[1.5px] font-bold" />
              <span className="tabular-nums font-bold text-slate-900">{roster.length} trainees · {marked} marked</span>
            </div>
          </div>

          {!editable && <p className="border-b border-slate-200 bg-[#FFF0E6]/40 px-4 py-2 text-helper text-slate-600">{session.status === "OPEN" ? "Your role can view this register but not mark attendance." : "This session is closed. Reopen it from the sessions table to change attendance."}</p>}
          {error && <p role="alert" className="border-b border-slate-200 px-4 py-2 text-sm text-destructive">{error}</p>}

          <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 px-4 py-3">
            <div className="min-w-48 flex-1 sm:max-w-xs">
              <label htmlFor="reg-search" className="sr-only">Search trainees</label>
              <Input id="reg-search" type="search" placeholder="Search by name or registration no." value={search} onChange={(event) => setSearch(event.target.value)} className="border-slate-300 bg-white" />
            </div>
            {editable && roster.length > 0 && (
              <Button type="button" variant="outline" size="sm" onClick={() => setDraft(Object.fromEntries(roster.map((row) => [String(row.traineeId), "PRESENT"])))}>Mark everyone present</Button>
            )}
          </div>

          <div className="max-h-[28rem] overflow-auto">
            <table className="w-full min-w-[480px] text-left text-sm">
              <caption className="sr-only">Trainee attendance for the selected session</caption>
              <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-th font-semibold text-slate-700"><tr><th scope="col" className="px-4 py-3 font-semibold text-slate-700">Trainee</th><th scope="col" className="px-4 py-3 font-semibold text-slate-700">Registration no.</th><th scope="col" className="px-4 py-3 font-semibold text-slate-700">Attendance</th></tr></thead>
              <tbody>
                {loading ? Array.from({ length: 4 }, (_, i) => <tr key={i} className="border-b border-slate-200"><td colSpan={3} className="px-4 py-3"><div className="h-3.5 w-1/2 animate-pulse rounded bg-secondary" /></td></tr>)
                  : shown.map((row) => {
                    const traineeId = String(row.traineeId);
                    return (
                      <tr key={String(row.id)} className="border-b border-slate-200 transition-colors hover:bg-orange-50/40">
                        <td className="px-4 py-2.5 font-bold text-slate-900">{name(row)}</td>
                        <td className="px-4 py-2.5 tabular-nums text-slate-600">{String(row.registrationNumber ?? "—")}</td>
                        <td className="px-4 py-2">
                          {editable ? (
                            <DropdownSelect
                              aria-label={`Attendance for ${name(row)}`}
                              value={draft[traineeId] ?? ""}
                              onValueChange={(val) => setDraft((prev) => { const next = { ...prev }; if (val) next[traineeId] = val; else delete next[traineeId]; return next; })}
                              placeholder="Not marked"
                              className="h-9 w-36 text-xs"
                              options={[
                                { value: "", label: "Not marked" },
                                ...STATUSES.map((status) => ({ value: status.value, label: status.label })),
                              ]}
                            />
                          ) : <StatusBadge status={draft[traineeId]} className="border-[1.5px] font-bold" />}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
            {!loading && roster.length === 0 && !error && <p className="px-6 py-10 text-center text-sm text-slate-600">No active trainees are enrolled in this batch.</p>}
            {!loading && roster.length > 0 && shown.length === 0 && <p className="px-6 py-10 text-center text-sm text-slate-600">No trainee matches your search.</p>}
          </div>

          {editable && (
            <div className="flex items-center justify-end gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3">
              <span className="text-helper text-slate-600 tabular-nums">{marked} of {roster.length} marked</span>
              <Button type="button" onClick={save} isLoading={saving} disabled={saving || loading || marked === 0}>Save attendance</Button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
