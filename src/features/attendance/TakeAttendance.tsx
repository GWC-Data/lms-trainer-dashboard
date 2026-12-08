"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CalendarOff,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Info,
  RefreshCw,
  Replace,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/Input";
import { DropdownSelect } from "@/components/ui/Select";
import {
  ATTENDANCE_STATUS_STYLES,
  INVALID_TILE,
  MUTED_NUMBER,
  MUTED_TILE,
  attendanceStatusStyle,
  type AttendanceStatusKey,
} from "./statusStyles";
import { Skeleton } from "@/components/ui/Skeleton";
import { TimeInput, formatTime12 } from "@/components/ui/time-input";
import { AttendanceTiles } from "./AttendanceTiles";
import { InAppRegister } from "./InAppRegister";
import { listAll } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { dateOnly, formatDateOnly } from "@/lib/dateOnly";
import { isBatchEligibleForNewContent } from "@/lib/batchStatus";
import { parseApiError, apiErrorMessage } from "@/lib/apiErrors";
import { onDataChanged } from "@/lib/dataEvents";
import { cn } from "@/lib/utils";
import { apiClient } from "@/services/api/apiClient";
import type { Holiday } from "@/services/types/trainerCalendar.types";
import {
  REGISTER_STATUSES,
  attendanceTemplateFileName,
  downloadAttendanceTemplate,
  previewAttendanceUpload,
  submitAttendanceRegister,
  submitInAppAttendance,
  type RegisterPreview,
  type RegisterPreviewRow,
  type RegisterStatus,
  type RegisterSubmitResult,
} from "@/services/api/attendanceRegisterApi";

const MAX_FILE_BYTES = 2 * 1024 * 1024;
const REMARKS_MAX = 500;

/** Row errors the trainer can fix by editing the preview; every other error means the file itself must be replaced. */
const EDITABLE_CODES = new Set(["BLANK_STATUS", "INVALID_STATUS", "REMARKS_TOO_LONG"]);

const STATUS_OPTIONS = [
  { value: "", label: "Select status" },
  ...REGISTER_STATUSES.map((s) => ({
    value: s,
    label: s.charAt(0) + s.slice(1).toLowerCase(),
    dot: ATTENDANCE_STATUS_STYLES[s as AttendanceStatusKey]?.dot,
  })),
];

interface EditableRow extends RegisterPreviewRow {
  key: string;
}

/** A time range on the chosen day that already has attendance taken (HH:mm, 24h). */
interface TakenSlot {
  start: string;
  end: string | null;
}

const minutes = (hhmm: string): number => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

const labelClass = "mb-1.5 block text-[12.5px] font-medium text-[#142B49]";

export interface HistoryFilter {
  institutionId?: string;
  batchId?: string;
  date?: string;
}

