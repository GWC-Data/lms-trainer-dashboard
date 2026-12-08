"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CalendarOff,
  ChevronLeft,
  ChevronRight,
  Plus,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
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
import { apiErrorMessage } from "@/lib/apiErrors";
import { fireThemeAlert, waitForBodyPointerEvents } from "@/lib/confirmDiscard";
import { emitDataChanged, onDataChanged } from "@/lib/dataEvents";
import { cn } from "@/lib/utils";
import { deleteHolidayApi, getCalendarSessionsApi, getHolidaysApi } from "@/services/api/trainerCalendarApi";
import { getTrainerFiltersApi } from "@/services/api/trainerCoursesApi";
import type { CalendarSession, Holiday } from "@/services/types/trainerCalendar.types";
import type { BatchFilterItem, CourseFilterItem } from "@/services/types/trainerCourses.types";
import { cleanDisplayString } from "@/lib/utils";
import {
  ADMIN_STYLES,
  PHASE_STYLES,
  barClass,
  byTime,
  createPath,
  editPath,
  eventClass,
  groupHolidays,
  isAdminSession,
  startLabel,
  timeRange,
  todayYmd,
  type HolidayGroup,
} from "./calendarUi";
import { HolidayDialog } from "./HolidayDialog";
import { SessionDetailDialog } from "./SessionDetailDialog";
import { cancelSessionFlow, deleteSessionFlow, type SessionActionOutcome } from "./sessionActions";
import { WeekGrid } from "./WeekGrid";

const ALL = "all";
const WEEKDAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const YMD = /^\d{4}-\d{2}-\d{2}$/;

const toYmd = (d: Date) => format(d, "yyyy-MM-dd");
const fromYmd = (s: string) => parse(s, "yyyy-MM-dd", new Date());

type View = "month" | "week";
interface Loaded {
  start: string;
  end: string;
  items: CalendarSession[];
  holidays: Holiday[];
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
  const [holidayOpen, setHolidayOpen] = useState(false);
  const panelRef = useRef<HTMLElement>(null);
  // Direction of the last navigation, used only to pick a short CSS transition for the calendar body.
  const [motion, setMotion] = useState<"" | "next" | "prev" | "fade">("");

