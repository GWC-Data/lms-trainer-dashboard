"use client";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { StatusBadge } from "@/components/data/StatusBadge";
import { listAll, mutate } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { useListQuery } from "@/hooks/useListQuery";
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
 * Attendance register. Sessions come from the same list the sessions table uses and reload whenever
 * any write succeeds (lib/dataEvents), so a session created a moment ago is selectable immediately.
 * The roster is the batch's ACTIVE enrolments; nobody is pre-marked. Posts to
 * POST /attendance/sessions/:id/records in chunks of 500 (backend limit).
 */
export default function AttendanceRegister({ canMark, sessionId, onSessionChange }: { canMark: boolean; sessionId: string; onSessionChange: (id: string) => void }) {
  const sessions = useListQuery("/attendance/sessions", {}, 1, 50);
  const session = sessions.rows.find((row) => String(row.id) === sessionId);
  const batchId = String(session?.batchId ?? "");

  const [roster, setRoster] = useState<Row[]>([]);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [tick, setTick] = useState(0);

  useEffect(() => onDataChanged(() => setTick((value) => value + 1), "/attendance"), []);

  useEffect(() => {
    let cancelled = false;
    if (!batchId || !sessionId) { setRoster([]); setDraft({}); return; }
    setLoading(true); setError("");
    Promise.all([
      listAll("/enrollments", { batchId, enrollmentStatus: "ACTIVE" }),
      listAll("/attendance/records", { sessionId }),
    ]).then(([enrollments, records]) => {
      if (cancelled) return;
      setRoster(enrollments);
      setDraft(Object.fromEntries(records.map((row) => [String(row.traineeId), String(row.status)])));
    }).catch((cause) => { if (!cancelled) setError(parseApiError(cause, "Unable to load the register.").message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [batchId, sessionId, tick]);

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
      <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
        <label htmlFor="reg-session" className="text-sm font-medium text-foreground">Class session</label>
        <select id="reg-session" className="mt-1.5 h-control w-full rounded-lg border border-input bg-card px-3 text-control focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" value={sessionId} onChange={(event) => onSessionChange(event.target.value)} disabled={sessions.loading && sessions.rows.length === 0}>
          <option value="">{sessions.loading ? "Loading sessions…" : sessions.rows.length ? "Select a session" : "No class sessions yet"}</option>
          {sessions.rows.map((row) => <option key={String(row.id)} value={String(row.id)}>{sessionLabel(row)}</option>)}
        </select>
        {sessions.error && <p role="alert" className="mt-2 text-xs text-destructive">{sessions.error} <button type="button" className="underline" onClick={sessions.reload}>Retry</button></p>}
        {!sessions.loading && !sessions.error && sessions.rows.length === 0 && <p className="mt-2 text-helper text-muted-foreground">Create a class session first; it will appear here.</p>}
      </div>

      {session && (
        <div className="rounded-xl border border-border bg-card shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">{String(session.topic || "Class session")}</p>
              <p className="text-helper text-muted-foreground tabular-nums">
                {String(session.batchName ?? "")} · {formatDateOnly(session.sessionDate)} · {formatTime12(String(session.startTime ?? ""))}{session.endTime ? ` – ${formatTime12(String(session.endTime))}` : ""}
              </p>
            </div>
            <div className="flex items-center gap-3 text-helper text-muted-foreground">
              <StatusBadge status={session.status} />
              <span className="tabular-nums">{roster.length} trainees · {marked} marked</span>
            </div>
          </div>

          {!editable && <p className="border-b border-border bg-secondary/40 px-4 py-2 text-helper text-muted-foreground">{session.status === "OPEN" ? "Your role can view this register but not mark attendance." : "This session is closed. Reopen it from the sessions table to change attendance."}</p>}
          {error && <p role="alert" className="border-b border-border px-4 py-2 text-sm text-destructive">{error}</p>}

          <div className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3">
            <div className="min-w-48 flex-1 sm:max-w-xs">
              <label htmlFor="reg-search" className="sr-only">Search trainees</label>
              <Input id="reg-search" type="search" placeholder="Search by name or registration no." value={search} onChange={(event) => setSearch(event.target.value)} />
            </div>
            {editable && roster.length > 0 && (
              <Button type="button" variant="outline" size="sm" onClick={() => setDraft(Object.fromEntries(roster.map((row) => [String(row.traineeId), "PRESENT"])))}>Mark everyone present</Button>
            )}
          </div>

          <div className="max-h-[28rem] overflow-auto">
            <table className="w-full min-w-[480px] text-left text-sm">
              <caption className="sr-only">Trainee attendance for the selected session</caption>
              <thead className="sticky top-0 bg-secondary/80 text-xs font-semibold text-muted-foreground backdrop-blur"><tr><th scope="col" className="px-4 py-2.5">Trainee</th><th scope="col" className="px-4 py-2.5">Registration no.</th><th scope="col" className="px-4 py-2.5">Attendance</th></tr></thead>
              <tbody>
                {loading ? Array.from({ length: 4 }, (_, i) => <tr key={i} className="border-t border-border"><td colSpan={3} className="px-4 py-3"><div className="h-3.5 w-1/2 animate-pulse rounded bg-secondary" /></td></tr>)
                  : shown.map((row) => {
                    const traineeId = String(row.traineeId);
                    return (
                      <tr key={String(row.id)} className="border-t border-border">
                        <td className="px-4 py-2.5 font-medium text-foreground">{name(row)}</td>
                        <td className="px-4 py-2.5 tabular-nums text-muted-foreground">{String(row.registrationNumber ?? "—")}</td>
                        <td className="px-4 py-2">
                          {editable ? (
                            <select aria-label={`Attendance for ${name(row)}`} value={draft[traineeId] ?? ""} onChange={(event) => setDraft((prev) => { const next = { ...prev }; if (event.target.value) next[traineeId] = event.target.value; else delete next[traineeId]; return next; })} className="h-9 w-36 rounded-lg border border-input bg-card px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                              <option value="">Not marked</option>
                              {STATUSES.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}
                            </select>
                          ) : <StatusBadge status={draft[traineeId]} />}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
            {!loading && roster.length === 0 && !error && <p className="px-6 py-10 text-center text-sm text-muted-foreground">No active trainees are enrolled in this batch.</p>}
            {!loading && roster.length > 0 && shown.length === 0 && <p className="px-6 py-10 text-center text-sm text-muted-foreground">No trainee matches your search.</p>}
          </div>

          {editable && (
            <div className="flex items-center justify-end gap-3 border-t border-border bg-secondary/40 px-4 py-3">
              <span className="text-helper text-muted-foreground tabular-nums">{marked} of {roster.length} marked</span>
              <Button type="button" onClick={save} isLoading={saving} disabled={saving || loading || marked === 0}>Save attendance</Button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
