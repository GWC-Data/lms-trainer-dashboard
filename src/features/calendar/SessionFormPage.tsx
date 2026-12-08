"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { AlertCircle, AlertTriangle, ArrowLeft, Clock3, Info, Lock } from "lucide-react";
import { toast } from "sonner";
import { FormField } from "@/components/forms/FormField";
import { Button } from "@/components/ui/Button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/Input";
import { Skeleton } from "@/components/ui/Skeleton";
import { Textarea } from "@/components/ui/textarea";
import { TimeInput } from "@/components/ui/time-input";
import { apiErrorMessage, parseApiError } from "@/lib/apiErrors";
import { useLeaveGuard } from "@/lib/confirmDiscard";
import { emitDataChanged } from "@/lib/dataEvents";
import { cleanDisplayString, cn } from "@/lib/utils";
import { dateOnly } from "@/lib/dateOnly";
import { intersectBatchWindows, latestDate } from "@/lib/batchWindow";
import {
  createCalendarSessionsApi,
  errorDetails,
  getCalendarSessionApi,
  updateCalendarSessionApi,
} from "@/services/api/trainerCalendarApi";
import { getTrainerFiltersApi } from "@/services/api/trainerCoursesApi";
import type {
  CalendarSessionDetail,
  EditScope,
  SessionFormPayload,
  SessionType,
} from "@/services/types/trainerCalendar.types";
import type { BatchFilterItem, CourseFilterItem } from "@/services/types/trainerCourses.types";
import { useSessionConflict } from "./useSessionConflict";
import { CALENDAR_PATH, batchEligibility, isPastSession, nowMinutes, sourceLabel, timeRange, todayYmd, toMinutes } from "./calendarUi";
import { SessionScopePicker, defaultScope, institutionKey, type ScopeValue } from "./SessionScopePicker";

const FORM_ID = "calendar-session-form";
const YMD = /^\d{4}-\d{2}-\d{2}$/;

interface Values {
  title: string;
  sessionType: SessionType;
  description: string;
  sessionDate: string;
  startTime: string;
  endTime: string;
  venue: string;
  meetingLink: string;
}
type Errors = Partial<Record<keyof Values | "courseId" | "batchIds" | "form", string>>;

const EMPTY: Values = {
  title: "",
  sessionType: "CLASS",
  description: "",
  sessionDate: "",
  startTime: "",
  endTime: "",
  venue: "",
  meetingLink: "",
};

const isHttpUrl = (value: string) => {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
};

/** Shared SweetAlert2 leave guard (links, browser back, refresh); a saved form leaves without asking. */
function useFormNavigation(backPath: string) {
  const { dirtyRef, setDirty, leave: guardedLeave, leaveClean } = useLeaveGuard();
  const leave = useCallback(() => guardedLeave(backPath), [guardedLeave, backPath]);
  const finish = useCallback(
    (date?: string) => leaveClean(date ? `${CALENDAR_PATH}?date=${encodeURIComponent(date)}` : CALENDAR_PATH),
    [leaveClean]
  );
  return { dirtyRef, setDirty, leave, finish };
}

function Shell({
  title,
  subtitle = "Schedule a teaching session for your assigned batches.",
  backHref = CALENDAR_PATH,
  backLabel = "Back to calendar",
  onBack,
  children,
}: {
  title: string;
  subtitle?: string;
  backHref?: string;
  backLabel?: string;
  onBack: () => void;
  children: ReactNode;
}) {
  return (
    <div className="flex w-full min-w-0 flex-col gap-5">
      <header className="flex items-start gap-2.5">
        <Link
          href={backHref}
          aria-label={backLabel}
          title={backLabel}
          onClick={(event) => {
            event.preventDefault();
            onBack();
          }}
          className="-ml-1.5 mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] text-[#64748B] transition-[color,background-color,transform] duration-150 hover:bg-black/[0.04] hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] active:scale-[0.96] motion-reduce:transition-none"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        </Link>
        <div className="min-w-0">
          <h1 className="min-w-0 break-words text-[24px] font-semibold leading-8 tracking-[-0.015em] text-[#0F172A]">
            {title}
          </h1>
          {subtitle && <p className="mt-0.5 text-[13px] leading-5 text-[#64748B]">{subtitle}</p>}
        </div>
      </header>
      {children}
    </div>
  );
}

const primaryDisabled =
  "disabled:border disabled:border-[#CBD5E1] disabled:bg-[#E2E8F0] disabled:text-[#475569] disabled:opacity-100";
const controlCls = "h-10 rounded-[6px] text-[14px] max-sm:min-h-11 max-sm:text-base";
const pickerCls = "h-10";

