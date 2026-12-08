"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarClock, CheckCircle2, CircleDashed, Users } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input } from "@/components/ui/Input";
import { DropdownSelect } from "@/components/ui/Select";
import { Skeleton } from "@/components/ui/Skeleton";
import { OverflowTooltip } from "@/components/data/OverflowTooltip";
import { StatusBadge } from "@/components/data/StatusBadge";
import { listAll, mutate } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { onDataChanged } from "@/lib/dataEvents";
import { parseApiError } from "@/lib/apiErrors";
import { formatDateOnly } from "@/lib/dateOnly";
import { formatTime12 } from "@/components/ui/time-input";
import { cn } from "@/lib/utils";

const STATUSES = [
  {
    value: "PRESENT",
    label: "Present",
    activeClass: "border-emerald-300 bg-emerald-50 text-emerald-700 font-semibold",
    dotClass: "bg-emerald-500",
  },
  {
    value: "ABSENT",
    label: "Absent",
    activeClass: "border-red-300 bg-red-50 text-red-700 font-semibold",
    dotClass: "bg-red-500",
  },
  {
    value: "LATE",
    label: "Late",
    activeClass: "border-amber-300 bg-amber-50 text-amber-800 font-semibold",
    dotClass: "bg-amber-500",
  },
  {
    value: "EXCUSED",
    label: "Excused",
    activeClass: "border-sky-300 bg-sky-50 text-sky-700 font-semibold",
    dotClass: "bg-sky-500",
  },
] as const;

export const sessionLabel = (row: Row): string =>
  `${formatDateOnly(row.sessionDate)} · ${formatTime12(String(row.startTime ?? ""))}${
    row.endTime ? ` – ${formatTime12(String(row.endTime))}` : ""
  } · ${String(row.batchCode ?? row.batchName ?? "")}${row.topic ? ` · ${String(row.topic)}` : ""}`;

const mapsEqual = (a: Record<string, string>, b: Record<string, string>): boolean => {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  return keysA.every((k) => a[k] === b[k]);
};

/**
 * Attendance register. Sessions load via cached `listAll`, roster loads per batch,
 * and attendance marks map strictly to backend enum PRESENT | ABSENT | LATE | EXCUSED.
 */