export default function TakeAttendance({ onViewHistory }: { onViewHistory: (filter?: HistoryFilter) => void }) {
  // ---- authorised batches (paginated fully by listAll) -------------------------------------------------
  const [batches, setBatches] = useState<Row[] | null>(null);
  const [batchesError, setBatchesError] = useState("");
  const [loadTick, setLoadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setBatchesError("");
    listAll("/batches")
      .then((rows) => {
        if (!cancelled) setBatches(rows);
      })
      .catch((cause) => {
        if (!cancelled) {
          setBatches([]);
          setBatchesError(parseApiError(cause, "Unable to load your batches.").message);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [loadTick]);

  const usableBatches = useMemo(
    () => (batches ?? []).filter(isBatchEligibleForNewContent),
    [batches]
  );

  const institutions = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of usableBatches) {
      const id = String(b.institutionId ?? "");
      if (id) map.set(id, String(b.institutionName ?? "Institution"));
    }
    return [...map.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [usableBatches]);

  // ---- selection ----------------------------------------------------------------------------------------
  const [institutionId, setInstitutionId] = useState("");
  const [batchId, setBatchId] = useState("");
  // null until the trainer touches the picker: the date then defaults to today (when the batch allows it).
  const [pickedDate, setSessionDate] = useState<string | null>(null);
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");

  const effectiveInstitutionId =
    institutions.some((i) => i.id === institutionId) ? institutionId : institutions.length === 1 ? institutions[0].id : "";

  const institutionBatches = useMemo(
    () =>
      usableBatches
        .filter((b) => String(b.institutionId ?? "") === effectiveInstitutionId)
        .sort((a, b) => String(a.name).localeCompare(String(b.name))),
    [usableBatches, effectiveInstitutionId]
  );

  const effectiveBatchId =
    institutionBatches.some((b) => String(b.id) === batchId)
      ? batchId
      : institutionBatches.length === 1
      ? String(institutionBatches[0].id)
      : "";
  const batch = institutionBatches.find((b) => String(b.id) === effectiveBatchId);

  const today = dateOnly(new Date());
  const sessionDate = pickedDate ?? today;
  const batchStart = batch ? dateOnly(batch.startDate) : "";
  const batchEnd = batch ? dateOnly(batch.endDate) : "";
  // Earliest day anyone was enrolled (a new field on the batch). A day before it has an empty roster, so it is not offered.
  const firstEnrolledOn = batch?.firstEnrolledOn ? dateOnly(batch.firstEnrolledOn) : "";
  const minDate = firstEnrolledOn && firstEnrolledOn > batchStart ? firstEnrolledOn : batchStart;
  const notStarted = Boolean(batchStart && batchStart > today);
  const maxDate = batchEnd && batchEnd < today ? batchEnd : today;
  const dateValid = Boolean(sessionDate) && !notStarted && sessionDate >= minDate && sessionDate <= maxDate;

  /** ROSTER_EMPTY gets a message that says what to do; every other failure keeps its own message. */
  const attendanceErrorMessage = (cause: unknown, fallback?: string): string => {
    if (parseApiError(cause).code === "ROSTER_EMPTY") {
      return (
        `No trainees were enrolled in this batch on ${formatDateOnly(effectiveDate)}. ` +
        (firstEnrolledOn ? `Trainees were enrolled from ${formatDateOnly(firstEnrolledOn)}. ` : "") +
        "Pick a date on or after that, or ask your admin to correct the enrollment date."
      );
    }
    return apiErrorMessage(cause, fallback);
  };
  const effectiveDate = dateValid ? sessionDate : "";

  // Attendance & holidays already set on the chosen batch + day (see the effect below).
  const [taken, setTaken] = useState<{ key: string; state: "ready" | "error"; slots: TakenSlot[]; holiday: Holiday | null } | null>(null);
  const takenKey = effectiveBatchId && effectiveDate ? `${effectiveBatchId}|${effectiveDate}` : "";
  const takenState = takenKey && taken?.key === takenKey ? taken.state : takenKey ? "loading" : "idle";
  const takenSlots = takenState === "ready" && taken ? taken.slots : [];
  const holidayForDay = takenState === "ready" && taken ? taken.holiday : null;
  const holidayConflict = holidayForDay
    ? `${formatDateOnly(effectiveDate)} is marked as a holiday (${holidayForDay.title}). Attendance cannot be taken on a leave day.`
    : "";
  // The day's lookup failing is shown and blocks the register; "loading" does not (the server checks the time again on submit).
  const takenBlocked = takenState === "error";
  const slotLabel = (s: TakenSlot) => `${formatTime12(s.start)}${s.end ? ` – ${formatTime12(s.end)}` : ""}`;
  // Same rule as the server: intervals that share any minutes clash, back-to-back sessions do not.
  const clashing =
    startTime && endTime && minutes(endTime) > minutes(startTime)
      ? takenSlots.find((s) => {
          const a = minutes(s.start);
          const b = s.end ? minutes(s.end) : a;
          return s.end ? minutes(startTime) < b && a < minutes(endTime) : a >= minutes(startTime) && a < minutes(endTime);
        })
      : undefined;
  const timeConflict = clashing
    ? `${slotLabel(clashing)} is already taken for ${formatDateOnly(effectiveDate)}. Choose a different time.`
    : "";

  const timesFilled = Boolean(startTime && endTime);
  const timesValid = timesFilled && minutes(endTime) > minutes(startTime);
  // Batch + date are enough to load the roster and download the template; the times are only needed to submit / upload.
  const scopeValid = Boolean(effectiveBatchId && effectiveDate);
  const formValid = Boolean(scopeValid && timesValid && !timeConflict && !holidayForDay);
  const [timesAttempted, setTimesAttempted] = useState(false);
  const startError = timesAttempted && !startTime ? "Enter start time" : "";
  const endError = timesAttempted && !endTime ? "Enter end time" : timesFilled && !timesValid ? "End time must be later than start time" : "";
  const startShown = startError || timeConflict;
  /** Used by Submit / Choose file: shows the inline time errors, focuses the first bad field, and says whether the times are fine. */
  const requireTimes = (): boolean => {
    if (timesValid && !timeConflict) return true;
    setTimesAttempted(true);
    window.setTimeout(() => document.getElementById(!startTime ? "att-start" : "att-end")?.focus(), 0);
    return false;
  };

  // ---- upload / preview / submit state -------------------------------------------------------------------
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<RegisterPreview | null>(null);
  const [rows, setRows] = useState<EditableRow[]>([]);
  const [previewing, setPreviewing] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [result, setResult] = useState<(RegisterSubmitResult & { reconciled?: boolean }) | null>(null);
  // "Mark in app" (default) or the Excel register; both end in the same success / already-taken states.
  const [mode, setMode] = useState<"app" | "excel">("app");
  const submitLock = useRef(false);
  const requestSeq = useRef(0);
  // Attendance already recorded for the chosen batch + date, looked up from the existing sessions API
  // (GET /attendance/sessions?batchId&date&limit=50) as soon as both are chosen, before any time is entered.
  // Any non-cancelled session with marked records counts as taken; a session with nothing marked does not, even when
  // it is CLOSED (its marked trainees were deleted, which removes their records but leaves the session closed). `date` is the IST calendar day the picker shows and the server filters on the
  // date column, so the response is never compared client-side. The answer is keyed to the batch + date it was
  // fetched for, and a failed lookup is its own state: it is shown, never treated as "not taken".
  const [takenTick, setTakenTick] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => onDataChanged(() => setTakenTick((n) => n + 1), "/attendance/calendar"), []);

  const resetUpload = useCallback(() => {
    requestSeq.current += 1; // drop any in-flight preview
    setFile(null);
    setPreview(null);
    setRows([]);
    setPreviewError("");
    setSubmitError("");
    setPreviewing(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, []);

  // Any change to the selection invalidates an uploaded file and its preview.
  const selectionKey = `${effectiveInstitutionId}|${effectiveBatchId}|${effectiveDate}|${startTime}|${endTime}`;
  const lastSelection = useRef(selectionKey);
  useEffect(() => {
    if (lastSelection.current !== selectionKey) {
      lastSelection.current = selectionKey;
      resetUpload();
      setResult(null);
    }
  }, [selectionKey, resetUpload]);

  // Times copied from the day's scheduled session, so a later batch/date change can clear them again.
  const prefilled = useRef<{ start: string; end: string } | null>(null);
  const prefilledKey = useRef("");
  useEffect(() => {
    const previous = prefilled.current;
    // Only a different batch/date drops them (a refresh after submit must keep the times the result shows).
    if (previous && prefilledKey.current !== takenKey) {
      prefilled.current = null;
      setStartTime((v) => (v === previous.start ? "" : v));
      setEndTime((v) => (v === previous.end ? "" : v));
    }
    if (!takenKey) return;
    let current = true;
    Promise.all([
      apiClient.get<{ data?: Array<Record<string, unknown>> }>("/attendance/sessions", {
        params: { batchId: effectiveBatchId, date: effectiveDate, limit: 50 },
      }),
      apiClient
        .get<{ data?: Holiday[] }>("/attendance/holidays", {
          params: { startDate: effectiveDate, endDate: effectiveDate, batchId: effectiveBatchId },
        })
        .catch(() => ({ data: { data: [] as Holiday[] } })),
    ])
      .then(([res, holRes]) => {
        if (!current) return;
        const live = (res.data?.data ?? []).filter((s) => !s.cancelledAt && String(s.status ?? "").toUpperCase() !== "CANCELLED");
        // A batch can have several sessions a day. The ones with attendance taken block their time slot.
        const slots: TakenSlot[] = live
          .filter((s) => Number(s.markedCount ?? 0) > 0 && s.startTime)
          .map((s) => ({ start: String(s.startTime).slice(0, 5), end: s.endTime ? String(s.endTime).slice(0, 5) : null }))
          .sort((a, b) => a.start.localeCompare(b.start));
        const holidays = Array.isArray(holRes.data?.data) ? holRes.data.data : [];
        const holiday = holidays.find((h) => h.batchId.toLowerCase() === effectiveBatchId.toLowerCase()) ?? null;
        setTaken({ key: takenKey, state: "ready", slots, holiday });
        if (holiday) return;
        // An empty scheduled session (OPEN, or CLOSED with its records gone) for this batch + day: the register records into it when the
        // time overlaps, so start from its times (still editable; empty fields only, so nothing already typed is overwritten).
        const scheduled = live.find(
          (s) => Number(s.markedCount ?? 0) === 0 && ["OPEN", "CLOSED"].includes(String(s.status ?? "").toUpperCase()) && s.startTime && s.endTime
        );
        if (!scheduled) return;
        const start = String(scheduled.startTime).slice(0, 5);
        const end = String(scheduled.endTime).slice(0, 5);
        prefilled.current = { start, end };
        prefilledKey.current = takenKey;
        setStartTime((v) => v || start);
        setEndTime((v) => v || end);
      })
      .catch(() => {
        if (current) setTaken({ key: takenKey, state: "error", slots: [], holiday: null });
      });
    return () => {
      current = false;
    };
  }, [takenKey, effectiveBatchId, effectiveDate, takenTick]);

  const runPreview = async (selected: File) => {
    if (!formValid) return;
    const seq = ++requestSeq.current;
    setPreviewing(true);
    setPreviewError("");
    setPreview(null);
    setRows([]);
    try {
      const data = await previewAttendanceUpload({
        file: selected,
        batchId: effectiveBatchId,
        sessionDate: effectiveDate,
        startTime,
        endTime,
      });
      if (seq !== requestSeq.current) return;
      setPreview(data);
      setRows(data.rows.map((r, i) => ({ ...r, key: `${r.rowNumber}-${i}` })));
    } catch (cause) {
      if (seq !== requestSeq.current) return;
      setPreviewError(attendanceErrorMessage(cause, "The file could not be validated."));
    } finally {
      if (seq === requestSeq.current) setPreviewing(false);
    }
  };

  const onFileChosen = (selected: File | undefined) => {
    if (!selected) return;
    if (!/\.xlsx$/i.test(selected.name)) {
      setPreviewError("Only .xlsx files are supported. Download the template and fill it in.");
      return;
    }
    if (selected.size > MAX_FILE_BYTES) {
      setPreviewError("The file is larger than 2 MB.");
      return;
    }
    setFile(selected);
    void runPreview(selected);
  };

  const download = async () => {
    if (!scopeValid || downloading || takenBlocked || holidayForDay) return;
    setDownloading(true);
    try {
      await downloadAttendanceTemplate(
        effectiveBatchId,
        effectiveDate,
        attendanceTemplateFileName({ code: batch?.code, name: batch?.name }, effectiveDate)
      );
    } catch (cause) {
      toast.error("Template could not be downloaded", { description: attendanceErrorMessage(cause) });
    } finally {
      setDownloading(false);
    }
  };

  // ---- live validation of editable preview rows ------------------------------------------------------
  const evaluated = useMemo(
    () =>
      rows.map((row) => {
        const fixed = row.errors.filter((e) => !EDITABLE_CODES.has(e.code));
        const live: Array<{ code: string; message: string }> = [];
        if (!row.status) {
          const serverInvalid = row.errors.find((e) => e.code === "INVALID_STATUS");
          live.push(serverInvalid ?? { code: "BLANK_STATUS", message: "Attendance status is required" });
        }
        if (row.remarks.length > REMARKS_MAX) {
          live.push({ code: "REMARKS_TOO_LONG", message: `Remarks cannot exceed ${REMARKS_MAX} characters` });
        }
        return { row, errors: [...fixed, ...live], editable: Boolean(row.enrollmentId) };
      }),
    [rows]
  );

  const counts = useMemo(() => {
    const c = { present: 0, absent: 0, late: 0, excused: 0, blank: 0 };
    for (const { row } of evaluated) {
      if (!row.status) c.blank += 1;
      else c[row.status.toLowerCase() as "present" | "absent" | "late" | "excused"] += 1;
    }
    return c;
  }, [evaluated]);

  const rowsWithErrors = evaluated.filter((e) => e.errors.length > 0).length;
  const structuralOk =
    !!preview &&
    preview.fileErrors.length === 0 &&
    preview.missingTrainees.length === 0 &&
    preview.unresolvedTrainees.length === 0 &&
    rows.length > 0 &&
    rows.every((r) => r.enrollmentId) &&
    new Set(rows.map((r) => r.enrollmentId)).size === rows.length;
  const canSubmit = structuralOk && rowsWithErrors === 0 && !previewing && !submitting && !timeConflict;
  const errorCount = preview
    ? rowsWithErrors + preview.fileErrors.length + preview.unresolvedTrainees.length + (preview.missingTrainees.length > 0 ? 1 : 0)
    : 0;

  const updateRow = (key: string, patch: Partial<EditableRow>) =>
    setRows((current) => current.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  // ---- submit ----------------------------------------------------------------------------------------
  const reconcile = async (): Promise<boolean> => {
    // After an uncertain outcome (no response), look for the session instead of blindly retrying.
    try {
      const res = await apiClient.get<{ data?: Row[] }>("/attendance/sessions", {
        params: { batchId: effectiveBatchId, date: effectiveDate, limit: 50, t: Date.now() },
      });
      // The session this submit created: the day's live one at its start time that has attendance marked.
      const found = (res.data?.data ?? []).find(
        (s) =>
          String(s.status ?? "").toUpperCase() !== "CANCELLED" &&
          !s.cancelledAt &&
          String(s.startTime ?? "").slice(0, 5) === startTime &&
          Number(s.markedCount ?? 0) > 0
      );
      if (found) {
        setResult({
          sessionId: String(found.id),
          status: "CLOSED",
          marked: Number(found.markedCount ?? rows.length),
          summary: {
            present: Number(found.presentCount ?? 0),
            absent: Number(found.absentCount ?? 0),
            late: Number(found.lateCount ?? 0),
            excused: Number(found.excusedCount ?? 0),
          },
          reconciled: true,
        });
        return true;
      }
    } catch {
      /* fall through */
    }
    return false;
  };

  /** Shared by both paths: one lock, one success state, one "connection dropped" recovery, one already-taken handler. */
  const runSubmit = async (call: () => Promise<RegisterSubmitResult>) => {
    if (submitLock.current) return;
    submitLock.current = true;
    setSubmitting(true);
    setSubmitError("");
    try {
      const data = await call();
      setResult(data);
      setTakenTick((n) => n + 1);
      toast.success(`Attendance submitted for ${data.marked} trainee${data.marked === 1 ? "" : "s"}`);
    } catch (cause) {
      const parsed = parseApiError(cause);
      if (parsed.network) {
        const recovered = await reconcile();
        if (recovered) {
          toast.success("Attendance was submitted. The connection dropped before the confirmation arrived.");
        } else {
          setSubmitError(
            "We could not confirm whether the attendance was saved. Check Attendance history before submitting again."
          );
        }
      } else {
        // ATTENDANCE_TIME_TAKEN: someone else took that time since the page loaded; refresh the day's slots and say so.
        if (parsed.code === "ATTENDANCE_TIME_TAKEN") setTakenTick((n) => n + 1);
        setSubmitError(apiErrorMessage(cause, "Attendance could not be submitted."));
      }
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  };

  const submit = async () => {
    if (!canSubmit || !preview) return;
    await runSubmit(() =>
      submitAttendanceRegister({
        batchId: effectiveBatchId,
        sessionDate: effectiveDate,
        startTime,
        endTime,
        rosterHash: preview.rosterHash,
        rows: rows.map((r) => ({
          enrollmentId: r.enrollmentId as string,
          status: r.status as RegisterStatus,
          remarks: r.remarks.trim() || undefined,
        })),
      })
    );
  };

  const submitInApp = async (entries: Array<{ enrollmentId: string; status: RegisterStatus; remarks?: string }>) => {
    if (!formValid) return;
    await runSubmit(() =>
      submitInAppAttendance({ batchId: effectiveBatchId, sessionDate: effectiveDate, startTime, endTime, entries })
    );
  };

  const startNew = () => {
    setTakenTick((n) => n + 1);
    resetUpload();
    setResult(null);
  };

  // ---- render ----------------------------------------------------------------------------------------
  if (batches === null) {
    return (
      <div className="space-y-3" role="status" aria-label="Loading your batches">
        <Skeleton className="h-40 w-full rounded-[8px]" />
        <Skeleton className="h-32 w-full rounded-[8px]" />
      </div>
    );
  }

  if (batchesError) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3 rounded-[8px] border border-[#E5E7EB] bg-white p-4">
        <p className="text-[13px] text-destructive">{batchesError}</p>
        <Button variant="outline" size="sm" onClick={() => setLoadTick((n) => n + 1)}>
          <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden="true" /> Try again
        </Button>
      </div>
    );
  }

  if (usableBatches.length === 0) {
    return (
      <div className="rounded-[8px] border border-[#E5E7EB] bg-white p-8 text-center">
        <p className="text-[15px] font-semibold text-[#142B49]">No active or upcoming batches.</p>
        <p className="mt-1 text-[13px] text-[#64748B]">Attendance can be taken once you are assigned to an active batch. Past attendance stays available in history.</p>
      </div>
    );
  }

  if (result) {
    return (
      <section className="rounded-[8px] border border-emerald-200 bg-white p-5" aria-live="polite">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
          <div className="min-w-0">
            <h2 className="text-[16px] font-semibold text-[#142B49]">
              {result.reconciled ? "Attendance already submitted" : "Attendance submitted"}
            </h2>
            <p className="mt-1 text-[13px] text-[#64748B]">
              {batch ? String(batch.name) : "Batch"} · {formatDateOnly(effectiveDate)} · {startTime} – {endTime}
            </p>
            <p className="mt-2 text-[13px] tabular-nums text-[#142B49]">
              {result.marked} marked · {result.summary.present} present · {result.summary.absent} absent ·{" "}
              {result.summary.late} late · {result.summary.excused} excused
            </p>
            <p className="mt-1 text-[12px] text-[#64748B]">
              The session is closed. Changes from now on are made as corrections with a reason in Attendance history.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button size="sm" onClick={() => onViewHistory({ institutionId: effectiveInstitutionId, batchId: effectiveBatchId, date: effectiveDate })} className="h-9 px-3.5 text-[13px]">
                View in history
              </Button>
              <Button size="sm" variant="outline" onClick={startNew} className="h-9 px-3.5 text-[13px]">
                Take more attendance
              </Button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const rosterMissing = [
    !effectiveInstitutionId ? "an institution" : "",
    !effectiveBatchId ? "a batch" : "",
    effectiveBatchId && notStarted ? "" : !effectiveDate ? "a date" : "",
  ]
    .filter(Boolean)
    .join(" and ");
  const rosterMissingText = notStarted ? "This batch has not started yet" : rosterMissing ? `Select ${rosterMissing}` : "";

  const disabledReason = !effectiveInstitutionId
    ? "Select an institution"
    : !effectiveBatchId
    ? "Select a batch"
    : notStarted
    ? "This batch has not started yet"
    : !effectiveDate
    ? "Select the attendance date"
    : !timesFilled
    ? "Enter the start and end time"
    : !timesValid
    ? "End time must be later than start time"
    : "";

  return (
    <div className="space-y-3.5">
      {/* 1. Selection */}
      <section aria-label="Attendance details" className="rounded-[8px] border border-[#E5E7EB] bg-white p-4 sm:p-5">
        <h2 className="text-[16px] font-semibold leading-[22px] text-[#142B49]">Attendance details</h2>
        <div className="mt-3 grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1.6fr)_minmax(150px,0.8fr)_minmax(150px,0.8fr)_minmax(150px,0.8fr)]">
          <div>
            <label htmlFor="att-institution" className={labelClass}>
              Institution
            </label>
            <DropdownSelect
              id="att-institution"
              className="h-9 text-[13px]"
              value={effectiveInstitutionId}
              onValueChange={(v) => {
                setInstitutionId(v);
                setBatchId("");
              }}
              placeholder="Select institution"
              options={institutions.map((i) => ({ value: i.id, label: i.name }))}
            />
          </div>
          <div>
            <label htmlFor="att-batch" className={labelClass}>
              Batch
            </label>
            <DropdownSelect
              id="att-batch"
              className="h-9 text-[13px]"
              disabled={!effectiveInstitutionId}
              value={effectiveBatchId}
              onValueChange={setBatchId}
              placeholder="Select batch"
              options={institutionBatches.map((b) => ({
                value: String(b.id),
                label: String(b.name),
                description: String(b.courseName ?? "") || undefined,
              }))}
            />
          </div>
          <div>
            <label htmlFor="att-date" className={labelClass}>
              Attendance date
            </label>
            <DatePicker
              id="att-date"
              value={effectiveDate}
              onChange={setSessionDate}
              min={minDate || undefined}
              max={maxDate}
              disabled={!effectiveBatchId || notStarted}
              placeholder="Select date"
            />
          </div>
          <div>
            <label htmlFor="att-start" className={labelClass}>
              Start time
            </label>
            <TimeInput id="att-start" label="Start time" value={startTime} onChange={setStartTime} invalid={Boolean(startShown)} />
            {startShown && (
              <p id="att-start-error" role="alert" className="mt-1 text-[12px] text-destructive">
                {startShown}
              </p>
            )}
          </div>
          <div>
            <label htmlFor="att-end" className={labelClass}>
              End time
            </label>
            <TimeInput
              id="att-end"
              label="End time"
              value={endTime}
              onChange={setEndTime}
              invalid={Boolean(endError) || Boolean(timeConflict)}
            />
            {endError && (
              <p id="att-end-error" role="alert" className="mt-1 text-[12px] text-destructive">
                {endError}
              </p>
            )}
          </div>
        </div>

        {notStarted && (
          <p role="status" className="mt-3 text-[12.5px] text-amber-700">
            This batch has not started yet (starts {formatDateOnly(batchStart)}). Attendance can be taken from that date.
          </p>
        )}
        {batch && !notStarted && (
          <p className="mt-3 text-[12px] text-[#64748B]">
            Selectable dates: {formatDateOnly(minDate)} – {formatDateOnly(maxDate)}
            {minDate > batchStart
              ? ` (from the first enrollment, ${formatDateOnly(firstEnrolledOn)}; no future days).`
              : " (batch dates, no future days)."}
          </p>
        )}
      </section>

      {takenState === "error" && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700">
          <p className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>We could not check whether attendance was already taken for this date. Try again before continuing.</span>
          </p>
          <Button type="button" size="sm" variant="outline" onClick={() => setTakenTick((n) => n + 1)} className="h-8 bg-white px-3 text-[12.5px]">
            Try again
          </Button>
        </div>
      )}
      {holidayForDay && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-900">
          <p className="flex items-start gap-2">
            <CalendarOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            <span>
              <span className="font-semibold">
                {formatDateOnly(effectiveDate)} is marked as a holiday ({holidayForDay.title}).
              </span>{" "}
              This day is a scheduled leave for this batch, so attendance cannot be taken. Choose another date, or remove the holiday on Calendar first.
            </span>
          </p>
        </div>
      )}

      {!holidayForDay && takenSlots.length > 0 && (!timesFilled || Boolean(timeConflict)) && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-sky-200 bg-sky-50 px-4 py-3 text-[13px] text-sky-900">
          <p className="flex items-start gap-2">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              <span className="font-semibold">
                Attendance already taken for {formatDateOnly(effectiveDate)}: {takenSlots.map(slotLabel).join(", ")}.
              </span>{" "}
              You can take another session at a different time, or review and correct these in Attendance history.
            </span>
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => onViewHistory({ institutionId: effectiveInstitutionId, batchId: effectiveBatchId, date: effectiveDate })}
            className="h-8 bg-white px-3 text-[12.5px]"
          >
            View in history
          </Button>
        </div>
      )}

      {!holidayForDay && (
      <>
      {/* 2. How to record it */}
      <div role="radiogroup" aria-label="How to take attendance" className="inline-flex overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white">
        {(
          [
            { value: "app", label: "Mark in app" },
            { value: "excel", label: "Excel register" },
          ] as const
        ).map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={mode === o.value}
            onClick={() => setMode(o.value)}
            className={cn(
              "h-9 border-r border-[#E5E7EB] px-4 text-[13px] font-medium last:border-r-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#DE896A]",
              mode === o.value ? "bg-[#FDF3F0] font-semibold text-[#8C4438]" : "text-[#64748B] hover:bg-[#F8FAFC]"
            )}
          >
            {o.label}
          </button>
        ))}
      </div>

      {mode === "app" && (
        <InAppRegister
          batchId={effectiveBatchId}
          sessionDate={effectiveDate}
          missing={rosterMissingText}
          blockedReason={holidayConflict || timeConflict}
          onValidate={requireTimes}
          submitting={submitting}
          submitError={submitError}
          errorMessage={attendanceErrorMessage}
          onSubmit={(entries) => void submitInApp(entries)}
        />
      )}

      {/* 2b. Template and upload */}
      {mode === "excel" && (
      <section aria-label="Excel register" className="rounded-[8px] border border-[#E5E7EB] bg-white p-4 sm:p-5">
        <h2 className="text-[16px] font-semibold leading-[22px] text-[#142B49]">Excel register</h2>
        <p className="mt-0.5 text-[12.5px] text-[#64748B]">
          Download the pre-filled template for this batch and date (everyone is marked Present), change the status of
          anyone who was not present, then upload it to preview before submitting.
        </p>

        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="rounded-[8px] border border-[#E5E7EB] bg-[#FDF3F0]/40 p-3.5">
            <p className="text-[13px] font-semibold text-[#142B49]">1. Download template</p>
            <p className="mt-0.5 text-[12px] text-[#64748B]">
              Lists the trainees eligible on the selected date. Every status is prefilled with Present; change it for anyone who was not present.
            </p>
            <Button
              type="button"
              variant="outline"
              onClick={download}
              disabled={!scopeValid || downloading || takenBlocked}
              isLoading={downloading}
              className="mt-3 h-9 px-3.5 text-[13px] font-medium"
            >
              <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Download template
            </Button>
          </div>

          <div className="rounded-[8px] border border-dashed border-[#CBD5E1] bg-white p-3.5">
            <p className="text-[13px] font-semibold text-[#142B49]">2. Upload completed file</p>
            <p className="mt-0.5 text-[12px] text-[#64748B]">.xlsx only, up to 2 MB. Nothing is saved until you submit.</p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="sr-only"
              aria-label="Upload completed attendance file"
              onChange={(e) => onFileChosen(e.target.files?.[0])}
              disabled={!formValid || previewing || submitting}
            />
            {file ? (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-[6px] bg-[#F8FAFC] px-2.5 py-1.5 text-[12.5px] text-[#142B49]">
                  <FileSpreadsheet className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                  <span className="truncate">{file.name}</span>
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={previewing || submitting}
                  className="h-8 px-2.5 text-[12.5px]"
                >
                  <Replace className="mr-1 h-3.5 w-3.5" aria-hidden="true" /> Replace
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={resetUpload}
                  disabled={previewing || submitting}
                  className="h-8 px-2.5 text-[12.5px] text-red-700 hover:text-red-800"
                >
                  <Trash2 className="mr-1 h-3.5 w-3.5" aria-hidden="true" /> Remove
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  if (requireTimes()) fileInputRef.current?.click();
                }}
                disabled={!scopeValid || previewing || takenBlocked || Boolean(timeConflict)}
                className="mt-3 h-9 px-3.5 text-[13px] font-medium"
              >
                <UploadCloud className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Choose file
              </Button>
            )}
            {!scopeValid && disabledReason && <p className="mt-2 text-[12px] text-[#64748B]">{disabledReason} to enable upload.</p>}
          </div>
        </div>

        {previewError && (
          <p role="alert" className="mt-3 flex items-start gap-2 rounded-[6px] border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{previewError}</span>
          </p>
        )}
      </section>
      )}
      </>
      )}

      {/* 3. Preview */}
      {mode === "excel" && previewing && (
        <div className="space-y-2" role="status" aria-label="Validating file">
          <Skeleton className="h-16 w-full rounded-[8px]" />
          <Skeleton className="h-48 w-full rounded-[8px]" />
        </div>
      )}

      {mode === "excel" && preview && !previewing && (
        <section aria-label="Attendance preview" className="rounded-[8px] border border-[#E5E7EB] bg-white">
          <div className="border-b border-[#E5E7EB] p-4 sm:px-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-[16px] font-semibold leading-[22px] text-[#142B49]">Preview</h2>
                <p className="mt-0.5 truncate text-[12.5px] text-[#64748B]">{preview.fileName}</p>
              </div>
              {canSubmit ? (
                <Badge tone="green" className="h-6 rounded-[6px] px-2 text-[12px] font-medium">
                  <CheckCircle2 className="mr-1 h-3.5 w-3.5" aria-hidden="true" /> Ready to submit
                </Badge>
              ) : errorCount > 0 ? (
                <Badge tone="red" className="h-6 rounded-[6px] px-2 text-[12px] font-medium">
                  <AlertCircle className="mr-1 h-3.5 w-3.5" aria-hidden="true" /> Fix {errorCount} {errorCount === 1 ? "error" : "errors"}
                </Badge>
              ) : (
                <Badge tone="amber" className="h-6 rounded-[6px] px-2 text-[12px] font-medium">
                  Needs attention
                </Badge>
              )}
            </div>

            <AttendanceTiles
              className="mt-3"
              counts={{ total: rows.length, present: counts.present, absent: counts.absent, late: counts.late, excused: counts.excused }}
              extra={{
                label: preview.missingTrainees.length > 0 ? "Missing" : "Invalid / blank",
                value: preview.missingTrainees.length > 0 ? preview.missingTrainees.length : rowsWithErrors,
              }}
            />

            {(preview.fileErrors.length > 0 ||
              preview.missingTrainees.length > 0 ||
              preview.unresolvedTrainees.length > 0) && (
              <div role="alert" className="mt-3 space-y-1 rounded-[6px] border border-red-200 bg-red-50 px-3 py-2 text-[12.5px] text-red-700">
                {preview.fileErrors.map((m) => (
                  <p key={m}>{m}</p>
                ))}
                {preview.unresolvedTrainees.map((u) => (
                  <p key={u.enrollmentId}>
                    {u.registrationNumber}: {u.reason}
                  </p>
                ))}
                {preview.missingTrainees.length > 0 && (
                  <p>
                    Missing from the file ({preview.missingTrainees.length}):{" "}
                    {preview.missingTrainees
                      .slice(0, 8)
                      .map((m) => `${m.traineeName} (${m.registrationNumber})`)
                      .join(", ")}
                    {preview.missingTrainees.length > 8 ? "…" : ""}. Replace the file with a complete one.
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="max-h-[440px] overflow-auto [scrollbar-width:thin]">
            <table className="w-full min-w-[780px] table-fixed text-left text-[13px]">
              <colgroup>
                <col className="w-[52px]" />
                <col className="w-[24%]" />
                <col className="w-[18%]" />
                <col className="w-[150px]" />
                <col />
                <col className="w-[26%]" />
              </colgroup>
              <thead className="sticky top-0 z-10 border-b border-[#E5E7EB] bg-[#F6F7F9] text-[12px] font-medium text-[#475569]">
                <tr className="h-10">
                  <th className="px-3 font-medium">#</th>
                  <th className="px-3 font-medium">Trainee</th>
                  <th className="px-3 font-medium">Registration no.</th>
                  <th className="px-3 font-medium">Status</th>
                  <th className="px-3 font-medium">Remarks</th>
                  <th className="px-3 font-medium">Validation</th>
                </tr>
              </thead>
              <tbody>
                {evaluated.map(({ row, errors, editable }, index) => (
                  <tr
                    key={row.key}
                    className={cn(
                      "border-t border-[#F1F5F9] align-middle",
                      errors.length > 0 ? "bg-rose-50" : attendanceStatusStyle(row.status)?.row
                    )}
                  >
                    <td
                      className={cn(
                        "px-3 py-2 tabular-nums text-[#64748B]",
                        errors.length > 0 && "shadow-[inset_3px_0_0_#e11d48]"
                      )}
                    >
                      {index + 1}
                    </td>
                    <td className="px-3 py-2">
                      <p className="line-clamp-2 break-words font-medium text-[#142B49]">{row.traineeName || "—"}</p>
                    </td>
                    <td className="px-3 py-2 tabular-nums text-[#334155]">
                      <span className="block truncate">{row.registrationNumber || "—"}</span>
                    </td>
                    <td className="px-3 py-2">
                      <DropdownSelect
                        className={cn("h-8 text-[12.5px]", attendanceStatusStyle(row.status)?.trigger)}
                        invalid={errors.length > 0}
                        aria-label={`Status for ${row.traineeName}`}
                        disabled={!editable || submitting}
                        value={row.status}
                        onValueChange={(v) => updateRow(row.key, { status: v as RegisterStatus | "" })}
                        placeholder="Select status"
                        options={STATUS_OPTIONS}
                      />
                    </td>
                    <td className="px-3 py-2">
                      <Input
                        aria-label={`Remarks for ${row.traineeName}`}
                        value={row.remarks}
                        disabled={!editable || submitting}
                        onChange={(e) => updateRow(row.key, { remarks: e.target.value })}
                        className="h-8 text-[12.5px]"
                      />
                    </td>
                    <td className="px-3 py-2 text-[12px]">
                      {errors.length === 0 ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Valid
                        </span>
                      ) : (
                        <ul className="space-y-0.5 font-medium text-rose-800">
                          {errors.map((e) => (
                            <li key={e.code + e.message} className="flex items-start gap-1">
                              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>{e.message}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col gap-2 border-t border-[#E5E7EB] p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div className="min-w-0 text-[12px] text-[#64748B]">
              {submitError ? (
                <p role="alert" className="text-[13px] text-red-700">
                  {submitError}
                </p>
              ) : !canSubmit ? (
                <p>Every trainee needs exactly one valid status, and all errors must be resolved, before you can submit.</p>
              ) : (
                <p>Remarks may be visible to trainees. The session is closed after submission.</p>
              )}
            </div>
            <div className="flex shrink-0 gap-2">
              <Button type="button" variant="outline" onClick={resetUpload} disabled={submitting} className="h-9 px-3.5 text-[13px]">
                Cancel
              </Button>
              <Button
                type="button"
                onClick={submit}
                disabled={!canSubmit}
                isLoading={submitting}
                className="h-9 px-4 text-[13px] font-medium"
              >
                {submitting ? "Submitting…" : "Submit attendance"}
              </Button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
