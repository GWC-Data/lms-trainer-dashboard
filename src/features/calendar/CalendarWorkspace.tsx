"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  BookOpen,
  Building2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Plus,
  RefreshCw,
  UserRound,
  Users,
  Video,
} from "lucide-react";
import {
  addDays,
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  parse,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { PageHeader } from "@/components/layouts/PageHeader";
import { Button } from "@/components/ui/Button";
import { DropdownSelect } from "@/components/ui/Select";
import { Skeleton } from "@/components/ui/Skeleton";
import { useElementWidth } from "@/hooks/useElementWidth";
import { formatTime12 } from "@/components/ui/time-input";
import { apiErrorMessage } from "@/lib/apiErrors";
import { waitForBodyPointerEvents } from "@/lib/confirmDiscard";
import { onDataChanged } from "@/lib/dataEvents";
import { cn } from "@/lib/utils";
import { getCalendarSessionsApi } from "@/services/api/trainerCalendarApi";
import { getTrainerFiltersApi } from "@/services/api/trainerCoursesApi";
import type { CalendarSession } from "@/services/types/trainerCalendar.types";
import type { BatchFilterItem, CourseFilterItem } from "@/services/types/trainerCourses.types";
import { cleanDisplayString } from "@/lib/utils";
import {
  PHASE_STYLES,
  byTime,
  createPath,
  editPath,
  sourceLabel,
  timeRange,
  todayYmd,
} from "./calendarUi";
import { SessionDetailDialog } from "./SessionDetailDialog";
import { cancelSessionFlow, deleteSessionFlow, type SessionActionOutcome } from "./sessionActions";
import { WeekGrid } from "./WeekGrid";

const ALL = "all";
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const YMD = /^\d{4}-\d{2}-\d{2}$/;

const toYmd = (d: Date) => format(d, "yyyy-MM-dd");
const fromYmd = (s: string) => parse(s, "yyyy-MM-dd", new Date());

type View = "month" | "week";
interface Loaded {
  start: string;
  end: string;
  items: CalendarSession[];
}

/** Trainer scheduling workspace: filters, month/week calendar (70%) and the selected day's agenda (30%). */
export function CalendarWorkspace({ initialDate }: { initialDate?: string }) {
  const router = useRouter();
  const today = todayYmd();
  const start = initialDate && YMD.test(initialDate) ? initialDate : today;

  const [view, setView] = useState<View>("month");
  const [anchor, setAnchor] = useState<Date>(() => fromYmd(start));
  const [selected, setSelected] = useState<string>(start);

  const [institutionId, setInstitutionId] = useState(ALL);
  const [courseId, setCourseId] = useState(ALL);
  const [batchId, setBatchId] = useState(ALL);

  const [courses, setCourses] = useState<CourseFilterItem[]>([]);
  const [batches, setBatches] = useState<BatchFilterItem[]>([]);
  const [filtersState, setFiltersState] = useState<"loading" | "ready" | "error">("loading");

  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [workspaceRef, workspaceWidth] = useElementWidth<HTMLDivElement>();
  // Direction of the last navigation, used only to pick a short CSS transition for the calendar body.
  const [motion, setMotion] = useState<"" | "next" | "prev" | "fade">("");

  // ---- Scope filters (shared, cached by the API layer) ----------------------------------------------------------
  const defaulted = useRef(false);
  const loadFilters = useCallback(() => {
    setFiltersState("loading");
    getTrainerFiltersApi()
      .then((res) => {
        setCourses(res.courses);
        setBatches(res.batches);
        // Every assigned batch is listed (ended and completed ones included, so history stays reachable). When there
        // is only one institution, and then only one course, select it for the trainer, once.
        if (!defaulted.current) {
          defaulted.current = true;
          const institutions = [...new Set(res.batches.map((b) => b.institutionId).filter(Boolean) as string[])];
          if (institutions.length === 1) {
            setInstitutionId(institutions[0]);
            const ids = [...new Set(res.batches.map((b) => String(b.courseId ?? "")).filter(Boolean))];
            if (ids.length === 1) setCourseId(ids[0]);
          }
        }
        setFiltersState("ready");
      })
      .catch(() => setFiltersState("error"));
  }, []);
  useEffect(loadFilters, [loadFilters]);

  // ---- Visible range -> one request per range, reused while it still covers what is on screen -------------------
  const range = useMemo(() => {
    const first = view === "month" ? startOfWeek(startOfMonth(anchor)) : startOfWeek(anchor);
    const last = view === "month" ? endOfWeek(endOfMonth(anchor)) : endOfWeek(anchor);
    return { start: toYmd(first), end: toYmd(last), days: eachDayOfInterval({ start: first, end: last }) };
  }, [view, anchor]);

  const cache = useRef<Loaded[]>([]);
  const requestId = useRef(0);

  useEffect(() => {
    const covering = cache.current.find((c) => c.start <= range.start && c.end >= range.end);
    if (covering) {
      setLoaded(covering);
      setLoading(false);
      setError(null);
      return;
    }
    const id = ++requestId.current;
    setLoading(true);
    setError(null);
    getCalendarSessionsApi({ startDate: range.start, endDate: range.end })
      .then((items) => {
        if (id !== requestId.current) return;
        const entry = { start: range.start, end: range.end, items };
        cache.current = [...cache.current.filter((c) => !(c.start >= entry.start && c.end <= entry.end)), entry];
        setLoaded(entry);
      })
      .catch((cause) => id === requestId.current && setError(apiErrorMessage(cause, "Failed to load the schedule.")))
      .finally(() => id === requestId.current && setLoading(false));
  }, [range.start, range.end, tick]);

  const refresh = useCallback(() => {
    cache.current = [];
    setTick((n) => n + 1);
  }, []);

  // A write from another screen (e.g. attendance) can change what is shown here.
  useEffect(() => onDataChanged(refresh, "/attendance"), [refresh]);

  // ---- Filters (client-side: changing them never costs a request) ----------------------------------------------
  const institutionOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const b of batches) if (b.institutionId) seen.set(b.institutionId, cleanDisplayString(b.institutionName || "Institution"));
    return [...seen.entries()].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label));
  }, [batches]);

  const batchesInInstitution = useMemo(
    () => (institutionId === ALL ? batches : batches.filter((b) => b.institutionId === institutionId)),
    [batches, institutionId]
  );
  const courseOptions = useMemo(() => {
    const ids = new Set(batchesInInstitution.map((b) => String(b.courseId ?? "")));
    return courses
      .filter((c) => ids.has(c.id))
      .map((c) => ({ value: c.id, label: cleanDisplayString(c.courseName || c.name || "Course") }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [courses, batchesInInstitution]);
  const batchOptions = useMemo(
    () =>
      batchesInInstitution
        .filter((b) => courseId === ALL || String(b.courseId ?? "") === courseId)
        .map((b) => ({
          value: b.id,
          label: cleanDisplayString(b.batchName || b.name || "Batch"),
          description: institutionId === ALL ? cleanDisplayString(b.institutionName || "") : undefined,
        }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [batchesInInstitution, courseId, institutionId]
  );

  const onInstitution = (value: string) => {
    setInstitutionId(value);
    const inScope = value === ALL ? batches : batches.filter((b) => b.institutionId === value);
    if (courseId !== ALL && !inScope.some((b) => String(b.courseId ?? "") === courseId)) setCourseId(ALL);
    if (batchId !== ALL && !inScope.some((b) => b.id === batchId)) setBatchId(ALL);
  };
  const onCourse = (value: string) => {
    setCourseId(value);
    if (value !== ALL && batchId !== ALL && !batchesInInstitution.some((b) => b.id === batchId && String(b.courseId ?? "") === value)) {
      setBatchId(ALL);
    }
  };
  const hasFilters = institutionId !== ALL || courseId !== ALL || batchId !== ALL;
  const clearFilters = () => {
    setInstitutionId(ALL);
    setCourseId(ALL);
    setBatchId(ALL);
  };

  const inRange = useMemo(
    () => (loaded ? loaded.items.filter((s) => s.sessionDate >= range.start && s.sessionDate <= range.end) : []),
    [loaded, range.start, range.end]
  );
  const visibleSessions = useMemo(
    () =>
      inRange.filter(
        (s) =>
          (institutionId === ALL || s.institutionId === institutionId) &&
          (courseId === ALL || s.courseId === courseId) &&
          (batchId === ALL || s.batchId === batchId)
      ),
    [inRange, institutionId, courseId, batchId]
  );
  const byDate = useMemo(() => {
    const map = new Map<string, CalendarSession[]>();
    for (const s of visibleSessions) map.set(s.sessionDate, [...(map.get(s.sessionDate) ?? []), s]);
    for (const list of map.values()) list.sort(byTime);
    return map;
  }, [visibleSessions]);

  const daySessions = byDate.get(selected) ?? [];
  const dayTotal = inRange.filter((s) => s.sessionDate === selected).length;
  const detail = detailId ? (loaded?.items.find((s) => s.id === detailId) ?? null) : null;

  // ---- Navigation ----------------------------------------------------------------------------------------------
  const step = (dir: 1 | -1) => {
    setMotion(dir === 1 ? "next" : "prev");
    if (view === "month") {
      const next = addMonths(anchor, dir);
      setAnchor(next);
      setSelected(toYmd(next));
    } else {
      const next = addDays(anchor, 7 * dir);
      setAnchor(next);
      setSelected(toYmd(addDays(fromYmd(selected), 7 * dir)));
    }
  };
  const goToday = () => {
    setMotion(today > toYmd(anchor) ? "next" : "prev");
    setAnchor(fromYmd(today));
    setSelected(today);
  };
  const switchView = (next: View) => {
    if (next === view) return;
    setMotion("fade");
    setAnchor(fromYmd(selected));
    setView(next);
  };

  const rangeLabel =
    view === "month"
      ? format(anchor, "MMMM yyyy")
      : `${format(startOfWeek(anchor), "d MMM")} – ${format(endOfWeek(anchor), "d MMM yyyy")}`;

  // Close any open detail dialog before firing SweetAlert2 so Radix clears body pointer-events:none; reopen on "Keep it".
  const runSessionAction = async (
    s: CalendarSession,
    flow: (session: CalendarSession) => Promise<SessionActionOutcome>
  ) => {
    const wasDetailOpen = detailId === s.id;
    if (wasDetailOpen) {
      setDetailId(null);
      await waitForBodyPointerEvents();
    }
    const outcome = await flow(s);
    if (outcome === "dismissed" && wasDetailOpen) {
      setDetailId(s.id);
    }
  };
  const handleCancel = (s: CalendarSession) => runSessionAction(s, cancelSessionFlow);
  const handleDelete = (s: CalendarSession) => runSessionAction(s, deleteSessionFlow);

  const selectedDate = fromYmd(selected);
  const selectedWeekday = format(selectedDate, "EEEE");
  const selectedLong = format(selectedDate, "d MMMM yyyy");
  const canCreateOnSelected = selected >= today;
  const sideBySide = workspaceWidth >= 1024;
  const motionClass = motion === "next" ? "cal-next" : motion === "prev" ? "cal-prev" : motion === "fade" ? "cal-fade" : "";

  const selectClass = "h-9 rounded-[6px] text-[14px]";

  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      <PageHeader
        title="Calendar"
        subtitle="Manage your teaching schedule and batch sessions."
        action={
          <div className="flex w-full shrink-0 flex-wrap items-center gap-2.5 sm:w-auto sm:flex-nowrap">
            <Button type="button" variant="outline" onClick={goToday} className="px-4 active:translate-y-px motion-reduce:active:translate-y-0">
              Today
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Refresh calendar"
              onClick={refresh}
              disabled={loading}
              className="active:translate-y-px motion-reduce:active:translate-y-0"
            >
              <RefreshCw className={cn("h-4 w-4 text-[#64748B]", loading && "animate-spin motion-reduce:animate-none")} aria-hidden="true" />
            </Button>
            <Button asChild className="ml-auto gap-1.5 px-4 active:translate-y-px sm:ml-0 motion-reduce:active:translate-y-0">
              <Link href={createPath(canCreateOnSelected ? selected : undefined)}>
                <Plus className="h-4 w-4" aria-hidden="true" /> Create session
              </Link>
            </Button>
          </div>
        }
      />

      {/* One workspace: filters, calendar | agenda, legend */}
      <div className="form-enter min-w-0 overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white">
        {/* Filters: Institution -> Course -> Batch */}
        <div className="border-b border-[#E5E7EB] px-4 py-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="w-full sm:w-[230px]" title={institutionOptions.find((o) => o.value === institutionId)?.label}>
              <DropdownSelect
                className={selectClass}
                aria-label="Filter by institution"
                disabled={filtersState !== "ready"}
                value={institutionId}
                onValueChange={onInstitution}
                placeholder="All institutions"
                options={[{ value: ALL, label: "All institutions" }, ...institutionOptions]}
              />
            </div>
            <div className="w-full sm:w-[210px]" title={courseOptions.find((o) => o.value === courseId)?.label}>
              <DropdownSelect
                className={selectClass}
                aria-label="Filter by course"
                disabled={filtersState !== "ready"}
                value={courseId}
                onValueChange={onCourse}
                placeholder="All courses"
                options={[{ value: ALL, label: "All courses" }, ...courseOptions]}
              />
            </div>
            <div className="w-full sm:w-[230px]" title={batchOptions.find((o) => o.value === batchId)?.label}>
              <DropdownSelect
                className={selectClass}
                aria-label="Filter by batch"
                disabled={filtersState !== "ready"}
                value={batchId}
                onValueChange={setBatchId}
                placeholder="All batches"
                options={[{ value: ALL, label: "All batches" }, ...batchOptions]}
              />
            </div>
            {hasFilters && (
              <Button type="button" variant="ghost" onClick={clearFilters} className="px-3 form-reveal">
                Clear filters
              </Button>
            )}
          </div>
          {filtersState === "error" && (
            <p role="alert" className="form-reveal mt-2 flex items-center gap-2 text-[13px] text-destructive">
              Unable to load your institutions, courses and batches.
              <button type="button" onClick={loadFilters} className="font-medium underline hover:text-[#DE896A]">
                Retry
              </button>
            </p>
          )}
        </div>

        <div
          ref={workspaceRef}
          className="grid items-start"
          style={sideBySide ? { gridTemplateColumns: "minmax(0,1fr) clamp(300px,28%,380px)" } : undefined}
        >
          {/* ---- Calendar ---- */}
          <section aria-label="Calendar" className="min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#E5E7EB] px-4 py-3">
              <div className="flex min-w-0 items-center gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => step(-1)}
                    aria-label={view === "month" ? "Previous month" : "Previous week"}
                    className="flex h-9 w-9 items-center justify-center rounded-[6px] border border-[#E5E7EB] bg-white text-[#64748B] transition-[background-color,color,transform] duration-150 hover:bg-[#F8FAFC] hover:text-[#142B49] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] active:scale-[0.96] motion-reduce:transition-none motion-reduce:active:scale-100 max-sm:h-11 max-sm:w-11"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => step(1)}
                    aria-label={view === "month" ? "Next month" : "Next week"}
                    className="flex h-9 w-9 items-center justify-center rounded-[6px] border border-[#E5E7EB] bg-white text-[#64748B] transition-[background-color,color,transform] duration-150 hover:bg-[#F8FAFC] hover:text-[#142B49] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] active:scale-[0.96] motion-reduce:transition-none motion-reduce:active:scale-100 max-sm:h-11 max-sm:w-11"
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                <h2 className="ml-1 min-w-0 text-[18px] font-semibold leading-7 tracking-tight text-[#142B49]" aria-live="polite">
                  {rangeLabel}
                </h2>
              </div>

              <div
                role="group"
                aria-label="Calendar view"
                className="relative inline-flex h-9 rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] p-0.5"
              >
                <span
                  aria-hidden="true"
                  className="absolute left-0.5 top-0.5 h-[30px] w-[72px] rounded-[4px] bg-white shadow-xs ring-1 ring-[#E5E7EB] transition-transform duration-150 ease-out motion-reduce:transition-none"
                  style={{ transform: `translateX(${view === "month" ? 0 : 72}px)` }}
                />
                {(["month", "week"] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={view === v}
                    onClick={() => switchView(v)}
                    className={cn(
                      "relative z-10 w-[72px] rounded-[4px] text-[13px] font-medium capitalize transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] motion-reduce:transition-none",
                      view === v ? "text-[#8C4438]" : "text-[#64748B] hover:text-[#142B49]"
                    )}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>

            {error ? (
              <div role="alert" className="flex flex-col items-center justify-center gap-2 px-4 py-16 text-center">
                <AlertCircle className="h-6 w-6 text-destructive" aria-hidden="true" />
                <p className="text-[13px] font-medium text-destructive">{error}</p>
                <Button variant="outline" size="sm" onClick={refresh}>
                  Retry
                </Button>
              </div>
            ) : (
              <div aria-busy={loading} className="relative">
                <div key={`${view}-${range.start}`} className={motionClass}>
                  {view === "month" ? (
                    <>
                      <div className="grid grid-cols-7 border-b border-[#E5E7EB] bg-[#F8FAFC]" role="row">
                        {WEEKDAYS.map((d, i) => (
                          <div
                            key={d}
                            role="columnheader"
                            className={cn(
                              "px-2 py-2 text-center text-[12px] font-medium uppercase tracking-wide",
                              i === 0 || i === 6 ? "text-[#94A3B8]" : "text-[#64748B]"
                            )}
                          >
                            <span className="sm:hidden">{d.slice(0, 1)}</span>
                            <span className="max-sm:hidden">{d}</span>
                          </div>
                        ))}
                      </div>
                      <div className="grid grid-cols-7" role="grid" aria-label={rangeLabel}>
                        {range.days.map((day, i) => (
                          <DayCell
                            key={toYmd(day)}
                            day={day}
                            sessions={byDate.get(toYmd(day)) ?? []}
                            inMonth={day.getMonth() === anchor.getMonth()}
                            isToday={toYmd(day) === today}
                            isSelected={toYmd(day) === selected}
                            isWeekend={day.getDay() === 0 || day.getDay() === 6}
                            canCreate={toYmd(day) >= today}
                            lastRow={i >= range.days.length - 7}
                            onSelect={() => setSelected(toYmd(day))}
                            onOpen={(s) => {
                              setSelected(s.sessionDate);
                              setDetailId(s.id);
                            }}
                            onCreate={() => router.push(createPath(toYmd(day)))}
                          />
                        ))}
                      </div>
                    </>
                  ) : (
                    <WeekGrid
                      days={range.days}
                      byDate={byDate}
                      today={today}
                      selected={selected}
                      onSelect={setSelected}
                      onOpen={(s) => setDetailId(s.id)}
                      onCreateAt={(ymd, time) => router.push(createPath(ymd, time))}
                    />
                  )}
                </div>
                {loading && (
                  <div className="absolute inset-0 flex items-start justify-center bg-white/60 pt-24" role="status" aria-label="Loading sessions">
                    <Skeleton className="h-5 w-32" />
                  </div>
                )}
              </div>
            )}
          </section>

          {/* ---- Daily agenda ---- */}
          <section
            aria-label="Daily schedule"
            className={cn("flex min-w-0 flex-col bg-white", sideBySide ? "border-l border-[#E5E7EB]" : "border-t border-[#E5E7EB]")}
          >
            <div className="flex shrink-0 flex-wrap items-start justify-between gap-x-3 gap-y-2 border-b border-[#F1F5F9] px-4 py-3.5">
              <div className="min-w-0 flex-1 basis-40">
                <p className="text-[12px] font-medium uppercase tracking-wide text-[#8C4438]">{selectedWeekday}</p>
                <h2 className="break-words text-[16px] font-semibold leading-6 text-[#142B49]">{selectedLong}</h2>
                <p className="mt-0.5 text-[13px] text-[#64748B]" aria-live="polite">
                  {loading ? "Loading…" : `${daySessions.length} ${daySessions.length === 1 ? "session" : "sessions"}`}
                </p>
              </div>
              {canCreateOnSelected && (
                <Button asChild variant="outline" className="shrink-0 gap-1.5 px-3 active:translate-y-px motion-reduce:active:translate-y-0">
                  <Link href={createPath(selected)}>
                    <Plus className="h-4 w-4" aria-hidden="true" /> Add session
                  </Link>
                </Button>
              )}
            </div>

            <div key={selected} className={cn("form-reveal p-3", sideBySide && "max-h-[640px] overflow-y-auto")}>
              {loading && !loaded ? (
                <div className="space-y-2.5" aria-busy="true">
                  {[1, 2].map((i) => (
                    <Skeleton key={i} className="h-[84px] w-full rounded-[6px]" />
                  ))}
                </div>
              ) : error ? (
                <p className="py-6 text-center text-[13px] text-[#64748B]">The schedule couldn’t be loaded.</p>
              ) : daySessions.length === 0 ? (
                <div className="flex flex-col items-center gap-1 px-3 py-8 text-center">
                  <span className="mb-1.5 flex h-10 w-10 items-center justify-center rounded-[6px] border border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]">
                    <CalendarDays className="h-5 w-5 stroke-[1.75]" aria-hidden="true" />
                  </span>
                  <p className="text-[14px] font-semibold text-[#142B49]">
                    {dayTotal > 0 ? "No sessions match your filters" : "No sessions scheduled"}
                  </p>
                  <p className="max-w-[240px] text-[13px] leading-5 text-[#64748B]">
                    {dayTotal > 0
                      ? `${dayTotal} ${dayTotal === 1 ? "session is" : "sessions are"} hidden by the filters above.`
                      : "Nothing is planned for this day."}
                  </p>
                </div>
              ) : (
                <ul className="space-y-2">
                  {daySessions.map((s, i) => (
                    <AgendaItem
                      key={s.id}
                      s={s}
                      index={i}
                      onView={() => setDetailId(s.id)}
                      onCancel={() => void handleCancel(s)}
                    />
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-[#E5E7EB] bg-[#FCFCFD] px-4 py-2.5 text-[12.5px] text-[#64748B]">
          {(Object.keys(PHASE_STYLES) as Array<keyof typeof PHASE_STYLES>).map((k) => (
            <span key={k} className="inline-flex items-center gap-1.5">
              <span className={cn("h-2.5 w-2.5 rounded-full", PHASE_STYLES[k].bar)} aria-hidden="true" />
              {PHASE_STYLES[k].label}
            </span>
          ))}
        </div>
      </div>

      <SessionDetailDialog
        session={detail}
        onOpenChange={(open) => !open && setDetailId(null)}
        onCancel={(s) => void handleCancel(s)}
        onDelete={(s) => void handleDelete(s)}
      />
    </div>
  );
}

function Chip({ s, onOpen }: { s: CalendarSession; onOpen: (s: CalendarSession) => void }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onOpen(s);
      }}
      title={`${s.title} · ${timeRange(s)} · ${s.institutionName} · ${s.batchName}`}
      className={cn(
        "flex w-full min-w-0 items-center gap-1 rounded-[6px] border-l-[3px] px-1.5 py-[3px] text-left text-[12px] leading-4 transition-[background-color,transform,box-shadow] duration-150 hover:-translate-y-px hover:shadow-[0_2px_6px_rgba(20,43,73,0.08)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] motion-reduce:transition-none motion-reduce:hover:translate-y-0",
        PHASE_STYLES[s.phase].event
      )}
    >
      <span className="shrink-0 font-semibold tabular-nums">{formatTime12(s.startTime).replace(":00", "")}</span>
      <span className="min-w-0 truncate">{s.title}</span>
    </button>
  );
}

function DayCell({
  day,
  sessions,
  inMonth,
  isToday,
  isSelected,
  isWeekend,
  canCreate,
  lastRow,
  onSelect,
  onOpen,
  onCreate,
}: {
  day: Date;
  sessions: CalendarSession[];
  inMonth: boolean;
  isToday: boolean;
  isSelected: boolean;
  isWeekend: boolean;
  canCreate: boolean;
  lastRow: boolean;
  onSelect: () => void;
  onOpen: (s: CalendarSession) => void;
  onCreate: () => void;
}) {
  const shown = sessions.slice(0, 2);
  const more = sessions.length - shown.length;
  return (
    <div
      role="gridcell"
      aria-selected={isSelected}
      onClick={onSelect}
      className={cn(
        "group relative flex min-h-[64px] cursor-pointer flex-col gap-1 border-b border-r border-[#F1F5F9] p-1.5 transition-colors duration-150 motion-reduce:transition-none sm:min-h-[100px] [&:nth-child(7n)]:border-r-0",
        lastRow && "border-b-0",
        isSelected ? "bg-[#FDF6F3]" : inMonth ? (isWeekend ? "bg-[#FCFCFD] hover:bg-[#F8FAFC]" : "bg-white hover:bg-[#F8FAFC]") : "bg-[#FAFAFB] hover:bg-[#F8FAFC]"
      )}
    >
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelect();
          }}
          aria-label={`${format(day, "EEEE, d MMMM yyyy")}, ${sessions.length} ${sessions.length === 1 ? "session" : "sessions"}`}
          aria-current={isToday ? "date" : undefined}
          className={cn(
            "flex h-7 min-w-7 items-center justify-center rounded-full px-1 text-[13px] tabular-nums transition-[background-color,color,box-shadow] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] motion-reduce:transition-none max-sm:h-8 max-sm:min-w-8",
            isToday
              ? "bg-[#DE896A] font-semibold text-white"
              : isSelected
                ? "font-semibold text-[#8C4438] ring-1 ring-[#DE896A]/50"
                : inMonth
                  ? "font-medium text-[#142B49]"
                  : "text-[#94A3B8]"
          )}
        >
          {format(day, "d")}
        </button>
        {canCreate && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onCreate();
            }}
            aria-label={`Create session on ${format(day, "d MMMM")}`}
            className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[#64748B] opacity-0 transition-opacity duration-150 hover:bg-white hover:text-[#8C4438] focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] group-hover:opacity-100 [@media(hover:none)]:opacity-100 max-sm:hidden"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
      <div className="hidden min-w-0 flex-col gap-1 sm:flex">
        {shown.map((s) => (
          <Chip key={s.id} s={s} onOpen={onOpen} />
        ))}
        {more > 0 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelect();
            }}
            className="w-fit rounded-[4px] px-1 text-left text-[12px] font-medium text-[#8C4438] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
          >
            +{more} more
          </button>
        )}
      </div>
      {sessions.length > 0 && (
        <span className="mt-auto flex gap-0.5 sm:hidden" aria-hidden="true">
          {sessions.slice(0, 3).map((s) => (
            <span key={s.id} className={cn("h-1.5 w-1.5 rounded-full", PHASE_STYLES[s.phase].bar)} />
          ))}
        </span>
      )}
    </div>
  );
}

/** Compact chronological agenda entry: time rail, status accent, title, scope and the same actions as before. */
function AgendaItem({ s, index, onView, onCancel }: { s: CalendarSession; index: number; onView: () => void; onCancel: () => void }) {
  const phase = PHASE_STYLES[s.phase];
  return (
    <li
      style={{ animationDelay: `${Math.min(index, 6) * 30}ms` }}
      className="form-reveal flex overflow-hidden rounded-[6px] border border-[#E5E7EB] bg-white transition-[border-color,box-shadow] duration-150 hover:border-[#CBD5E1] hover:shadow-[0_2px_8px_rgba(20,43,73,0.06)] motion-reduce:transition-none"
    >
      <span className={cn("w-1 shrink-0", phase.bar)} aria-hidden="true" />
      <div className="min-w-0 flex-1 px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="inline-flex items-center gap-1 text-[13px] font-semibold tabular-nums text-[#142B49]">
            <Clock className="h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
            {timeRange(s)}
          </span>
          <span className={cn("inline-flex h-5 items-center rounded-[4px] border px-1.5 text-[11.5px] font-medium", phase.badge)}>{phase.label}</span>
          <span
            className={cn(
              "inline-flex h-5 items-center rounded-[4px] px-1.5 text-[11.5px] font-medium",
              s.source === "SELF" ? "bg-[#FDF3F0] text-[#8C4438]" : s.source === "ADMIN" ? "bg-[#EEF2FF] text-[#3730A3]" : "bg-[#F1F5F9] text-[#475569]"
            )}
          >
            {s.source === "SELF" ? "You" : s.source === "ADMIN" ? "Admin" : "Trainer"}
          </span>
        </div>
        <h3 className={cn("mt-1 break-words text-[14px] font-semibold leading-5 text-[#142B49]", s.phase === "CANCELLED" && "line-through decoration-[#991B1B]/40")}>{s.title}</h3>
        <dl className="mt-1 space-y-0.5 text-[12.5px] leading-[18px] text-[#64748B]">
          <div className="flex items-start gap-1.5">
            <Users className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <dd className="min-w-0 break-words">
              <span className="font-medium text-[#475569]">{s.batchName}</span>
              {s.groupSize > 1 && <span className="ml-1 text-[#8C4438]">· shared with {s.groupSize - 1} more</span>}
            </dd>
          </div>
          <div className="flex items-start gap-1.5">
            <Building2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <dd className="min-w-0 break-words">{s.institutionName}</dd>
          </div>
          <div className="flex items-start gap-1.5">
            <BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <dd className="min-w-0 break-words">{s.courseName}</dd>
          </div>
          <div className="flex items-start gap-1.5">
            <UserRound className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <dd className={cn("min-w-0 break-words", s.source === "SELF" ? "font-medium text-[#8C4438]" : undefined)}>{sourceLabel(s)}</dd>
          </div>
        </dl>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <Button type="button" variant="outline" size="sm" className="px-2.5" onClick={onView}>
            View
          </Button>
          {s.canEdit && (
            <Button asChild variant="outline" size="sm" className="px-2.5">
              <Link href={editPath(s.id)}>Edit</Link>
            </Button>
          )}
          {s.canCancel && (
            <Button type="button" variant="ghost" size="sm" className="px-2.5 text-[#B91C1C] hover:bg-red-50 hover:text-[#B91C1C]" onClick={onCancel}>
              Cancel
            </Button>
          )}
          {s.meetingLink && s.phase !== "CANCELLED" && s.phase !== "ENDED" && (
            <Button asChild size="sm" className="ml-auto gap-1 px-2.5">
              <a href={s.meetingLink} target="_blank" rel="noopener noreferrer">
                <Video className="h-3.5 w-3.5" aria-hidden="true" /> Join
              </a>
            </Button>
          )}
          {s.venue && <span className="ml-auto inline-flex items-center gap-1 text-[12.5px] text-[#64748B]">{s.venue}</span>}
        </div>
      </div>
    </li>
  );
}