function ErrorBanner({ message, details }: { message: string; details: string[] }) {
  return (
    <div role="alert" className="form-reveal flex gap-2.5 rounded-[6px] border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-[13px] text-destructive">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0">
        <p className="font-medium">{message}</p>
        {details.length > 0 && (
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {details.map((d, i) => (
              <li key={`${i}-${d}`} className="break-words">
                {d}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/** True when both times are set and the end is not after the start. */
const endBeforeStart = (start: string, end: string): boolean => {
  const s = toMinutes(start);
  const e = toMinutes(end);
  return s !== null && e !== null && e <= s;
};

/**
 * A session scheduled for today cannot be placed in the past: a start time that has already passed is refused (unless
 * it is the session's own unchanged start, so an in-progress session can still be edited) and so is an end time that has
 * already passed. Other dates are checked by the date rules.
 */
const pastTimeErrors = (
  date: string,
  start: string,
  end: string,
  today: string,
  original?: { date: string; start: string }
): { startTime?: string; endTime?: string } => {
  if (!date || date !== today) return {};
  const now = nowMinutes();
  const s = toMinutes(start);
  const e = toMinutes(end);
  const startChanged = !original || original.date !== date || original.start !== start;
  const errors: { startTime?: string; endTime?: string } = {};
  if (startChanged && s !== null && s < now) errors.startTime = "This time has already passed. Choose a later time.";
  if (e !== null && e <= now) errors.endTime = "This time has already ended. Choose a later time.";
  return errors;
};

/** Whole minutes between two HH:MM values, or null when either is missing or the range is not forward. */
const durationMinutes = (start: string, end: string): number | null => {
  const s = toMinutes(start);
  const e = toMinutes(end);
  return s !== null && e !== null && e > s ? e - s : null;
};

/** "1 hour 30 minutes", "1 hour", "45 minutes". */
const formatDurationLong = (minutes: number): string => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const hours = h ? `${h} ${h === 1 ? "hour" : "hours"}` : "";
  const mins = m ? `${m} ${m === 1 ? "minute" : "minutes"}` : "";
  return [hours, mins].filter(Boolean).join(" ");
};

/** "1h 30m", "2h", "45m". */
const formatDurationCompact = (minutes: number): string => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h ? `${h}h` : "", m ? `${m}m` : ""].filter(Boolean).join(" ");
};

/** Left main card: 3 divided sections — Academic scope, Session information, Date & time. */
function MainSessionCard({
  scopeContent,
  values,
  errors,
  set,
  scheduleLocked,
  minDate,
  maxDate,
}: {
  scopeContent: ReactNode;
  values: Values;
  errors: Errors;
  set: <K extends keyof Values>(key: K) => (value: Values[K]) => void;
  scheduleLocked: boolean;
  minDate?: string;
  /** Last selectable day: the earliest end of the chosen batches. */
  maxDate?: string;
}) {
  const minutes = durationMinutes(values.startTime, values.endTime);
  return (
    <div className="form-enter min-w-0 rounded-[8px] border border-[#E5E7EB] bg-white p-5 max-sm:p-4">
      {/* 1. Academic scope */}
      <section aria-labelledby="s-sec-scope">
        <div className="mb-3.5">
          <h2 id="s-sec-scope" className="text-[16px] font-semibold leading-6 text-[#0F172A]">
            Academic scope
          </h2>
          <p className="mt-0.5 text-[13px] leading-5 text-[#64748B]">
            Choose who will attend this session.
          </p>
        </div>
        {scopeContent}
      </section>

      {/* 2. Session information */}
      <section aria-labelledby="s-sec-details" className="mt-5 space-y-3.5 border-t border-[#E5E7EB] pt-5">
        <h2 id="s-sec-details" className="text-[16px] font-semibold leading-6 text-[#0F172A]">
          Session information
        </h2>
        <FormField id="s-title" label="Session title" required error={errors.title}>
          {(p) => (
            <Input
              id={p.id}
              aria-describedby={p.describedBy}
              aria-invalid={p.invalid}
              error={p.invalid}
              maxLength={200}
              placeholder="e.g. Introduction to neural networks"
              value={values.title}
              onChange={(e) => set("title")(e.target.value)}
              className={controlCls}
            />
          )}
        </FormField>
        <FormField id="s-desc" label="Description" optional error={errors.description}>
          {(p) => (
            <Textarea
              id={p.id}
              aria-describedby={p.describedBy}
              aria-invalid={p.invalid}
              error={p.invalid}
              rows={2}
              maxLength={2000}
              placeholder="What will this session cover?"
              value={values.description}
              onChange={(e) => set("description")(e.target.value)}
              className="min-h-[68px] resize-y rounded-[6px] text-[14px] leading-5 max-sm:text-base"
            />
          )}
        </FormField>
      </section>

      {/* 3. Date & time */}
      <section aria-labelledby="s-sec-when" className="mt-5 space-y-3.5 border-t border-[#E5E7EB] pt-5">
        <h2 id="s-sec-when" className="text-[16px] font-semibold leading-6 text-[#0F172A]">
          Date &amp; time
        </h2>
        {scheduleLocked && (
          <p className="flex items-start gap-2 rounded-[6px] bg-[#F1F5F9] px-2.5 py-2 text-[12px] leading-5 text-[#475569]">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Attendance has been finalised, so the date and time are locked. You can still update the other details.
          </p>
        )}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <FormField id="s-date" label="Session date" required error={errors.sessionDate}>
            {(p) => (
              <DatePicker
                id={p.id}
                describedBy={p.describedBy}
                invalid={p.invalid}
                disabled={scheduleLocked}
                value={values.sessionDate}
                min={minDate}
                max={maxDate}
                placeholder="Select a date"
                onChange={set("sessionDate")}
                className={pickerCls}
              />
            )}
          </FormField>
          <FormField id="s-start" label="Start time" required error={errors.startTime}>
            {(p) => (
              <TimeInput
                id={p.id}
                label="Start time"
                describedBy={p.describedBy}
                invalid={p.invalid}
                disabled={scheduleLocked}
                value={values.startTime}
                onChange={set("startTime")}
                className={pickerCls}
              />
            )}
          </FormField>
          <FormField id="s-end" label="End time" required error={errors.endTime}>
            {(p) => (
              <TimeInput
                id={p.id}
                label="End time"
                describedBy={p.describedBy}
                invalid={p.invalid}
                disabled={scheduleLocked}
                value={values.endTime}
                onChange={set("endTime")}
                className={pickerCls}
              />
            )}
          </FormField>
        </div>
        {minutes !== null && (
          <p
            className="flex items-center gap-2 rounded-[6px] bg-[#F8FAFC] px-3 py-2 text-[13px] text-[#475569]"
            aria-live="polite"
          >
            <Clock3 className="h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
            <span>Session duration: {formatDurationLong(minutes)}</span>
          </p>
        )}
      </section>
    </div>
  );
}

/** Right column card 2: Venue & Meeting link. */
function LocationCard({
  values,
  errors,
  set,
}: {
  values: Values;
  errors: Errors;
  set: <K extends keyof Values>(key: K) => (value: Values[K]) => void;
}) {
  return (
    <section
      aria-labelledby="s-sec-where"
      className="form-enter min-w-0 rounded-[8px] border border-[#E5E7EB] bg-white p-5 [animation-delay:60ms] max-sm:p-4"
    >
      <h2 id="s-sec-where" className="text-[16px] font-semibold leading-6 text-[#0F172A]">
        Location &amp; meeting
      </h2>
      <p className="mt-0.5 text-[13px] leading-5 text-[#64748B]">
        Optional session access details
      </p>
      <div className="mt-3.5 space-y-3">
        <div>
          <Input
            id="s-venue"
            aria-label="Venue"
            aria-invalid={Boolean(errors.venue)}
            error={Boolean(errors.venue)}
            maxLength={300}
            placeholder="Room, lab or location"
            value={values.venue}
            onChange={(e) => set("venue")(e.target.value)}
            className={`${controlCls} min-w-0`}
          />
          {errors.venue && (
            <p role="alert" className="mt-1 text-[12px] text-destructive">
              {errors.venue}
            </p>
          )}
        </div>
        <div>
          <Input
            id="s-link"
            aria-label="Meeting link"
            aria-invalid={Boolean(errors.meetingLink)}
            error={Boolean(errors.meetingLink)}
            type="url"
            inputMode="url"
            maxLength={500}
            placeholder="Meeting link"
            value={values.meetingLink}
            onChange={(e) => set("meetingLink")(e.target.value)}
            className={`${controlCls} min-w-0`}
          />
          {errors.meetingLink && (
            <p role="alert" className="mt-1 text-[12px] text-destructive">
              {errors.meetingLink}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const WEEKDAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];

/** Right column card 1: Session summary + primary submit & Cancel link. */
function SessionSummaryCard({
  subtitle = "Review your session before creating.",
  values,
  courseName,
  batchNames,
  institutionName,
  submitLabel,
  savingLabel,
  saving,
  submitDisabled,
  onCancel,
}: {
  subtitle?: string;
  values: Values;
  courseName: string;
  batchNames: string[];
  institutionName: string;
  submitLabel: string;
  savingLabel: string;
  saving: boolean;
  submitDisabled?: boolean;
  onCancel: () => void;
}) {
  const dateOk = YMD.test(values.sessionDate);
  const day = dateOk ? new Date(`${values.sessionDate}T00:00:00Z`) : null;
  const minutes = durationMinutes(values.startTime, values.endTime);
  const time = values.startTime
    ? timeRange({ startTime: values.startTime, endTime: values.endTime || null })
    : dateOk
      ? "No time set"
      : "";
  const muted = "text-[#94A3B8]";

  return (
    <section
      aria-labelledby="s-sec-preview"
      className="form-enter min-w-0 rounded-[8px] border border-[#E5E7EB] bg-white p-5 [animation-delay:30ms] max-sm:p-4"
    >
      <h2 id="s-sec-preview" className="text-[16px] font-semibold leading-6 text-[#0F172A]">
        Session summary
      </h2>
      <p className="mt-0.5 text-[13px] leading-5 text-[#64748B]">{subtitle}</p>

      <div className="mt-4 flex min-w-0 items-start gap-3">
        <div
          aria-hidden="true"
          className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-[8px] bg-[#FDF3F0] leading-none"
        >
          <span className="text-[10px] font-semibold uppercase tracking-wide text-[#DE896A]">
            {day ? MONTHS[day.getUTCMonth()] : "—"}
          </span>
          <span className="my-0.5 text-[20px] font-bold tabular-nums text-[#B45339]">
            {day ? String(day.getUTCDate()).padStart(2, "0") : "--"}
          </span>
          <span className="text-[10px] font-medium uppercase text-[#64748B]">
            {day ? WEEKDAYS[day.getUTCDay()] : ""}
          </span>
        </div>
        <div className="min-w-0">
          <p
            className={cn(
              "break-words text-[14px] font-semibold leading-5 [overflow-wrap:anywhere]",
              values.title.trim() ? "text-[#142B49]" : cn("font-medium", muted)
            )}
          >
            {values.title.trim() || "Session title"}
          </p>
          <p className={cn("mt-0.5 text-[12.5px] leading-4", time ? "text-[#64748B]" : muted)}>
            {time || "Choose a date"}
          </p>
        </div>
      </div>

      <dl className="mt-4 space-y-2.5 border-t border-[#F1F5F9] pt-4 text-[13px] leading-4 [&_dd]:min-w-0 [&_dd]:break-words [&_dd]:text-right [&_dd]:font-semibold [&_dd]:text-[#142B49] [&_dt]:shrink-0 [&_dt]:text-[#64748B] [&>div]:flex [&>div]:justify-between [&>div]:gap-3">
        <div>
          <dt>Course</dt>
          <dd className={cn(!courseName && cn("font-normal", muted))}>{courseName || "Not selected"}</dd>
        </div>
        <div>
          <dt>Batch</dt>
          <dd className={cn(batchNames.length === 0 && cn("font-normal", muted))}>
            {batchNames.length > 0 ? batchNames.join(", ") : "None selected"}
          </dd>
        </div>
        <div>
          <dt>Duration</dt>
          <dd className={cn(minutes === null && cn("font-normal", muted))}>
            {minutes !== null ? formatDurationCompact(minutes) : "—"}
          </dd>
        </div>
      </dl>

      <div className="mt-4 border-t border-[#F1F5F9] pt-4 text-[13px]">
        <p className="text-[#64748B]">Institution</p>
        <p className={cn("mt-1 break-words font-semibold leading-5", institutionName ? "text-[#142B49]" : cn("font-normal", muted))}>
          {institutionName || "Not selected"}
        </p>
      </div>

      <div className="mt-5 max-sm:sticky max-sm:bottom-0 max-sm:z-20 max-sm:-mx-4 max-sm:-mb-4 max-sm:border-t max-sm:border-[#E5E7EB] max-sm:bg-white max-sm:px-4 max-sm:py-3">
        <Button
          type="submit"
          form={FORM_ID}
          isLoading={saving}
          disabled={submitDisabled}
          className={cn("h-10 w-full", primaryDisabled)}
        >
          {saving ? savingLabel : submitLabel}
        </Button>
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="mt-2.5 block w-full text-center text-[13px] font-medium text-[#64748B] transition-colors hover:text-[#142B49] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] disabled:opacity-50"
        >
          Cancel
        </button>
      </div>
    </section>
  );
}

function validate(values: Values, checkSchedule: boolean, today: string, original?: { date: string; start: string }): Errors {
  const errors: Errors = {};
  if (values.title.trim().length < 2) errors.title = "Enter a session title (at least 2 characters).";
  if (checkSchedule) {
    if (!YMD.test(values.sessionDate)) errors.sessionDate = "Choose the session date.";
    else if (values.sessionDate < today) errors.sessionDate = "Sessions cannot be scheduled in the past.";
    // A session always has a start and an end time.
    if (!values.startTime) errors.startTime = "Select a start time.";
    if (!values.endTime) errors.endTime = "Select an end time.";
    const s = toMinutes(values.startTime);
    const e = toMinutes(values.endTime);
    if (s !== null && e !== null && e <= s) errors.endTime = "The end time must be after the start time.";
    const past = pastTimeErrors(values.sessionDate, values.startTime, values.endTime, today, original);
    if (!errors.startTime && past.startTime) errors.startTime = past.startTime;
    if (!errors.endTime && past.endTime) errors.endTime = past.endTime;
  }
  if (values.meetingLink.trim() && !isHttpUrl(values.meetingLink.trim())) {
    errors.meetingLink = "Enter a valid link starting with http:// or https://.";
  }
  return errors;
}

const toPayload = (v: Values): SessionFormPayload => ({
  title: v.title.trim(),
  sessionType: v.sessionType,
  description: v.description.trim() || undefined,
  venue: v.venue.trim() || undefined,
  meetingLink: v.meetingLink.trim() || undefined,
  sessionDate: v.sessionDate,
  startTime: v.startTime,
  endTime: v.endTime,
});

/** /trainer/calendar/create */
export function SessionCreatePage({ defaultDate, defaultTime }: { defaultDate?: string; defaultTime?: string }) {
  const { setDirty, leave, finish } = useFormNavigation(CALENDAR_PATH);
  const today = todayYmd();
  const initialDate = defaultDate && YMD.test(defaultDate) && defaultDate >= today ? defaultDate : "";
  const initialStart = initialDate && defaultTime && /^\d{2}:\d{2}$/.test(defaultTime) ? defaultTime : "";
  const initialEnd = initialStart && toMinutes(initialStart)! + 60 < 24 * 60 ? `${String(Math.floor((toMinutes(initialStart)! + 60) / 60)).padStart(2, "0")}:${initialStart.slice(3)}` : "";
  const seed: Values = { ...EMPTY, sessionDate: initialDate, startTime: initialStart, endTime: initialEnd };
  const seedRef = useRef(seed);
  const [values, setValues] = useState<Values>(seed);
  const [scope, setScope] = useState<ScopeValue>({ institutionIds: [], courseId: "", batchIds: [] });
  const [errors, setErrors] = useState<Errors>({});
  const [serverDetails, setServerDetails] = useState<string[]>([]);
  const [courses, setCourses] = useState<CourseFilterItem[]>([]);
  const [batches, setBatches] = useState<BatchFilterItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const submittingRef = useRef(false);
  const baseline = useRef(JSON.stringify({ values: seed, scope: { institutionIds: [], courseId: "", batchIds: [] } }));

  useEffect(() => {
    let alive = true;
    setLoading(true);
    getTrainerFiltersApi()
      .then((res) => {
        if (!alive) return;
        setCourses(res.courses);
        setBatches(res.batches);
        const initial = defaultScope(res.batches);
        setScope(initial);
        baseline.current = JSON.stringify({ values: seedRef.current, scope: { institutionIds: initial.institutionIds, courseId: initial.courseId, batchIds: [] } });
        setLoadError(null);
      })
      .catch((cause) => alive && setLoadError(apiErrorMessage(cause, "Unable to load your courses and batches.")))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    setDirty(
      JSON.stringify({ values, scope: { institutionIds: scope.institutionIds, courseId: scope.courseId, batchIds: scope.batchIds } }) !==
        baseline.current
    );
  }, [values, scope, setDirty]);

  const set =
    <K extends keyof Values>(key: K) =>
    (value: Values[K]) => {
      setValues((prev) => ({ ...prev, [key]: value }));
      setErrors((prev) => {
        if (Object.keys(prev).length === 0) return prev;
        const next = { ...prev };
        delete next[key];
        if (key === "sessionDate" || key === "startTime" || key === "endTime") {
          // A server-side clash is about the whole date + time slot, whichever field it was reported on.
          delete next.sessionDate;
          delete next.startTime;
          delete next.endTime;
        }
        if (key === "sessionDate") delete next.batchIds;
        delete next.form;
        return next;
      });
      setServerDetails([]);
    };

  const conflict = useSessionConflict({
    date: values.sessionDate,
    start: values.startTime,
    end: values.endTime,
    batchIds: scope.batchIds,
  });
  // Shown as soon as both times are set, not only on save: an end time must come after the start time.
  const liveEnd = endBeforeStart(values.startTime, values.endTime) ? "The end time must be after the start time." : undefined;
  const past = pastTimeErrors(values.sessionDate, values.startTime, values.endTime, today);
  const scheduleErrors: Errors = {
    ...errors,
    startTime: errors.startTime ?? past.startTime ?? conflict ?? undefined,
    endTime: errors.endTime ?? liveEnd ?? past.endTime,
  };

  // Submission needs at least one batch that can take a session on the chosen date.
  const hasEligible = useMemo(
    () => loading || batches.some((b) => batchEligibility(b, values.sessionDate || undefined, today).ok),
    [loading, batches, values.sessionDate, today]
  );

  const onScope = (next: ScopeValue) => {
    setScope(next);
    setErrors((prev) => ({ ...prev, courseId: undefined, batchIds: undefined, startTime: undefined, form: undefined }));
    setServerDetails([]);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (submittingRef.current) return;
    const found = validate(values, true, today);
    if (!scope.courseId) found.courseId = "Choose a course.";
    if (scope.batchIds.length === 0) found.batchIds = "Select at least one batch.";
    else {
      const blocked = batches
        .filter((b) => scope.batchIds.includes(b.id))
        .map((b) => ({ b, e: batchEligibility(b, values.sessionDate, today) }))
        .filter((x) => !x.e.ok);
      if (blocked.length) {
        found.batchIds = `${blocked.map((x) => x.b.batchName || x.b.name).join(", ")}: ${blocked[0].e.reason}`;
      }
    }
    setErrors(found);
    if (Object.keys(found).length) return;

    submittingRef.current = true;
    setSaving(true);
    setServerDetails([]);
    try {
      const institutionIds = [
        ...new Set(batches.filter((b) => scope.batchIds.includes(b.id)).map((b) => b.institutionId).filter(Boolean) as string[]),
      ];
      const result = await createCalendarSessionsApi({
        ...toPayload(values),
        batchIds: scope.batchIds,
        courseId: scope.courseId,
        institutionIds,
      });
      emitDataChanged("/attendance/calendar");
      const n = result.sessions.length;
      if (result.replayed) toast.info("These sessions were already scheduled.");
      else toast.success(n === 1 ? "Session scheduled." : `Session scheduled for ${n} batches.`);
      finish(values.sessionDate);
    } catch (cause) {
      const parsed = parseApiError(cause, "Unable to schedule this session.");
      const mapped: Errors = {};
      for (const key of ["title", "sessionDate", "startTime", "endTime", "description", "venue", "meetingLink"] as const) {
        if (parsed.fieldErrors[key]) mapped[key] = parsed.fieldErrors[key];
      }
      setErrors({ ...mapped, form: parsed.message });
      setServerDetails(errorDetails(cause));
    } finally {
      submittingRef.current = false;
      setSaving(false);
    }
  };

  const previewCourse = (() => {
    const c = courses.find((item) => item.id === scope.courseId);
    return c ? cleanDisplayString(String(c.courseName || c.name || "")) : "";
  })();
  const selectedBatches = batches.filter((b) => scope.batchIds.includes(b.id));
  // The session can only fall inside the chosen batches' dates.
  const createWindow = intersectBatchWindows(selectedBatches.map((b) => ({ start: dateOnly(b.startDate), end: dateOnly(b.endDate) })));
  const previewBatches = selectedBatches.map((b) => cleanDisplayString(String(b.batchName || b.name || "Batch")));
  const previewInstitutions = (() => {
    const fromBatches = [
      ...new Set(selectedBatches.map((b) => cleanDisplayString(String(b.institutionName || ""))).filter(Boolean)),
    ];
    if (fromBatches.length > 0) return fromBatches.join(", ");
    if (scope.institutionIds.length > 0) {
      const fromScope = [
        ...new Set(
          batches
            .filter((b) => scope.institutionIds.includes(institutionKey(b)))
            .map((b) => cleanDisplayString(String(b.institutionName || "")))
            .filter(Boolean)
        ),
      ];
      return fromScope.join(", ");
    }
    const allInst = [
      ...new Set(batches.map((b) => cleanDisplayString(String(b.institutionName || ""))).filter(Boolean)),
    ];
    return allInst.length === 1 ? allInst[0] : "All institutions";
  })();

  return (
    <Shell title="Create session" onBack={() => void leave()}>
      <form id={FORM_ID} onSubmit={submit} noValidate className="flex flex-col gap-4">
        {errors.form && <ErrorBanner message={errors.form} details={serverDetails} />}
        {loadError && <ErrorBanner message={loadError} details={[]} />}
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,65fr)_minmax(300px,35fr)]">
          <MainSessionCard
            values={values}
            errors={scheduleErrors}
            set={set}
            scheduleLocked={false}
            minDate={latestDate(today, createWindow.start)}
            maxDate={createWindow.end || undefined}
            scopeContent={
              <>
                {!loading && !loadError && !hasEligible && !scope.courseId && (
                  <div role="alert" className="form-reveal mb-3.5 flex gap-2.5 rounded-[6px] border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2.5 text-[13px] text-[#92400E]">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="font-medium">Session creation is unavailable: none of your batches can receive a new session.</p>
                      <p className="mt-1 text-[12.5px] leading-5">
                        Their schedules have ended or have not started for the chosen date. Pick another date, or ask an administrator to extend the batch.
                      </p>
                    </div>
                  </div>
                )}
                {loading ? (
                  <div role="status" aria-label="Loading scope" className="space-y-3">
                    <Skeleton className="h-10 w-full rounded-[6px]" />
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Skeleton className="h-10 w-full rounded-[6px]" />
                      <Skeleton className="h-10 w-full rounded-[6px]" />
                    </div>
                  </div>
                ) : (
                  <SessionScopePicker
                    courses={courses}
                    batches={batches}
                    value={scope}
                    sessionDate={values.sessionDate}
                    onChange={onScope}
                    errors={{ courseId: errors.courseId, batchIds: errors.batchIds }}
                  />
                )}
              </>
            }
          />

          <div className="flex min-w-0 flex-col-reverse gap-4 lg:sticky lg:top-4 lg:flex-col">
            <SessionSummaryCard
              values={values}
              courseName={previewCourse}
              batchNames={previewBatches}
              institutionName={previewInstitutions}
              submitLabel="Create session"
              savingLabel="Scheduling…"
              saving={saving}
              submitDisabled={saving || loading || Boolean(loadError) || !hasEligible || Boolean(liveEnd) || Boolean(past.startTime || past.endTime)}
              onCancel={() => void leave()}
            />
            <LocationCard values={values} errors={scheduleErrors} set={set} />
          </div>
        </div>
      </form>
    </Shell>
  );
}

/** /trainer/calendar/[sessionId]/edit */
export function SessionEditPage({ sessionId }: { sessionId: string }) {
  const today = todayYmd();
  const [detail, setDetail] = useState<CalendarSessionDetail | null>(null);
  const editBackHref = detail?.session.sessionDate
    ? `${CALENDAR_PATH}?date=${encodeURIComponent(detail.session.sessionDate)}`
    : CALENDAR_PATH;
  const { setDirty, leave, finish } = useFormNavigation(editBackHref);
  const [loadState, setLoadState] = useState<{ loading: boolean; error: string | null; notFound: boolean }>({
    loading: true,
    error: null,
    notFound: false,
  });
  const [tick, setTick] = useState(0);
  const [values, setValues] = useState<Values>(EMPTY);
  const [editScope, setEditScope] = useState<EditScope>("SINGLE");
  const [courses, setCourses] = useState<CourseFilterItem[]>([]);
  const [batches, setBatches] = useState<BatchFilterItem[]>([]);
  const [scope, setScope] = useState<ScopeValue>({ institutionIds: [], courseId: "", batchIds: [] });
  const [errors, setErrors] = useState<Errors>({});
  const [serverDetails, setServerDetails] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const submittingRef = useRef(false);
  const baseline = useRef("");

  const scopeForEditMode = useCallback(
    (mode: EditScope, s: CalendarSessionDetail["session"], grp: CalendarSessionDetail["group"], batchList: BatchFilterItem[]): ScopeValue => {
      if (mode === "GROUP" && grp.length > 0) {
        const liveRows = grp.filter((g) => g.status !== "CANCELLED");
        const ids = liveRows.map((g) => g.batchId);
        const instIds = [
          ...new Set(
            liveRows.map((g) => {
              const found = batchList.find((b) => b.id === g.batchId);
              return found ? institutionKey(found) : g.institutionId || "";
            }).filter(Boolean)
          ),
        ];
        return { institutionIds: instIds, courseId: s.courseId, batchIds: ids };
      }
      const found = batchList.find((b) => b.id === s.batchId);
      const instKey = found ? institutionKey(found) : s.institutionId || "";
      return { institutionIds: instKey ? [instKey] : [], courseId: s.courseId, batchIds: [s.batchId] };
    },
    []
  );

  useEffect(() => {
    const controller = new AbortController();
    setLoadState({ loading: true, error: null, notFound: false });
    Promise.all([getCalendarSessionApi(sessionId, controller.signal), getTrainerFiltersApi()])
      .then(([res, filters]) => {
        if (controller.signal.aborted) return;
        const s = res.session;
        const next: Values = {
          title: s.title,
          sessionType: (s.sessionType as SessionType) || "CLASS",
          description: s.description ?? "",
          sessionDate: s.sessionDate,
          startTime: s.startTime ?? "",
          endTime: s.endTime ?? "",
          venue: s.venue ?? "",
          meetingLink: s.meetingLink ?? "",
        };
        const initialScope = scopeForEditMode("SINGLE", s, res.group ?? [], filters.batches);
        baseline.current = JSON.stringify({ next, scope: "SINGLE", batchScope: initialScope });
        setCourses(filters.courses);
        setBatches(filters.batches);
        setScope(initialScope);
        setDetail(res);
        setValues(next);
        setLoadState({ loading: false, error: null, notFound: false });
      })
      .catch((cause) => {
        if (controller.signal.aborted) return;
        const status = (cause as { response?: { status?: number } })?.response?.status;
        setLoadState({
          loading: false,
          notFound: status === 404 || status === 400,
          error: apiErrorMessage(cause, "The session could not be loaded."),
        });
      });
    return () => controller.abort();
  }, [sessionId, tick, scopeForEditMode]);

  useEffect(() => {
    if (baseline.current) setDirty(JSON.stringify({ next: values, scope: editScope, batchScope: scope }) !== baseline.current);
  }, [values, editScope, scope, setDirty]);

  const set =
    <K extends keyof Values>(key: K) =>
    (value: Values[K]) => {
      setValues((prev) => ({ ...prev, [key]: value }));
      setErrors((prev) => {
        if (Object.keys(prev).length === 0) return prev;
        const next = { ...prev };
        delete next[key];
        if (key === "sessionDate" || key === "startTime" || key === "endTime") {
          delete next.sessionDate;
          delete next.startTime;
          delete next.endTime;
        }
        delete next.form;
        return next;
      });
      setServerDetails([]);
    };

  const session = detail?.session;
  const group = useMemo(() => detail?.group ?? [], [detail]);
  const attendanceTaken = Boolean(session && (session.status === "CLOSED" || session.markedCount > 0));
  const scheduleLocked = session?.status === "CLOSED";
  const scheduleChanged =
    !!session &&
    (values.sessionDate !== session.sessionDate ||
      values.startTime !== (session.startTime ?? "") ||
      values.endTime !== (session.endTime ?? ""));
  const editableGroup = group.filter((g) => g.canEdit);
  const lockedSiblings = group.filter((g) => !g.canEdit);
  const baselineBatchIds = useMemo(() => {
    if (!session) return [];
    if (editScope === "GROUP" && group.length > 0) {
      return group.filter((g) => g.status !== "CANCELLED").map((g) => g.batchId);
    }
    return [session.batchId];
  }, [session, group, editScope]);
  const scopeChanged =
    !!session &&
    !attendanceTaken &&
    JSON.stringify([...scope.batchIds].sort()) !== JSON.stringify([...baselineBatchIds].sort());
  const lockedBatchIds = useMemo(() => {
    if (attendanceTaken || editScope !== "GROUP") return undefined;
    const ids = group
      .filter((g) => g.status !== "CANCELLED" && (g.status === "CLOSED" || g.markedCount > 0 || !g.canEdit))
      .map((g) => g.batchId);
    return ids.length ? new Set(ids) : undefined;
  }, [attendanceTaken, editScope, group]);

  const conflict = useSessionConflict({
    date: values.sessionDate,
    start: values.startTime,
    end: values.endTime,
    batchIds: !attendanceTaken
      ? scope.batchIds
      : session
        ? editScope === "GROUP"
          ? [session.batchId, ...group.map((g) => g.batchId)]
          : [session.batchId]
        : [],
    // The edited session never clashes with itself; when the whole group moves, neither do its siblings.
    excludeIds: session ? (editScope === "GROUP" ? [session.id, ...group.map((g) => g.id)] : [session.id]) : [],
    enabled: Boolean(session) && !scheduleLocked && (scheduleChanged || scopeChanged),
  });
  // Shown as soon as both times are set, not only on save: an end time must come after the start time.
  const liveEnd = endBeforeStart(values.startTime, values.endTime) ? "The end time must be after the start time." : undefined;
  const originalSchedule = session ? { date: session.sessionDate, start: session.startTime ?? "" } : undefined;
  const past = scheduleChanged ? pastTimeErrors(values.sessionDate, values.startTime, values.endTime, today, originalSchedule) : {};
  const scheduleErrors: Errors = {
    ...errors,
    startTime: errors.startTime ?? past.startTime ?? conflict ?? undefined,
    endTime: errors.endTime ?? liveEnd ?? past.endTime,
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (submittingRef.current || !session) return;
    // A session saved without a time (older data) must be given one before it can be saved again.
    const found = validate(values, scheduleChanged || scopeChanged || !values.startTime || !values.endTime, today, originalSchedule);
    if (!attendanceTaken) {
      if (!scope.courseId) found.courseId = "Choose a course.";
      if (scope.batchIds.length === 0) found.batchIds = "Select at least one batch.";
      else if (scopeChanged || scheduleChanged) {
        const blocked = batches
          .filter((b) => scope.batchIds.includes(b.id))
          .map((b) => ({ b, e: batchEligibility(b, values.sessionDate, today) }))
          .filter((x) => !x.e.ok);
        if (blocked.length) {
          found.batchIds = `${blocked.map((x) => x.b.batchName || x.b.name).join(", ")}: ${blocked[0].e.reason}`;
        }
      }
    }
    setErrors(found);
    if (Object.keys(found).length) return;

    submittingRef.current = true;
    setSaving(true);
    setServerDetails([]);
    try {
      const institutionIds = [
        ...new Set(batches.filter((b) => scope.batchIds.includes(b.id)).map((b) => b.institutionId).filter(Boolean) as string[]),
      ];
      const result = await updateCalendarSessionApi(session.id, {
        ...toPayload(values),
        scope: editScope,
        ...(!attendanceTaken
          ? {
              batchIds: scope.batchIds,
              courseId: scope.courseId,
              institutionIds,
            }
          : {}),
      });
      emitDataChanged("/attendance/calendar");
      toast.success(result.affected === 1 ? "Session updated." : `${result.affected} sessions updated.`);
      finish(values.sessionDate);
    } catch (cause) {
      const parsed = parseApiError(cause, "Unable to save this session.");
      const mapped: Errors = {};
      for (const key of ["title", "sessionDate", "startTime", "endTime", "description", "venue", "meetingLink", "courseId", "batchIds"] as const) {
        if (parsed.fieldErrors[key]) mapped[key] = parsed.fieldErrors[key];
      }
      setErrors({ ...mapped, form: parsed.message });
      setServerDetails(errorDetails(cause));
    } finally {
      submittingRef.current = false;
      setSaving(false);
    }
  };

  if (loadState.loading) {
    return (
      <Shell title="Edit session" onBack={() => void leave()}>
        <div role="status" aria-label="Loading session" className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Skeleton className="h-[460px] w-full rounded-[8px]" />
          <Skeleton className="h-[260px] w-full rounded-[8px]" />
        </div>
      </Shell>
    );
  }

  if (loadState.error || !session) {
    return (
      <Shell title="Edit session" onBack={() => void leave()}>
        <div role="alert" className="flex flex-col items-center gap-3 rounded-[8px] border border-[#E5E7EB] bg-white px-6 py-12 text-center">
          <p className="text-[15px] font-semibold text-[#142B49]">
            {loadState.notFound ? "Session not found" : "The session could not be loaded"}
          </p>
          <p className="max-w-md text-[13px] text-[#64748B]">
            {loadState.notFound
              ? "This session does not exist, or it belongs to a batch you are no longer assigned to."
              : loadState.error}
          </p>
          {!loadState.notFound && (
            <Button type="button" variant="outline" size="sm" onClick={() => setTick((n) => n + 1)}>
              Try again
            </Button>
          )}
        </div>
      </Shell>
    );
  }

  if (!session.canEdit) {
    return (
      <Shell title="Edit session" onBack={() => void leave()}>
        <div role="alert" className="flex flex-col items-center gap-2 rounded-[8px] border border-[#E5E7EB] bg-white px-6 py-12 text-center">
          <Lock className="h-5 w-5 text-[#64748B]" aria-hidden="true" />
          <p className="text-[15px] font-semibold text-[#142B49]">You can’t edit this session</p>
          <p className="max-w-md text-[13px] text-[#64748B]">
            {session.status === "CANCELLED"
              ? "Cancelled sessions can’t be edited."
              : isPastSession(session)
                ? "This session is in the past. You can view it on the calendar, but only today’s and upcoming sessions can be edited."
                : `${sourceLabel(session)}. You can view it on the calendar, but only whoever scheduled it can change it.`}
          </p>
          <Button type="button" variant="outline" size="sm" onClick={() => void leave()}>
            Back to calendar
          </Button>
        </div>
      </Shell>
    );
  }

  const editCourseName = attendanceTaken
    ? cleanDisplayString(session.courseName)
    : cleanDisplayString(
        String(
          courses.find((c) => c.id === scope.courseId)?.courseName ||
            courses.find((c) => c.id === scope.courseId)?.name ||
            session.courseName
        )
      );
  const editSelectedBatches = batches.filter((b) => scope.batchIds.includes(b.id));
  const editWindow = intersectBatchWindows(editSelectedBatches.map((b) => ({ start: dateOnly(b.startDate), end: dateOnly(b.endDate) })));
  const editBatchNames = attendanceTaken
    ? session.groupSize > 1 && editScope === "GROUP"
      ? editableGroup.map((g) => cleanDisplayString(g.batchName))
      : [cleanDisplayString(session.batchName)]
    : editSelectedBatches.map((b) => cleanDisplayString(String(b.batchName || b.name || "Batch")));
  const editInstitutionName = attendanceTaken
    ? cleanDisplayString(session.institutionName)
    : (() => {
        const fromBatches = [
          ...new Set(editSelectedBatches.map((b) => cleanDisplayString(String(b.institutionName || ""))).filter(Boolean)),
        ];
        if (fromBatches.length > 0) return fromBatches.join(", ");
        const fromScope = [
          ...new Set(
            batches
              .filter((b) => scope.institutionIds.includes(institutionKey(b)))
              .map((b) => cleanDisplayString(String(b.institutionName || "")))
              .filter(Boolean)
          ),
        ];
        return fromScope.join(", ") || cleanDisplayString(session.institutionName);
      })();

  return (
    <Shell title="Edit session" backHref={editBackHref} onBack={() => void leave()}>
      <form id={FORM_ID} onSubmit={submit} noValidate className="flex flex-col gap-4">
        {errors.form && <ErrorBanner message={errors.form} details={serverDetails} />}
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,65fr)_minmax(300px,35fr)]">
          <MainSessionCard
            values={values}
            errors={scheduleErrors}
            set={set}
            scheduleLocked={scheduleLocked}
            minDate={latestDate(values.sessionDate && values.sessionDate < today ? values.sessionDate : today, editWindow.start)}
            maxDate={editWindow.end || undefined}
            scopeContent={
              <div className="space-y-3.5">
                {session.groupSize > 1 && (
                  <fieldset className="space-y-2">
                    <legend className="text-[13px] font-medium text-[#142B49]">
                      This session is shared by {session.groupSize} batches. Apply changes to
                    </legend>
                    <label className={cn("flex cursor-pointer items-start gap-2.5 rounded-[6px] border p-2.5 text-[13px]", editScope === "SINGLE" ? "border-[#DE896A] bg-[#FDF8F6]" : "border-[#E5E7EB]")}>
                      <input
                        type="radio"
                        name="edit-scope"
                        checked={editScope === "SINGLE"}
                        onChange={() => {
                          setEditScope("SINGLE");
                          setScope(scopeForEditMode("SINGLE", session, group, batches));
                          setErrors((p) => ({ ...p, startTime: undefined, courseId: undefined, batchIds: undefined, form: undefined }));
                          setServerDetails([]);
                        }}
                        className="mt-1 accent-[#DE896A]"
                      />
                      <span>
                        <span className="block font-medium text-[#142B49]">Only this batch</span>
                        <span className="block text-[12px] text-[#64748B]">
                          {session.institutionName} · {session.batchName}. The other batches stay as they are.
                        </span>
                      </span>
                    </label>
                    <label className={cn("flex cursor-pointer items-start gap-2.5 rounded-[6px] border p-2.5 text-[13px]", editScope === "GROUP" ? "border-[#DE896A] bg-[#FDF8F6]" : "border-[#E5E7EB]")}>
                      <input
                        type="radio"
                        name="edit-scope"
                        checked={editScope === "GROUP"}
                        onChange={() => {
                          setEditScope("GROUP");
                          setScope(scopeForEditMode("GROUP", session, group, batches));
                          setErrors((p) => ({ ...p, startTime: undefined, courseId: undefined, batchIds: undefined, form: undefined }));
                          setServerDetails([]);
                        }}
                        className="mt-1 accent-[#DE896A]"
                      />
                      <span>
                        <span className="block font-medium text-[#142B49]">All {editableGroup.length || session.groupSize} batches in this group</span>
                        <span className="block text-[12px] text-[#64748B]">The same changes are applied to every batch below.</span>
                      </span>
                    </label>
                    {lockedSiblings.length > 0 && editScope === "GROUP" && (
                      <p className="flex items-start gap-2 text-[12px] text-[#8C4438]">
                        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        {lockedSiblings.length} cancelled or locked session{lockedSiblings.length === 1 ? "" : "s"} will be left unchanged.
                      </p>
                    )}
                  </fieldset>
                )}

                {attendanceTaken ? (
                  <div className="space-y-3">
                    <p className="flex items-center gap-1.5 rounded-[6px] bg-[#F1F5F9] px-2.5 py-1.5 text-[12px] font-medium text-[#475569]">
                      <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Attendance already taken</span>
                    </p>
                    <dl className="divide-y divide-[#F1F5F9] rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-[13px] [&>div]:py-2">
                      <div className="flex gap-2">
                        <dt className="w-24 shrink-0 text-[#64748B]">Course</dt>
                        <dd className="min-w-0 break-words font-medium text-[#142B49]">{session.courseName}</dd>
                      </div>
                      <div className="flex gap-2">
                        <dt className="w-24 shrink-0 text-[#64748B]">Institution</dt>
                        <dd className="min-w-0 break-words font-medium text-[#142B49]">{session.institutionName}</dd>
                      </div>
                      <div className="flex gap-2">
                        <dt className="w-24 shrink-0 text-[#64748B]">Batch</dt>
                        <dd className="min-w-0 break-words text-[#142B49]">{session.batchName}</dd>
                      </div>
                    </dl>
                  </div>
                ) : (
                  <SessionScopePicker
                    courses={courses}
                    batches={batches}
                    value={scope}
                    sessionDate={values.sessionDate}
                    lockedBatchIds={lockedBatchIds}
                    lockedLabel="Attendance already taken"
                    onChange={(next) => {
                      setScope(next);
                      setErrors((prev) => ({
                        ...prev,
                        courseId: undefined,
                        batchIds: undefined,
                        startTime: undefined,
                        form: undefined,
                      }));
                      setServerDetails([]);
                    }}
                    errors={{ courseId: errors.courseId, batchIds: errors.batchIds }}
                  />
                )}
              </div>
            }
          />

          <div className="flex min-w-0 flex-col-reverse gap-4 lg:sticky lg:top-4 lg:flex-col">
            <SessionSummaryCard
              subtitle="Review your session before saving."
              values={values}
              courseName={editCourseName}
              batchNames={editBatchNames}
              institutionName={editInstitutionName}
              submitLabel="Save changes"
              savingLabel="Saving…"
              saving={saving}
              submitDisabled={saving || Boolean(liveEnd) || Boolean(past.startTime || past.endTime)}
              onCancel={() => void leave()}
            />
            <LocationCard values={values} errors={scheduleErrors} set={set} />
          </div>
        </div>
      </form>
    </Shell>
  );
}
