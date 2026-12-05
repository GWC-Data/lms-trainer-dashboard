"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  AlertCircle,
  BookOpen,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  RefreshCw,
  Users,
  Video,
} from "lucide-react";
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { PageHeader } from "@/components/layouts/PageHeader";
import { DropdownSelect } from "@/components/ui/Select";
import { getTrainerScheduleApi } from "@/services/api/trainerCalendarApi";
import { getTrainerFiltersApi } from "@/services/api/trainerCoursesApi";
import { SessionDetailModal } from "@/components/trainer/calendar/SessionDetailModal";
import type { TrainerScheduleItem } from "@/services/types/trainerCalendar.types";
import type {
  BatchFilterItem,
  CourseFilterItem,
} from "@/services/types/trainerCourses.types";
import { cleanDisplayString } from "@/lib/utils";

const ALL = "all";

const WEEKDAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

export default function TrainerCalendarPage() {
  // Date state
  const [currentMonth, setCurrentMonth] = useState<Date>(new Date());
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());

  // Filter state
  const [selectedCourseId, setSelectedCourseId] = useState<string>(ALL);
  const [selectedBatchId, setSelectedBatchId] = useState<string>(ALL);

  // Data state
  const [batches, setBatches] = useState<BatchFilterItem[]>([]);
  const [courses, setCourses] = useState<CourseFilterItem[]>([]);
  const [loadingSelectors, setLoadingSelectors] = useState(true);

  const [scheduleItems, setScheduleItems] = useState<TrainerScheduleItem[]>([]);
  const [loadingSchedule, setLoadingSchedule] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modal state
  const [selectedSession, setSelectedSession] = useState<TrainerScheduleItem | null>(null);
  const [filterError, setFilterError] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // 1. Load batches & courses for filtering
  const loadFilters = useCallback(async () => {
    try {
      setLoadingSelectors(true);
      setFilterError(null);
      const res = await getTrainerFiltersApi();
      setBatches(res.batches || []);
      setCourses(res.courses || []);
    } catch {
      setFilterError("Unable to load batch and course filters.");
    } finally {
      setLoadingSelectors(false);
    }
  }, []);

  useEffect(() => {
    loadFilters();
  }, [loadFilters]);

  // 2. Load schedule for the current month interval
  const scheduleRequest = useRef(0);
  const loadSchedule = useCallback(async () => {
    const requestId = ++scheduleRequest.current;
    try {
      setLoadingSchedule(true);
      setError(null);
      const start = format(startOfMonth(currentMonth), "yyyy-MM-dd");
      const end = format(endOfMonth(currentMonth), "yyyy-MM-dd");

      const items = await getTrainerScheduleApi({
        startDate: start,
        endDate: end,
        batchId: selectedBatchId !== ALL ? selectedBatchId : undefined,
        courseId: selectedCourseId !== ALL ? selectedCourseId : undefined,
      });

      if (requestId !== scheduleRequest.current) return;
      setScheduleItems(items);
    } catch (err: unknown) {
      if (requestId !== scheduleRequest.current) return;
      console.error("Failed to fetch trainer schedule:", err);
      const apiErr = err as { response?: { data?: { message?: string } }; message?: string };
      setError(apiErr?.response?.data?.message || apiErr?.message || "Failed to load schedule.");
    } finally {
      if (requestId === scheduleRequest.current) setLoadingSchedule(false);
    }
  }, [currentMonth, selectedBatchId, selectedCourseId]);

  useEffect(() => {
    loadSchedule();
  }, [loadSchedule]);

  // Dependent batches when course is selected
  const visibleBatches = useMemo(() => {
    if (selectedCourseId === ALL) return batches;
    return batches.filter((b) => String(b.courseId ?? "") === selectedCourseId);
  }, [batches, selectedCourseId]);

  const handleCourseChange = (val: string) => {
    setSelectedCourseId(val);
    if (
      val !== ALL &&
      selectedBatchId !== ALL &&
      !batches.some((b) => b.id === selectedBatchId && String(b.courseId ?? "") === val)
    ) {
      setSelectedBatchId(ALL);
    }
  };

  // Calendar day calculation (grid spanning Sunday to Saturday)
  const calendarDays = useMemo(() => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(monthStart);
    const startDate = startOfWeek(monthStart, { weekStartsOn: 0 });
    const endDate = endOfWeek(monthEnd, { weekStartsOn: 0 });

    return eachDayOfInterval({ start: startDate, end: endDate });
  }, [currentMonth]);

  // Index events by "yyyy-MM-dd"
  const eventsByDate = useMemo(() => {
    const map = new Map<string, TrainerScheduleItem[]>();
    scheduleItems.forEach((item) => {
      if (!item.date) return;
      const key = item.date.substring(0, 10);
      const list = map.get(key) || [];
      list.push(item);
      map.set(key, list);
    });
    return map;
  }, [scheduleItems]);

  // Chronologically sorted sessions on currently selected day
  const selectedDateKey = format(selectedDate, "yyyy-MM-dd");
  const sessionsOnSelectedDay = useMemo(() => {
    const dayEvents = eventsByDate.get(selectedDateKey) || [];
    return [...dayEvents].sort((a, b) => (a.startTime || "").localeCompare(b.startTime || ""));
  }, [eventsByDate, selectedDateKey]);

  // Month navigation
  const handlePrevMonth = () => setCurrentMonth((prev) => subMonths(prev, 1));
  const handleNextMonth = () => setCurrentMonth((prev) => addMonths(prev, 1));
  const handleToday = () => {
    const now = new Date();
    setCurrentMonth(now);
    setSelectedDate(now);
  };

  const handleOpenDetail = (session: TrainerScheduleItem) => {
    setSelectedSession(session);
    setIsModalOpen(true);
  };

  const currentYear = new Date().getFullYear();
  const selectedDateHeading = format(
    selectedDate,
    selectedDate.getFullYear() !== currentYear ? "EEEE, d MMM yyyy" : "EEEE, d MMM"
  );

  const hasActiveFilters = selectedCourseId !== ALL || selectedBatchId !== ALL;

  return (
    <div className="flex flex-col gap-3 [@media(min-width:1024px)_and_(min-height:620px)]:absolute [@media(min-width:1024px)_and_(min-height:620px)]:inset-x-5 [@media(min-width:1024px)_and_(min-height:620px)]:top-3.5 [@media(min-width:1024px)_and_(min-height:620px)]:bottom-4 [@media(min-width:1024px)_and_(min-height:620px)]:mx-auto [@media(min-width:1024px)_and_(min-height:620px)]:max-w-[1760px]">
      {/* Page Header */}
      <PageHeader title="Calendar" className="shrink-0" />

      {/* Unified Filter & Quick-Action Toolbar */}
      <div className="shrink-0">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="w-full sm:w-[195px]">
              <DropdownSelect
                className="h-9 rounded-[6px]"
                aria-label="Filter by course"
                disabled={loadingSelectors}
                value={selectedCourseId}
                onValueChange={handleCourseChange}
                placeholder="All courses"
                options={[
                  { value: ALL, label: "All courses" },
                  ...courses.map((c) => ({
                    value: c.id,
                    label: cleanDisplayString(c.courseName || c.name || "Course"),
                  })),
                ]}
              />
            </div>

            <div className="w-full sm:w-[215px]">
              <DropdownSelect
                className="h-9 rounded-[6px]"
                aria-label="Filter by batch"
                disabled={loadingSelectors}
                value={selectedBatchId}
                onValueChange={(val) => setSelectedBatchId(val)}
                placeholder="All batches"
                options={[
                  { value: ALL, label: "All batches" },
                  ...visibleBatches.map((b) => ({
                    value: b.id,
                    label: cleanDisplayString(b.batchName || b.name || "Batch"),
                  })),
                ]}
              />
            </div>

            {hasActiveFilters && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSelectedCourseId(ALL);
                  setSelectedBatchId(ALL);
                }}
                className="h-9 rounded-[6px] px-2.5 text-[13px] font-medium text-[#64748B] hover:text-[#102747]"
              >
                Clear filters
              </Button>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5">
            <Button
              type="button"
              variant="outline"
              onClick={handleToday}
              className="h-9 rounded-[6px] px-3.5 text-[13px] font-medium"
            >
              Today
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={loadSchedule}
              disabled={loadingSchedule}
              className="h-9 gap-1.5 rounded-[6px] px-3.5 text-[13px] font-medium"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-[#64748B] ${
                  loadingSchedule ? "animate-spin motion-reduce:animate-none" : ""
                }`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </Button>
          </div>
        </div>

        {filterError && (
          <p role="alert" className="mt-2 flex items-center gap-2 text-xs text-destructive">
            <span>{filterError}</span>
            <button
              type="button"
              onClick={loadFilters}
              className="font-medium underline hover:text-[#DE896A]"
            >
              Retry
            </button>
          </p>
        )}
      </div>

      {/* Main 2-Column Workspace (~42% Calendar / ~58% Daily Agenda) */}
      <div className="grid grid-cols-1 items-stretch gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(320px,42fr)_minmax(0,58fr)] lg:grid-rows-[minmax(0,1fr)]">
        {/* Left Column: Compact Month Calendar */}
        <div className="flex min-w-0 flex-col overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white p-4 lg:min-h-0">
          {/* Month Heading + Navigation Controls */}
          <div className="mb-2.5 flex shrink-0 items-center justify-between gap-2">
            <h2 className="text-[16px] font-semibold leading-[22px] text-[#102747]">
              {format(currentMonth, "MMMM yyyy")}
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handlePrevMonth}
                className="flex h-[30px] w-[30px] cursor-pointer items-center justify-center rounded-[6px] border border-[#E5E7EB] bg-white text-[#64748B] transition-colors duration-150 hover:bg-[#FDF3F0] hover:text-[#DE896A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] motion-reduce:transition-none"
                aria-label="Previous month"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleNextMonth}
                className="flex h-[30px] w-[30px] cursor-pointer items-center justify-center rounded-[6px] border border-[#E5E7EB] bg-white text-[#64748B] transition-colors duration-150 hover:bg-[#FDF3F0] hover:text-[#DE896A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] motion-reduce:transition-none"
                aria-label="Next month"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Weekday Labels */}
          <div className="mb-1 grid shrink-0 grid-cols-7 text-center">
            {WEEKDAYS.map((d) => (
              <div
                key={d}
                className="py-1 text-[11px] font-medium tracking-wide text-[#64748B]"
              >
                {d}
              </div>
            ))}
          </div>

          {/* 7-Column Date Grid: compact consistent cell sizing without vertical stretching */}
          <div
            key={format(currentMonth, "yyyy-MM")}
            className="loader-fade-in grid min-h-0 flex-1 auto-rows-[minmax(40px,1fr)] grid-cols-7 text-center"
          >
            {calendarDays.map((day) => {
              const dayStr = format(day, "yyyy-MM-dd");
              const isSelected = isSameDay(day, selectedDate);
              const inCurrentMonth = isSameMonth(day, currentMonth);
              const dayToday = isToday(day);
              const eventCount = (eventsByDate.get(dayStr) || []).length;
              const hasEvents = eventCount > 0;

              return (
                <button
                  key={dayStr}
                  type="button"
                  onClick={() => setSelectedDate(day)}
                  aria-current={dayToday ? "date" : undefined}
                  aria-pressed={isSelected}
                  aria-label={`${format(day, "EEEE, MMMM d, yyyy")}${
                    hasEvents
                      ? `, ${eventCount} ${eventCount === 1 ? "session" : "sessions"}`
                      : ", no sessions"
                  }`}
                  className="group flex h-full w-full cursor-pointer items-center justify-center rounded-[6px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] focus-visible:ring-offset-1"
                >
                  <span
                    className={`flex h-9 w-9 flex-col items-center justify-center rounded-[6px] transition-[background-color,color,transform] duration-200 ease-out active:scale-95 motion-reduce:transition-none ${
                      isSelected
                        ? "bg-[#DE896A] text-white"
                        : dayToday
                        ? "bg-[#FDF3F0] text-[#8C4438] ring-1 ring-inset ring-[#DE896A]/45 group-hover:bg-[#FAE1D9]"
                        : inCurrentMonth
                        ? "text-[#102747] group-hover:bg-[#FDF3F0] group-hover:text-[#DE896A]"
                        : "text-[#94A3B8] group-hover:bg-[#F1F5F9]"
                    }`}
                  >
                    <span
                      className={`text-[13px] leading-none tabular-nums ${
                        isSelected || dayToday || inCurrentMonth ? "font-medium" : "font-normal"
                      }`}
                    >
                      {format(day, "d")}
                    </span>
                    <span
                      aria-hidden="true"
                      className={`mt-[3px] h-[5px] w-[5px] rounded-full ${
                        hasEvents ? (isSelected ? "bg-white" : "bg-[#DE896A]") : "bg-transparent"
                      }`}
                    />
                  </span>
                </button>
              );
            })}
          </div>

          {/* Accurate Compact Legend pinned at card bottom */}
          <div className="mt-3 flex shrink-0 flex-wrap items-center gap-4 border-t border-[#E5E7EB] pt-3 text-[12px] font-normal text-[#64748B]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-[3px] bg-[#DE896A]" aria-hidden="true" />
              Selected
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-[3px] bg-[#FDF3F0] ring-1 ring-[#DE896A]/50"
                aria-hidden="true"
              />
              Today
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-[5px] w-[5px] rounded-full bg-[#DE896A]" aria-hidden="true" />
              Has events
            </span>
          </div>
        </div>

        {/* Right Column: Daily Schedule Agenda */}
        <div className="flex min-h-[320px] min-w-0 flex-col overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white lg:min-h-0">
          {/* Selected Date Header (stays visible while the list scrolls) */}
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#E5E7EB] px-4 py-3">
            <div className="min-w-0">
              <h2 className="truncate text-[16px] font-semibold leading-[22px] text-[#102747]">
                {selectedDateHeading}
              </h2>
              <p className="mt-0.5 text-[12px] font-normal text-[#64748B]">
                Daily schedule
              </p>
            </div>
            {!loadingSchedule && !error && (
              <Badge tone="neutral" className="h-5 shrink-0 rounded-[6px] px-2 text-[12px] font-medium tabular-nums">
                {sessionsOnSelectedDay.length}{" "}
                {sessionsOnSelectedDay.length === 1 ? "event" : "events"}
              </Badge>
            )}
          </div>

          {/* Schedule Content (independently scrollable) */}
          <div
            key={`${selectedDateKey}-${loadingSchedule ? "l" : "d"}`}
            className="loader-fade-in flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-3"
          >
            {loadingSchedule ? (
              <div className="space-y-3 py-1" aria-busy="true">
                {[1, 2].map((i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between gap-4 rounded-[6px] border border-[#F1F5F9] p-3"
                  >
                    <Skeleton className="h-5 w-24 shrink-0" />
                    <div className="flex-1 space-y-1.5">
                      <Skeleton className="h-4 w-2/3" />
                      <Skeleton className="h-3.5 w-1/2" />
                    </div>
                    <Skeleton className="h-8 w-20 shrink-0 rounded-[6px]" />
                  </div>
                ))}
              </div>
            ) : error ? (
              <div
                role="alert"
                className="flex flex-1 flex-col items-center justify-center py-6 text-center"
              >
                <AlertCircle className="mb-2 h-6 w-6 text-destructive" aria-hidden="true" />
                <p className="text-[13px] font-medium text-destructive">{error}</p>
                <Button variant="outline" size="sm" onClick={loadSchedule} className="mt-3">
                  Retry
                </Button>
              </div>
            ) : sessionsOnSelectedDay.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center py-6 text-center">
                <span className="mb-3 flex h-10 w-10 items-center justify-center rounded-[8px] bg-[#FDF3F0] text-[#DE896A]">
                  <CalendarIcon className="h-5 w-5 stroke-[1.75]" aria-hidden="true" />
                </span>
                <h3 className="text-[14px] font-semibold leading-[20px] text-[#102747]">
                  Your schedule is clear
                </h3>
                <p className="mt-1 text-[12.5px] font-normal text-[#64748B]">
                  No sessions or events scheduled for this date.
                </p>
              </div>
            ) : (
              <ul className="-mx-2 divide-y divide-[#F1F5F9]" aria-label="Daily schedule">
                {sessionsOnSelectedDay.map((session, idx) => {
                  const typeKey = String(session.type || "class").toUpperCase();
                  const isHoliday = typeKey === "HOLIDAY";
                  const isExam = typeKey === "EXAM";
                  const statusKey = String(session.status || "").toUpperCase();
                  const accentBarClass = isHoliday
                    ? "bg-amber-500"
                    : isExam
                    ? "bg-rose-500"
                    : "bg-[#DE896A]";
                  const typeLabel = isHoliday
                    ? "Holiday"
                    : isExam
                    ? "Exam"
                    : session.type && typeKey !== "CLASS"
                    ? session.type
                    : "Session";

                  return (
                    <li
                      key={session.id || `${session.batchId || "nobatch"}_${session.date}_${idx}`}
                      className="flex flex-col gap-3 rounded-[6px] px-2 py-2.5 transition-colors duration-150 hover:bg-[#FDF3F0] motion-reduce:transition-none sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 flex-1 items-stretch gap-3">
                        <span
                          className={`w-1 shrink-0 rounded-full ${accentBarClass}`}
                          aria-hidden="true"
                        />

                        {/* Time Column */}
                        <div className="w-[108px] shrink-0 py-0.5">
                          <div className="flex items-center gap-1.5 text-[13px] font-medium text-[#102747] tabular-nums">
                            <Clock className="h-3.5 w-3.5 shrink-0 text-[#64748B]" aria-hidden="true" />
                            <span>{session.startTime || "Flexible"}</span>
                          </div>
                          {session.endTime && (
                            <p className="pl-5 text-[12px] font-normal text-[#64748B] tabular-nums">
                              to {session.endTime}
                            </p>
                          )}
                        </div>

                        {/* Event Details */}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="break-words text-[13px] font-medium leading-[20px] text-[#102747]">
                              {session.title}
                            </h3>
                            <Badge
                              tone={isHoliday ? "amber" : isExam ? "red" : "orange"}
                              className="h-[20px] rounded-[6px] px-1.5 text-[11px] font-medium leading-none"
                            >
                              {typeLabel}
                            </Badge>
                            {session.status && (
                              <Badge
                                tone={
                                  statusKey === "OPEN" || statusKey === "SCHEDULED"
                                    ? "green"
                                    : "neutral"
                                }
                                className="h-[20px] rounded-[6px] px-1.5 text-[11px] font-medium capitalize leading-none"
                              >
                                {session.status.toLowerCase()}
                              </Badge>
                            )}
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] font-normal text-[#64748B]">
                            {session.courseName && (
                              <span className="inline-flex min-w-0 items-center gap-1">
                                <BookOpen className="h-3 w-3 shrink-0" aria-hidden="true" />
                                <span className="truncate">{session.courseName}</span>
                              </span>
                            )}
                            <span className="inline-flex min-w-0 items-center gap-1">
                              <Users className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span className="truncate">{session.batchName || "Assigned cohort"}</span>
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex shrink-0 items-center gap-2 pl-4 sm:pl-0">
                        {session.meetingLink && (
                          <Button asChild size="sm" className="h-8 gap-1.5 px-2.5 text-[12.5px]">
                            <a
                              href={session.meetingLink}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              <Video className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Join</span>
                            </a>
                          </Button>
                        )}
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleOpenDetail(session)}
                          className="h-8 px-2.5 text-[12.5px] font-medium"
                        >
                          Details
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* Session Details Modal */}
      <SessionDetailModal
        open={isModalOpen}
        onOpenChange={setIsModalOpen}
        session={selectedSession}
      />
    </div>
  );
}