export default function AttendanceRegister({
  canMark,
  sessionId,
  onSessionChange,
}: {
  canMark: boolean;
  sessionId: string;
  onSessionChange: (id: string) => void;
}) {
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
        if (!cancelled) {
          setSessionRows(rows.filter((r) => String(r.status ?? "").toUpperCase() !== "CANCELLED"));
        }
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
  const [initialDraft, setInitialDraft] = useState<Record<string, string>>({});
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [rosterLoading, setRosterLoading] = useState(false);
  const [recordsLoading, setRecordsLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [recordsTick, setRecordsTick] = useState(0);
  const [pendingSessionId, setPendingSessionId] = useState<string | null>(null);

  useEffect(
    () => onDataChanged(() => setRecordsTick((value) => value + 1), "/attendance/records"),
    []
  );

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

  // Load attendance records when session changes or records update
  useEffect(() => {
    let cancelled = false;
    if (!sessionId) {
      setInitialDraft({});
      setDraft({});
      return;
    }
    setRecordsLoading(true);
    listAll("/attendance/records", { sessionId })
      .then((records) => {
        if (!cancelled) {
          const loaded = Object.fromEntries(
            records.map((row) => [String(row.traineeId), String(row.status)])
          );
          setInitialDraft(loaded);
          setDraft(loaded);
        }
      })
      .catch((cause) => {
        if (!cancelled) {
          setError(parseApiError(cause, "Unable to load attendance records.").message);
        }
      })
      .finally(() => {
        if (!cancelled) setRecordsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sessionId, recordsTick]);

  const loading = rosterLoading || recordsLoading;

  const traineeName = (row: Row) =>
    [row.firstName, row.lastName].filter(Boolean).join(" ") || String(row.email ?? "Trainee");

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q
      ? roster.filter((row) =>
          `${traineeName(row)} ${String(row.registrationNumber ?? "")}`.toLowerCase().includes(q)
        )
      : roster;
  }, [roster, search]);

  const editable = canMark && session?.status === "OPEN";
  const hasUnsavedChanges = useMemo(
    () => Boolean(session && editable && !loading && !mapsEqual(draft, initialDraft)),
    [session, editable, loading, draft, initialDraft]
  );

  const summary = useMemo(() => {
    let present = 0;
    let absent = 0;
    let late = 0;
    let excused = 0;
    let markedCount = 0;

    for (const row of roster) {
      const status = draft[String(row.traineeId)];
      if (!status) continue;
      markedCount += 1;
      if (status === "PRESENT") present += 1;
      else if (status === "ABSENT") absent += 1;
      else if (status === "LATE") late += 1;
      else if (status === "EXCUSED") excused += 1;
    }

    return {
      total: roster.length,
      marked: markedCount,
      unmarked: Math.max(0, roster.length - markedCount),
      present,
      absent,
      late,
      excused,
    };
  }, [roster, draft]);

  const handleSessionSelect = (nextId: string) => {
    if (nextId === sessionId) return;
    if (hasUnsavedChanges) {
      setPendingSessionId(nextId);
      return;
    }
    setSearch("");
    onSessionChange(nextId);
  };

  const setTraineeStatus = (traineeId: string, nextStatus: string) => {
    setDraft((prev) => {
      const next = { ...prev };
      if (next[traineeId] === nextStatus) {
        delete next[traineeId];
      } else {
        next[traineeId] = nextStatus;
      }
      return next;
    });
  };

  const save = async () => {
    if (saving) return;
    const records = roster
      .filter((row) => draft[String(row.traineeId)])
      .map((row) => ({ traineeId: String(row.traineeId), status: draft[String(row.traineeId)] }));
    if (!records.length) {
      setError("Choose an attendance status for at least one trainee.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      let saved = 0;
      let skipped = 0;
      for (let offset = 0; offset < records.length; offset += 500) {
        const result = await mutate(
          "post",
          `/attendance/sessions/${encodeURIComponent(sessionId)}/records`,
          { records: records.slice(offset, offset + 500) }
        );
        saved += Number((result.data as Row)?.marked ?? 0);
        const skip = (result.data as Row)?.skipped;
        if (Array.isArray(skip)) skipped += skip.length;
      }
      toast.success(
        `Attendance saved for ${saved} trainee${saved === 1 ? "" : "s"}${
          skipped ? `; ${skipped} skipped` : ""
        }.`
      );
    } catch (cause) {
      setError(parseApiError(cause, "Unable to save attendance.").message);
    } finally {
      setSaving(false);
    }
  };

  const allAccountedFor = summary.total > 0 && summary.marked === summary.total;

  const summaryMetrics = [
    {
      label: "Total trainees",
      value: summary.total,
      valueClass: "text-[#142B49]",
      dotClass: "bg-[#64748B]",
    },
    {
      label: "Present",
      value: summary.present,
      valueClass: "text-emerald-700",
      dotClass: "bg-emerald-500",
    },
    {
      label: "Absent",
      value: summary.absent,
      valueClass: "text-red-700",
      dotClass: "bg-red-500",
    },
    {
      label: "Late",
      value: summary.late,
      valueClass: "text-amber-700",
      dotClass: "bg-amber-500",
    },
    {
      label: "Excused",
      value: summary.excused,
      valueClass: "text-sky-700",
      dotClass: "bg-sky-500",
    },
    {
      label: "Unmarked",
      value: summary.unmarked,
      valueClass: "text-[#475569]",
      dotClass: "bg-[#CBD5E1]",
    },
  ];

  return (
    <section
      className="flex flex-col gap-3.5 lg:min-h-0 lg:flex-1"
      aria-label="Attendance register"
    >
      {/* Compact Session Selection Bar */}
      <div className="shrink-0 rounded-[8px] border border-[#E5E7EB] bg-white px-3.5 py-2.5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <label
              htmlFor="reg-session"
              className="shrink-0 text-[13px] font-medium text-[#142B49]"
            >
              Session
            </label>
            <div className="min-w-0 flex-1 sm:max-w-[540px]">
              <DropdownSelect
                className="h-[34px] text-[13px]"
                id="reg-session"
                value={sessionId}
                onValueChange={handleSessionSelect}
                disabled={sessionsLoading && sessionRows.length === 0}
                placeholder={
                  sessionsLoading
                    ? "Loading sessions…"
                    : sessionRows.length
                    ? "Select a class session"
                    : "No class sessions yet"
                }
                options={[
                  {
                    value: "",
                    label: sessionsLoading
                      ? "Loading sessions…"
                      : sessionRows.length
                      ? "Select a class session"
                      : "No class sessions yet",
                  },
                  ...sessionRows.map((row) => ({
                    value: String(row.id),
                    label: sessionLabel(row),
                  })),
                ]}
              />
            </div>
          </div>

          {hasUnsavedChanges && (
            <Badge
              tone="orange"
              className="h-[22px] w-fit shrink-0 rounded-[6px] px-2 text-[11.5px] font-medium"
            >
              Unsaved changes
            </Badge>
          )}
        </div>

        {sessionsError && (
          <p role="alert" className="mt-2 text-[12.5px] text-destructive">
            {sessionsError}{" "}
            <button
              type="button"
              className="font-semibold underline hover:text-[#DE896A]"
              onClick={loadSessions}
            >
              Retry
            </button>
          </p>
        )}
      </div>

      {/* Empty prompt when no session selected */}
      {!session && !sessionsLoading && (
        <div className="flex min-h-[180px] flex-col items-center justify-center rounded-[8px] border border-[#E5E7EB] bg-white px-6 py-8 text-center">
          <CalendarClock className="mb-2.5 h-6 w-6 text-[#64748B] stroke-[1.75]" aria-hidden="true" />
          <p className="text-[15px] font-semibold text-[#142B49]">
            {sessionRows.length ? "Select a class session" : "No class sessions available"}
          </p>
          <p className="mt-1 max-w-md text-[13px] text-[#64748B]">
            {sessionRows.length
              ? "Choose a session above to view its roster and mark trainee attendance."
              : "Create a class session first to start taking attendance."}
          </p>
        </div>
      )}

      {session && (
        <>
          {/* Two-Row Session Summary Card */}
          <div className="shrink-0 rounded-[8px] border border-[#E5E7EB] bg-white px-4 py-3">
            {/* Row 1: Session Topic, Status, and Secondary Metadata */}
            <div className="border-b border-[#F1F5F9] pb-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="min-w-0 break-words text-[16px] font-semibold leading-[22px] text-[#142B49]">
                  {String(session.topic || "Class session")}
                </h2>
                <StatusBadge status={session.status} showDot />
              </div>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] font-normal leading-4 text-[#64748B] tabular-nums">
                {session.batchCode ? (
                  <>
                    <span className="font-medium text-[#475569]">{String(session.batchCode)}</span>
                    <span aria-hidden="true" className="text-[#CBD5E1]">
                      ·
                    </span>
                  </>
                ) : null}
                {session.batchName ? (
                  <>
                    <span>{String(session.batchName)}</span>
                    <span aria-hidden="true" className="text-[#CBD5E1]">
                      ·
                    </span>
                  </>
                ) : null}
                <span>{formatDateOnly(session.sessionDate)}</span>
                <span aria-hidden="true" className="text-[#CBD5E1]">
                  ·
                </span>
                <span>
                  {formatTime12(String(session.startTime ?? ""))}
                  {session.endTime ? ` – ${formatTime12(String(session.endTime))}` : ""}
                </span>
              </p>
            </div>

            {/* Row 2: Six Evenly Distributed Live Metrics */}
            <div className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3 lg:grid-cols-6 lg:gap-0 lg:divide-x lg:divide-[#F1F5F9]">
              {summaryMetrics.map((metric, idx) => (
                <div
                  key={metric.label}
                  className={cn(
                    "min-w-0",
                    idx > 0 && "lg:pl-3.5",
                    idx < summaryMetrics.length - 1 && "lg:pr-3.5"
                  )}
                >
                  <div className="flex items-center gap-1.5">
                    {idx === 0 ? (
                      <Users className="h-3.5 w-3.5 shrink-0 text-[#64748B]" aria-hidden="true" />
                    ) : (
                      <span
                        aria-hidden="true"
                        className={cn("h-2 w-2 shrink-0 rounded-full", metric.dotClass)}
                      />
                    )}
                    <span className="truncate text-[12px] font-medium leading-4 text-[#64748B]">
                      {metric.label}
                    </span>
                  </div>
                  <p
                    className={cn(
                      "mt-0.5 text-[18px] font-semibold leading-[22px] tabular-nums",
                      metric.valueClass
                    )}
                  >
                    {metric.value}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Three-Part Flex Attendance Panel: Fixed Toolbar + Scrollable List + Fixed Bottom Footer */}
          <div className="flex flex-col overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white lg:min-h-0 lg:flex-1">
            {/* Fixed Top Area (Notices + Toolbar) */}
            <div className="shrink-0">
              {!editable && (
                <p className="border-b border-[#E5E7EB] bg-[#FDF3F0] px-4 py-2 text-[12.5px] text-[#8C4438]">
                  {session.status === "OPEN"
                    ? "Your role can view this register but not mark attendance."
                    : "This session is closed. Edit the session to reopen it for attendance changes."}
                </p>
              )}

              {error && (
                <p
                  role="alert"
                  className="border-b border-[#E5E7EB] bg-red-50 px-4 py-2 text-[13px] text-destructive"
                >
                  {error}
                </p>
              )}

              <div className="flex flex-col gap-2.5 border-b border-[#E5E7EB] px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 flex-1 sm:max-w-sm">
                  <label htmlFor="reg-search" className="sr-only">
                    Search trainees
                  </label>
                  <Input
                    id="reg-search"
                    type="search"
                    placeholder="Search by name or registration no."
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    className="h-[34px] text-[13px]"
                  />
                </div>

                {editable && roster.length > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() =>
                      setDraft(
                        Object.fromEntries(roster.map((row) => [String(row.traineeId), "PRESENT"]))
                      )
                    }
                    className="h-[34px] shrink-0 px-3.5 text-[13px] font-medium max-sm:min-h-11"
                  >
                    Mark everyone present
                  </Button>
                )}
              </div>
            </div>

            {/* Independently Scrollable Trainee List (the ONLY vertical scroll region inside register) */}
            <div className="min-h-0 flex-1 overflow-auto max-lg:max-h-[60dvh] [scrollbar-width:thin] [scrollbar-color:#CBD5E1_transparent]">
              <table className="w-full min-w-[680px] table-fixed text-left text-[13px]">
                <caption className="sr-only">Trainee attendance for the selected session</caption>
                <colgroup>
                  <col />
                  <col className="w-[165px]" />
                  <col className="w-[356px]" />
                </colgroup>
                <thead className="sticky top-0 z-10 border-b border-[#E5E7EB] bg-[#F6F7F9]">
                  <tr className="h-[38px]">
                    <th
                      scope="col"
                      className="px-4 text-left align-middle text-[12.5px] font-medium text-[#475569]"
                    >
                      Trainee
                    </th>
                    <th
                      scope="col"
                      className="px-4 text-left align-middle text-[12.5px] font-medium text-[#475569]"
                    >
                      Registration no.
                    </th>
                    <th
                      scope="col"
                      className="px-4 text-left align-middle text-[12.5px] font-medium text-[#475569]"
                    >
                      Attendance
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    Array.from({ length: 4 }, (_, i) => (
                      <tr
                        key={i}
                        className="h-[50px] border-b border-[#F1F5F9] align-middle last:border-b-0"
                      >
                        <td className="px-4">
                          <Skeleton className="h-4 w-44" />
                        </td>
                        <td className="px-4">
                          <Skeleton className="h-3.5 w-24" />
                        </td>
                        <td className="px-4">
                          <Skeleton className="h-8 w-[312px] rounded-[6px]" />
                        </td>
                      </tr>
                    ))
                  ) : (
                    shown.map((row) => {
                      const traineeId = String(row.traineeId);
                      const fullName = traineeName(row);
                      const regNo = String(row.registrationNumber ?? "—");
                      const selectedStatus = draft[traineeId] ?? "";

                      return (
                        <tr
                          key={String(row.id)}
                          className="h-[50px] border-b border-[#F1F5F9] align-middle transition-colors duration-150 hover:bg-[#FDF3F0] motion-reduce:transition-none last:border-b-0"
                        >
                          <td className="px-4 align-middle">
                            <OverflowTooltip text={fullName} className="block w-full min-w-0">
                              <span className="block truncate text-[13px] font-medium text-[#142B49]">
                                {fullName}
                              </span>
                            </OverflowTooltip>
                          </td>
                          <td className="px-4 align-middle text-[13px] font-normal text-[#64748B] tabular-nums">
                            <span className="block truncate">{regNo}</span>
                          </td>
                          <td className="px-4 align-middle">
                            {editable ? (
                              <div
                                role="radiogroup"
                                aria-label={`Attendance for ${fullName}`}
                                className="inline-flex items-center gap-1.5"
                              >
                                {STATUSES.map((status) => {
                                  const isSelected = selectedStatus === status.value;
                                  return (
                                    <button
                                      key={status.value}
                                      type="button"
                                      role="radio"
                                      aria-checked={isSelected}
                                      onClick={() => setTraineeStatus(traineeId, status.value)}
                                      className={cn(
                                        "inline-flex h-8 min-w-[74px] items-center justify-center rounded-[6px] border px-2.5 text-[12.5px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] focus-visible:ring-offset-1 motion-reduce:transition-none max-sm:min-h-10 cursor-pointer",
                                        isSelected
                                          ? status.activeClass
                                          : "border-[#E5E7EB] bg-white font-medium text-[#64748B] hover:border-[#CBD5E1] hover:bg-[#FDF3F0] hover:text-[#142B49]"
                                      )}
                                    >
                                      {status.label}
                                    </button>
                                  );
                                })}
                              </div>
                            ) : (
                              <StatusBadge status={selectedStatus || undefined} />
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>

              {!loading && roster.length === 0 && !error && (
                <p className="px-6 py-10 text-center text-[13px] text-[#64748B]">
                  No active trainees are enrolled in this batch.
                </p>
              )}
              {!loading && roster.length > 0 && shown.length === 0 && (
                <p className="px-6 py-10 text-center text-[13px] text-[#64748B]">
                  No trainee matches your search.
                </p>
              )}
            </div>

            {/* Separate Fixed Bottom Footer Outside Scroll Container */}
            {editable && (
              <div className="flex shrink-0 flex-col gap-2.5 border-t border-[#E5E7EB] bg-white px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] tabular-nums">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#142B49]">
                    {allAccountedFor ? (
                      <CheckCircle2
                        className="h-4 w-4 shrink-0 text-emerald-600"
                        aria-hidden="true"
                      />
                    ) : (
                      <CircleDashed
                        className="h-4 w-4 shrink-0 text-[#64748B]"
                        aria-hidden="true"
                      />
                    )}
                    <span>
                      {summary.marked} of {summary.total} marked
                    </span>
                  </span>

                  {allAccountedFor && (
                    <span className="text-[12px] font-medium text-emerald-700">
                      All trainees accounted for
                    </span>
                  )}

                  {hasUnsavedChanges && (
                    <span className="text-[12px] font-medium text-[#8C4438]">
                      Unsaved changes
                    </span>
                  )}
                </div>

                <Button
                  type="button"
                  onClick={save}
                  className="h-[34px] shrink-0 px-4 text-[13px] font-medium max-sm:min-h-11 max-sm:w-full sm:h-9"
                  isLoading={saving}
                  disabled={saving || loading || summary.marked === 0}
                >
                  Save attendance
                </Button>
              </div>
            )}
          </div>
        </>
      )}

      <ConfirmDialog
        open={pendingSessionId !== null}
        onOpenChange={(next) => {
          if (!next) setPendingSessionId(null);
        }}
        title="Discard unsaved attendance changes?"
        description="You have unsaved attendance marks for the current session. Switching sessions will discard them."
        confirmLabel="Switch session"
        onConfirm={() => {
          if (pendingSessionId !== null) {
            setSearch("");
            onSessionChange(pendingSessionId);
          }
          setPendingSessionId(null);
        }}
      />
    </section>
  );
}