  // ---- Scope filters (shared, cached by the API layer) ----------------------------------------------------------
  const loadFilters = useCallback(() => {
    setFiltersState("loading");
    getTrainerFiltersApi()
      .then((res) => {
        setCourses(res.courses);
        setBatches(res.batches);
        // Every assigned batch is listed (ended and completed ones included, so history stays reachable). Nothing is
        // pre-selected: institution, course and batch all start on "All" and the trainer narrows down from there.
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
    // Holidays are secondary: if they cannot be loaded the sessions still show.
    Promise.all([
      getCalendarSessionsApi({ startDate: range.start, endDate: range.end }),
      getHolidaysApi({ startDate: range.start, endDate: range.end }).catch((): Holiday[] => []),
    ])
      .then(([items, holidays]) => {
        if (id !== requestId.current) return;
        const entry = { start: range.start, end: range.end, items, holidays };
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

  const batchCourse = useMemo(() => new Map(batches.map((b) => [b.id, String(b.courseId ?? "")])), [batches]);
  const holidaysByDate = useMemo(() => {
    const visible = (loaded?.holidays ?? []).filter(
      (h) =>
        h.holidayDate >= range.start &&
        h.holidayDate <= range.end &&
        (institutionId === ALL || h.institutionId === institutionId) &&
        (batchId === ALL || h.batchId === batchId) &&
        (courseId === ALL || batchCourse.get(h.batchId) === courseId)
    );
    return groupHolidays(visible);
  }, [loaded, range.start, range.end, institutionId, batchId, courseId, batchCourse]);
  const dayHolidays = holidaysByDate.get(selected) ?? [];

  const removeHoliday = async (g: HolidayGroup) => {
    const target = g.items.find((i) => i.canDelete);
    if (!target) return;
    const esc = (v: string) => v.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
    const manageable = g.items.filter((i) => i.canDelete).length;
    const result = await fireThemeAlert({
      title: "Remove this holiday?",
      html: `<div style="text-align:left"><p style="margin:0 0 8px">Sessions and attendance will be allowed again on that day.</p><p style="margin:0"><strong style="color:#142B49">${esc(g.title)}</strong><br/>${manageable} ${manageable === 1 ? "batch" : "batches"}</p></div>`,
      showCancelButton: true,
      confirmButtonText: "Remove holiday",
      cancelButtonText: "Keep it",
      reverseButtons: true,
      focusCancel: true,
      width: 440,
    });
    if (!result.isConfirmed) return;
    try {
      await deleteHolidayApi(target.id, "GROUP");
      emitDataChanged("/attendance/calendar");
      toast.success("Holiday removed.");
    } catch (cause) {
      toast.error(apiErrorMessage(cause, "Unable to remove this holiday."));
    }
  };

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
  const selectedDayTitle = format(selectedDate, "d MMMM");
  const canCreateOnSelected = selected >= today;
  const motionClass = motion === "next" ? "cal-next" : motion === "prev" ? "cal-prev" : motion === "fade" ? "cal-fade" : "";

  const selectClass = "h-9 rounded-[6px] text-[14px]";

  const selectDay = (ymd: string, focusPanel = false) => {
    setSelected(ymd);
    if (focusPanel && typeof window !== "undefined" && window.innerWidth < 1024) {
      window.requestAnimationFrame(() => {
        panelRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      });
    }
  };

  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      <PageHeader
        title="Calendar"
        subtitle="Manage your teaching schedule and batch sessions."
        action={
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              onClick={() => setHolidayOpen(true)}
              className="gap-1.5 px-4 active:translate-y-px motion-reduce:active:translate-y-0"
            >
              <CalendarOff className="h-4 w-4" aria-hidden="true" /> Holiday
            </Button>
            <Button asChild className="gap-1.5 px-4 active:translate-y-px motion-reduce:active:translate-y-0">
              <Link href={createPath(canCreateOnSelected ? selected : undefined)}>
                <Plus className="h-4 w-4" aria-hidden="true" /> Create session
              </Link>
            </Button>
          </div>
        }
      />

      {/* One workspace: filters + calendar grid + right day panel */}
      <div className="form-enter min-w-0 overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white">
        {/* Filters: Institution -> Course -> Batch */}
        <div className="border-b border-[#E5E7EB] px-4 py-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="w-full min-w-0 sm:w-[200px] sm:min-w-[160px] sm:max-w-[260px]" title={institutionOptions.find((o) => o.value === institutionId)?.label}>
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
            <div className="w-full min-w-0 sm:w-[200px] sm:min-w-[160px] sm:max-w-[260px]" title={courseOptions.find((o) => o.value === courseId)?.label}>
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
            <div className="w-full min-w-0 sm:w-[200px] sm:min-w-[160px] sm:max-w-[260px]" title={batchOptions.find((o) => o.value === batchId)?.label}>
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
            <ul aria-label="Legend" className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[#64748B] max-lg:hidden">
              <li className="flex items-center gap-1.5">
                <span aria-hidden="true" className="h-2.5 w-2.5 rounded-[3px] bg-[#3B82F6]" /> Your sessions
              </li>
              <li className="flex items-center gap-1.5">
                <span aria-hidden="true" className={cn("h-2.5 w-2.5 rounded-[3px]", ADMIN_STYLES.bar)} /> Scheduled by admin
              </li>
              <li className="flex items-center gap-1.5">
                <span aria-hidden="true" className="h-2.5 w-2.5 rounded-[3px] bg-[#F59E0B]" /> Holiday
              </li>
            </ul>
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="form-reveal rounded-[4px] px-2 py-1 text-[13px] font-medium text-[#64748B] transition-colors hover:text-[#142B49] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
              >
                Clear filters
              </button>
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

        <div className="grid grid-cols-1 items-stretch lg:grid-cols-[minmax(0,1fr)_minmax(260px,26%)]">
          {/* ---- Calendar ---- */}
          <section aria-label="Calendar" className="min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#E5E7EB] px-4 py-3">
              <div className="flex min-w-0 flex-wrap items-center gap-2.5 max-md:w-full">
                <h2 className="min-w-0 text-2xl font-semibold leading-8 tracking-tight text-[#142B49] max-md:w-full" aria-live="polite">
                  {rangeLabel}
                </h2>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => step(-1)}
                    aria-label={view === "month" ? "Previous month" : "Previous week"}
                    className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-[#E5E7EB] bg-white text-[#64748B] transition-[background-color,color,transform] duration-150 hover:bg-[#F8FAFC] hover:text-[#142B49] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] active:scale-[0.96] motion-reduce:transition-none motion-reduce:active:scale-100"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => step(1)}
                    aria-label={view === "month" ? "Next month" : "Next week"}
                    className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-[#E5E7EB] bg-white text-[#64748B] transition-[background-color,color,transform] duration-150 hover:bg-[#F8FAFC] hover:text-[#142B49] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] active:scale-[0.96] motion-reduce:transition-none motion-reduce:active:scale-100"
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={goToday}
                    className="ml-1 h-8 px-3 text-[13px] font-medium text-[#142B49] active:translate-y-px motion-reduce:active:translate-y-0"
                  >
                    Today
                  </Button>
                </div>
                <div
                  role="group"
                  aria-label="Calendar view"
                  className="relative ml-auto inline-flex h-8 rounded-[6px] border border-[#E5E7EB] bg-[#F1F5F9] p-0.5 md:hidden"
                >
                  <span
                    aria-hidden="true"
                    className="absolute left-0.5 top-0.5 h-[26px] w-[64px] rounded-[4px] bg-white shadow-xs transition-transform duration-150 ease-out motion-reduce:transition-none"
                    style={{ transform: `translateX(${view === "month" ? 0 : 64}px)` }}
                  />
                  {(["month", "week"] as const).map((v) => (
                    <button
                      key={v}
                      type="button"
                      aria-pressed={view === v}
                      onClick={() => switchView(v)}
                      className={cn(
                        "relative z-10 w-[64px] rounded-[4px] text-[13px] font-medium capitalize transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] motion-reduce:transition-none",
                        view === v ? "text-[#B45339]" : "text-[#64748B] hover:text-[#142B49]"
                      )}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>

              <div
                role="group"
                aria-label="Calendar view"
                className="relative hidden h-8 rounded-[6px] border border-[#E5E7EB] bg-[#F1F5F9] p-0.5 md:inline-flex"
              >
                <span
                  aria-hidden="true"
                  className="absolute left-0.5 top-0.5 h-[26px] w-[68px] rounded-[4px] bg-white shadow-xs transition-transform duration-150 ease-out motion-reduce:transition-none"
                  style={{ transform: `translateX(${view === "month" ? 0 : 68}px)` }}
                />
                {(["month", "week"] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={view === v}
                    onClick={() => switchView(v)}
                    className={cn(
                      "relative z-10 w-[68px] rounded-[4px] text-[13px] font-medium capitalize transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] motion-reduce:transition-none",
                      view === v ? "text-[#B45339]" : "text-[#64748B] hover:text-[#142B49]"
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
                        {WEEKDAYS.map((d) => (
                          <div
                            key={d}
                            role="columnheader"
                            className="px-1.5 py-2 text-center text-[11px] font-semibold uppercase tracking-wider text-[#64748B]"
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
                            holidays={holidaysByDate.get(toYmd(day)) ?? []}
                            inMonth={day.getMonth() === anchor.getMonth()}
                            isToday={toYmd(day) === today}
                            isSelected={toYmd(day) === selected}
                            canCreate={toYmd(day) >= today}
                            lastRow={i >= range.days.length - 7}
                            onSelect={() => selectDay(toYmd(day), true)}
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
                      holidaysByDate={holidaysByDate}
                      today={today}
                      selected={selected}
                      onSelect={(ymd) => selectDay(ymd, true)}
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

          {/* ---- Right day panel ---- */}
          <section
            ref={panelRef}
            aria-label="Daily schedule"
            className="relative min-w-0 border-t border-[#E5E7EB] bg-white lg:min-h-[480px] lg:border-l lg:border-t-0"
          >
            {/* On wide screens the panel is exactly as tall as the calendar beside it and its list scrolls inside, so many sessions never stretch the page. */}
            <div className="flex min-h-0 flex-col lg:absolute lg:inset-0">
            <div className="shrink-0 border-b border-[#E5E7EB] px-4 py-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#B45339]">{selectedWeekday}</p>
              <h2 className="mt-0.5 break-words text-xl font-semibold leading-7 text-[#142B49]">{selectedDayTitle}</h2>
              <p className="mt-0.5 text-[13px] text-[#64748B]" aria-live="polite">
                {loading
                  ? "Loading…"
                  : `${daySessions.length} scheduled ${daySessions.length === 1 ? "session" : "sessions"}${dayHolidays.length > 0 ? " · Holiday" : ""}`}
              </p>
            </div>

            <div key={selected} className="form-reveal min-h-0 flex-1 p-4 lg:overflow-y-auto [scrollbar-width:thin]">
              {loading && !loaded ? (
                <div className="space-y-2.5" aria-busy="true">
                  {[1, 2].map((i) => (
                    <Skeleton key={i} className="h-[112px] w-full rounded-xl" />
                  ))}
                </div>
              ) : error ? (
                <p className="py-6 text-center text-[13px] text-[#64748B]">The schedule couldn’t be loaded.</p>
              ) : daySessions.length === 0 && dayHolidays.length === 0 ? (
                <div className="py-4">
                  <p className="text-[13px] text-[#64748B]">
                    {dayTotal > 0 ? "No matching sessions" : "No sessions"}
                  </p>
                  {canCreateOnSelected && (
                    <Link
                      href={createPath(selected)}
                      className="mt-1.5 inline-block text-[13px] font-medium text-[#B45339] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
                    >
                      Create session
                    </Link>
                  )}
                </div>
              ) : (
                <>
                {dayHolidays.length > 0 && (
                  <ul className="mb-4 space-y-3" aria-label="Holidays">
                    {dayHolidays.map((g) => (
                      <HolidayCard key={g.key} g={g} onRemove={() => void removeHoliday(g)} />
                    ))}
                  </ul>
                )}
                {daySessions.length === 0 && (
                  <p className="text-[13px] text-[#64748B]">{dayTotal > 0 ? "No matching sessions" : "No sessions on this day."}</p>
                )}
                <ul className="space-y-4">
                  {daySessions.map((s, i) => (
                    <AgendaItem
                      key={s.id}
                      s={s}
                      index={i}
                      onView={() => setDetailId(s.id)}
                    />
                  ))}
                </ul>
                </>
              )}
            </div>
            </div>
          </section>
        </div>
      </div>

      <SessionDetailDialog
        session={detail}
        onOpenChange={(open) => !open && setDetailId(null)}
        onCancel={(s) => void handleCancel(s)}
        onDelete={(s) => void handleDelete(s)}
      />

      <HolidayDialog
        open={holidayOpen}
        onOpenChange={setHolidayOpen}
        batches={batches}
        defaultDate={canCreateOnSelected ? selected : undefined}
        onCreated={refresh}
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
        "flex w-full min-w-0 flex-col rounded-[4px] border-l-[3px] px-1.5 py-1 text-left transition-[background-color,box-shadow] duration-150 hover:shadow-[0_1px_4px_rgba(20,43,73,0.08)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] motion-reduce:transition-none",
        eventClass(s)
      )}
    >
      <span className="block truncate text-[11px] leading-tight text-[#64748B] tabular-nums">
        {startLabel(s)}
      </span>
      <span className="flex min-w-0 items-center gap-1 text-xs font-semibold leading-tight">
        {isAdminSession(s) && <ShieldCheck className="h-3 w-3 shrink-0" aria-label="Scheduled by admin" />}
        <span className="truncate">{s.title}</span>
      </span>
    </button>
  );
}

function DayCell({
  day,
  sessions,
  holidays,
  inMonth,
  isToday,
  isSelected,
  canCreate,
  lastRow,
  onSelect,
  onOpen,
  onCreate,
}: {
  day: Date;
  sessions: CalendarSession[];
  holidays: HolidayGroup[];
  inMonth: boolean;
  isToday: boolean;
  isSelected: boolean;
  canCreate: boolean;
  lastRow: boolean;
  onSelect: () => void;
  onOpen: (s: CalendarSession) => void;
  onCreate: () => void;
}) {
  const hasHoliday = holidays.length > 0;
  const shown = sessions.slice(0, hasHoliday ? 1 : 2);
  const more = sessions.length - shown.length;
  return (
    <div
      role="gridcell"
      aria-selected={isSelected}
      onClick={onSelect}
      className={cn(
        "group relative flex min-h-[58px] min-w-0 cursor-pointer flex-col gap-1 border-b border-r border-[#E5E7EB] p-1.5 transition-colors duration-150 motion-reduce:transition-none md:min-h-[76px] [&:nth-child(7n)]:border-r-0",
        lastRow && "border-b-0",
        isToday
          ? "bg-[#FDF3F0]"
          : hasHoliday && inMonth
            ? "bg-[#FFFBEB] hover:bg-[#FEF3C7]/70"
            : !inMonth
            ? "bg-[#F8FAFC] hover:bg-[#F1F5F9]"
            : isSelected
              ? "bg-[#F8FAFC]/80 ring-1 ring-inset ring-[#DE896A]/45"
              : "bg-white hover:bg-[#F8FAFC]"
      )}
    >
      <div className="flex items-center justify-between gap-1">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelect();
          }}
          aria-label={`${format(day, "EEEE, d MMMM yyyy")}, ${sessions.length} ${sessions.length === 1 ? "session" : "sessions"}`}
          aria-current={isToday ? "date" : undefined}
          className={cn(
            "flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-[13px] tabular-nums transition-[background-color,color,box-shadow] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] motion-reduce:transition-none",
            isToday
              ? "bg-[#DE896A] font-semibold text-white"
              : isSelected
                ? "font-semibold text-[#8C4438]"
                : inMonth
                  ? "font-medium text-[#142B49]"
                  : "font-normal text-[#94A3B8]"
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
            className="flex h-6 w-6 items-center justify-center rounded-[5px] text-[#64748B] opacity-0 transition-opacity duration-150 hover:bg-white hover:text-[#B45339] focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] group-hover:opacity-100 [@media(hover:none)]:opacity-100 max-md:hidden"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Desktop >= md: 2-line tinted chips with 3px coloured left border */}
      <div className="hidden min-w-0 flex-col gap-1 md:flex">
        {holidays.slice(0, 1).map((g) => (
          <span
            key={g.key}
            title={`Holiday: ${g.title} (${g.items.length} ${g.items.length === 1 ? "batch" : "batches"})`}
            className="flex min-w-0 items-center gap-1 rounded-[4px] border-l-[3px] border-l-[#F59E0B] bg-[#FEF3C7] px-1.5 py-1 text-[11px] font-semibold leading-tight text-[#92400E]"
          >
            <CalendarOff className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="truncate">{g.title}</span>
          </span>
        ))}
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
            className="w-fit rounded-[4px] px-1 text-left text-[11px] font-medium text-[#64748B] hover:text-[#142B49] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
          >
            +{more} more
          </button>
        )}
      </div>

      {/* Mobile < md: coloured dot + time only */}
      {(sessions.length > 0 || hasHoliday) && (
        <div className="flex min-w-0 flex-col gap-0.5 md:hidden" aria-hidden="true">
          {hasHoliday && (
            <span className="flex min-w-0 items-center gap-1 text-[10px] font-medium leading-tight text-[#92400E]">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#F59E0B]" />
              <span className="truncate">Holiday</span>
            </span>
          )}
          {shown.map((s) => (
            <span key={s.id} className="flex min-w-0 items-center gap-1 text-[10px] leading-tight text-[#475569]">
              <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", barClass(s))} />
              <span className="truncate tabular-nums">{startLabel(s)}</span>
            </span>
          ))}
          {more > 0 && <span className="text-[10px] font-medium text-[#64748B]">+{more} more</span>}
        </div>
      )}
    </div>
  );
}

/** Timeline agenda item matching the right day panel: vertical grey rail + dot + time range + white card. */
function AgendaItem({ s, index, onView }: { s: CalendarSession; index: number; onView: () => void }) {
  const phase = PHASE_STYLES[s.phase];
  const admin = isAdminSession(s);
  return (
    <li
      style={{ animationDelay: `${Math.min(index, 6) * 30}ms` }}
      className="form-reveal relative pl-5"
    >
      <span
        aria-hidden="true"
        className="absolute left-[4.5px] top-3 bottom-0 w-px bg-[#E2E8F0]"
      />
      <span
        aria-hidden="true"
        className={cn("absolute left-0 top-1.5 h-2.5 w-2.5 rounded-full", admin ? ADMIN_STYLES.bar : "bg-[#94A3B8]")}
      />
      <p className="text-xs font-normal leading-4 tabular-nums text-[#64748B]">
        {timeRange(s)}
      </p>
      <div
        className={cn(
          "mt-2 rounded-xl border p-3.5 transition-shadow duration-150 hover:shadow-[0_2px_8px_rgba(20,43,73,0.06)] motion-reduce:transition-none",
          admin ? cn(ADMIN_STYLES.card, "border-l-[3px] border-l-[#7C3AED]") : "border-[#E5E7EB] bg-white"
        )}
      >
        <h3 className="break-words text-[15px] font-semibold leading-5 text-[#142B49]">
          {s.title}
        </h3>
        <div className="mt-1.5">
          <span
            className={cn(
              "inline-flex items-center rounded-[5px] border px-2 py-0.5 text-[11px] font-medium",
              phase.badge
            )}
          >
            {phase.label}
          </span>
          {s.source !== "SELF" && (
            <span
              className={cn(
                "ml-1.5 inline-flex items-center gap-1 rounded-[5px] border px-2 py-0.5 text-[11px] font-medium",
                admin ? ADMIN_STYLES.badge : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]"
              )}
            >
              {s.source === "ADMIN" && <ShieldCheck className="h-3 w-3" aria-hidden="true" />}
              {s.source === "ADMIN" ? "Admin" : s.createdByName || "Trainer"}
            </span>
          )}
        </div>
        <p className="mt-2 break-words text-[13px] text-[#64748B]">
          {s.courseName} · {s.batchName}
        </p>
        <div className="my-2.5 border-t border-[#E5E7EB]/80" />
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onView}
            className="text-[13px] font-medium text-[#B45339] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
          >
            View details
          </button>
          {s.canEdit && (
            <Link
              href={editPath(s.id)}
              className="text-[13px] font-medium text-[#64748B] transition-colors hover:text-[#142B49] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
            >
              Edit
            </Link>
          )}
        </div>
      </div>
    </li>
  );
}

/** A holiday on the selected day: set by the trainer (removable) or by an administrator (read-only). */
function HolidayCard({ g, onRemove }: { g: HolidayGroup; onRemove: () => void }) {
  const names = g.items.map((i) => `${i.institutionName} · ${i.batchName}`);
  const shown = names.slice(0, 2);
  const rest = names.length - shown.length;
  return (
    <li className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3.5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] bg-[#FEF3C7] text-[#B45309]">
            <CalendarOff className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h3 className="break-words text-[15px] font-semibold leading-5 text-[#78350F]">{g.title}</h3>
            <p className="mt-0.5 text-[12px] font-medium text-[#B45309]">
              Holiday · {g.byOthers ? "Set by admin" : "Set by you"}
            </p>
          </div>
        </div>
        {g.canDelete && (
          <button
            type="button"
            onClick={onRemove}
            aria-label={`Remove holiday ${g.title}`}
            title="Remove holiday"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] text-[#B45309] transition-colors hover:bg-[#FEF3C7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
      <p className="mt-2 break-words text-[12.5px] text-[#92400E]/90">
        {shown.join(", ")}
        {rest > 0 ? ` +${rest} more` : ""}
      </p>
    </li>
  );
}
