"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Video,
  ExternalLink,
  BookOpen,
  Users,
  Sparkles,
  Info,
  RefreshCw,
  AlertCircle,
  Eye,
  CheckCircle2,
} from "lucide-react";
import {
  format,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  isSameMonth,
  isSameDay,
  addMonths,
  subMonths,
  isToday,
} from "date-fns";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/layouts/PageHeader";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/Select";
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

export default function TrainerCalendarPage() {
  // Date state
  const [currentMonth, setCurrentMonth] = useState<Date>(new Date());
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());

  // Filter state
  const [selectedBatchId, setSelectedBatchId] = useState<string>(ALL);
  const [selectedCourseId, setSelectedCourseId] = useState<string>(ALL);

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

  // Sessions on currently selected day
  const selectedDateKey = format(selectedDate, "yyyy-MM-dd");
  const sessionsOnSelectedDay = useMemo(() => {
    return eventsByDate.get(selectedDateKey) || [];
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

  return (
    <div className="space-y-6 pb-6">
      {/* Page Header */}
      <PageHeader
        title="Instructional Calendar"
        subtitle="Scheduled class sessions, batch milestones, and holiday timetable across assigned cohorts."
        action={
          <div className="flex items-center gap-2.5">
            <Button
              variant="outline"
              size="sm"
              onClick={handleToday}
              className="h-10 rounded-xl border-[#F3E3D9] bg-white px-4 text-xs font-semibold text-[#102747] shadow-[0_2px_8px_rgba(31,41,55,0.04)] hover:bg-[#FFF0E6] hover:text-[#FF6500] hover:border-[#FF6500]/40 transition-colors"
            >
              Today
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={loadSchedule}
              disabled={loadingSchedule}
              className="h-10 rounded-xl border-[#F3E3D9] bg-white px-4 text-xs font-semibold text-[#102747] shadow-[0_2px_8px_rgba(31,41,55,0.04)] hover:bg-[#FFF0E6] hover:text-[#FF6500] hover:border-[#FF6500]/40 transition-colors gap-1.5"
            >
              <RefreshCw className={`size-3.5 text-[#FF6500] ${loadingSchedule ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </Button>
          </div>
        }
      />

      {/* Filter Toolbar */}
      <div className="rounded-2xl border border-[#F3E3D9] bg-white p-4 sm:p-5 shadow-[0_4px_16px_rgba(30,41,59,0.07)] hover:shadow-[0_6px_20px_rgba(30,41,59,0.10)] transition-shadow duration-200">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-lg bg-[#FFF0E6] text-[#FF6500]">
              <CalendarIcon className="size-4" />
            </span>
            <span className="text-sm font-semibold text-[#102747]">
              Scope &amp; Timetable Filters
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Batch Filter */}
            <div className="w-full sm:w-52">
              <Select
                value={selectedBatchId}
                onValueChange={(val) => setSelectedBatchId(val)}
                disabled={loadingSelectors}
              >
                <SelectTrigger className="h-10 rounded-xl border-[#F3E3D9] bg-white text-xs font-semibold text-[#102747] shadow-xs hover:border-[#FF6500]/60 focus:border-[#FF6500] focus:ring-2 focus:ring-[#FF6500]/15">
                  <SelectValue placeholder="All Batches" />
                </SelectTrigger>
                <SelectContent className="w-full min-w-[220px]">
                  <SelectItem value={ALL}>All Cohorts / Batches ({batches.length})</SelectItem>
                  {batches.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {cleanDisplayString(b.batchName || b.name || "Batch")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Course Filter */}
            <div className="w-full sm:w-60">
              <Select
                value={selectedCourseId}
                onValueChange={(val) => setSelectedCourseId(val)}
                disabled={loadingSelectors}
              >
                <SelectTrigger className="h-10 rounded-xl border-[#F3E3D9] bg-white text-xs font-semibold text-[#102747] shadow-xs hover:border-[#FF6500]/60 focus:border-[#FF6500] focus:ring-2 focus:ring-[#FF6500]/15">
                  <SelectValue placeholder="All Courses" />
                </SelectTrigger>
                <SelectContent className="w-full min-w-[240px]">
                  <SelectItem value={ALL}>All Courses ({courses.length})</SelectItem>
                  {courses.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {cleanDisplayString(c.courseName || c.name || "Course")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
        {filterError && (
          <p role="alert" className="mt-2.5 flex items-center gap-2 text-xs text-destructive">
            <span>{filterError}</span>
            <button type="button" onClick={loadFilters} className="font-semibold underline hover:text-[#FF6500]">
              Retry
            </button>
          </p>
        )}
      </div>

      {/* Main 2-Column Responsive Calendar Layout (40% Calendar / 60% Schedule Overview) */}
      <div className="grid grid-cols-1 lg:grid-cols-10 gap-6 items-stretch">
        {/* Left Column: Month Picker & Day Grid */}
        <div className="lg:col-span-4 rounded-2xl border border-[#F3E3D9] bg-white p-5 sm:p-6 shadow-[0_4px_16px_rgba(30,41,59,0.07)] hover:shadow-[0_6px_20px_rgba(30,41,59,0.10)] transition-shadow duration-200 flex flex-col">
          {/* Header with Icon and Select Date */}
          <div className="flex items-center gap-2 text-xs font-semibold text-[#64748B] mb-4">
            <CalendarIcon className="size-4 text-[#FF6500]" />
            <span>Select Date</span>
          </div>

          {/* Month Navigation Row */}
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-lg font-bold text-[#102747]">
              {format(currentMonth, "MMMM yyyy")}
            </h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handlePrevMonth}
                className="flex size-8 items-center justify-center rounded-lg border border-transparent text-[#64748B] hover:bg-[#FFF0E6] hover:text-[#FF6500] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6500] transition-colors cursor-pointer"
                aria-label="Previous month"
              >
                <ChevronLeft className="size-4" />
              </button>
              <button
                type="button"
                onClick={handleNextMonth}
                className="flex size-8 items-center justify-center rounded-lg border border-transparent text-[#64748B] hover:bg-[#FFF2E9] hover:text-[#FF6500] transition-colors cursor-pointer"
                aria-label="Next month"
              >
                <ChevronRight className="size-4" />
              </button>
            </div>
          </div>

          {/* Weekday Names Header */}
          <div className="grid grid-cols-7 text-center mb-2">
            {["SU", "MO", "TU", "WE", "TH", "FR", "SA"].map((d) => (
              <div key={d} className="text-[11px] font-bold text-[#64748B] tracking-wider py-1.5">
                {d}
              </div>
            ))}
          </div>

          {/* Calendar Days Grid */}
          <div className="grid grid-cols-7 gap-y-2 text-center">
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
                  aria-label={`${format(day, "EEEE, MMMM d, yyyy")}${hasEvents ? `, ${eventCount} ${eventCount === 1 ? "session" : "sessions"}` : ", no sessions"}`}
                  className="relative flex flex-col items-center justify-center h-11 rounded-xl group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6500] focus-visible:ring-offset-1"
                >
                  <span
                    className={`size-9 flex items-center justify-center rounded-full text-xs font-semibold transition-colors ${
                      isSelected
                        ? "bg-[#FF6500] text-white font-bold shadow-[0_2px_8px_rgba(255,101,0,0.3)]"
                        : inCurrentMonth
                        ? dayToday
                          ? "bg-[#FFF0E6] text-[#FF6500] font-bold ring-1 ring-[#FF6500]/35"
                          : "text-[#102747] hover:bg-[#FFF0E6] hover:text-[#FF6500]"
                        : "text-[#94A3B8] hover:bg-[#FFF0E6]/50"
                    }`}
                  >
                    {format(day, "d")}
                  </span>

                  {/* Event indicator dot under dates with sessions */}
                  {hasEvents && (
                    <span className="size-1.5 bg-[#FF6500] rounded-full mt-0.5 mx-auto block" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Legend */}
          <div className="mt-auto pt-4 border-t border-[#F3DED1] flex items-center justify-around text-xs font-medium text-[#64748B]">
            <div className="flex items-center gap-2">
              <span className="size-2.5 rounded-full bg-[#F47B20]" />
              <span>Session / Event</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="size-2.5 rounded-full bg-[#FF6500]" />
              <span>Selected Day</span>
            </div>
          </div>
        </div>

        {/* Right Column: Sessions on Selected Date */}
        <div className="lg:col-span-6 rounded-2xl border border-[#F3DED1] bg-white p-5 sm:p-6 min-h-[460px] flex flex-col shadow-[0_4px_16px_rgba(31,41,55,0.06)] hover:shadow-[0_6px_20px_rgba(31,41,55,0.09)] transition-shadow duration-200">
          {/* Header: Date + Count Badge */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#F3DED1]">
            <div>
              <p className="text-xs font-semibold text-[#64748B]">
                Schedule Overview
              </p>
              <h2 className="text-lg font-bold text-[#102443] mt-0.5">
                {format(selectedDate, "EEEE, MMMM d, yyyy")}
              </h2>
            </div>
            <Badge
              variant="outline"
              className="rounded-xl border-[#F3DED1] bg-[#FFF2E9] px-3 py-1 text-xs font-semibold text-[#FF6500]"
            >
              {sessionsOnSelectedDay.length} {sessionsOnSelectedDay.length === 1 ? "Session" : "Sessions"}
            </Badge>
          </div>

          {/* Sessions List */}
          <div className="mt-4 flex-1 flex flex-col space-y-3">
            {loadingSchedule ? (
              <div className="space-y-3">
                {[1, 2].map((i) => (
                  <div key={i} className="h-28 rounded-2xl bg-[#FFF2E9]/50 animate-pulse border border-[#F3DED1]" />
                ))}
              </div>
            ) : error ? (
              <div className="flex-1 flex flex-col items-center justify-center rounded-2xl border border-rose-100 bg-rose-50/50 p-6 text-center">
                <AlertCircle className="size-6 text-rose-500 mx-auto" />
                <p className="text-xs font-semibold text-rose-700 mt-2">{error}</p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={loadSchedule}
                  className="mt-3 h-8 text-xs font-semibold rounded-lg"
                >
                  Retry
                </Button>
              </div>
            ) : sessionsOnSelectedDay.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#F3E3D9] bg-white p-8 sm:p-10 text-center">
                <div className="size-14 rounded-full bg-[#FFF0E6] flex items-center justify-center text-[#FF6500] mb-4">
                  <CalendarIcon className="size-6" />
                </div>
                <h3 className="text-base font-bold text-[#102747]">
                  No sessions scheduled for this date
                </h3>
                <p className="mt-1.5 text-xs text-[#64748B] max-w-sm leading-relaxed">
                  There are no active training classes, exams, or holiday events recorded on {format(selectedDate, "MMM d, yyyy")}.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleToday}
                  className="mt-5 h-9 rounded-xl border-[#F3E3D9] bg-[#FFF0E6] px-4 text-xs font-semibold text-[#FF6500] hover:bg-[#FF6500] hover:text-white hover:border-[#FF6500] transition-colors"
                >
                  Jump to Today
                </Button>
              </div>
            ) : (
              sessionsOnSelectedDay.map((session, idx) => {
                const isHoliday = String(session.type || "").toUpperCase() === "HOLIDAY";
                const isExam = String(session.type || "").toUpperCase() === "EXAM";

                return (
                  <Card
                    key={session.id || `${session.batchId || "nobatch"}_${session.date}_${idx}`}
                    className="p-4 rounded-2xl border-[#F3E3D9] bg-white hover:border-[#FF6500]/50 transition-all shadow-[0_2px_8px_rgba(30,41,59,0.05)]"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                      <div className="space-y-1.5 flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge
                            variant={
                              isHoliday
                                ? "warning"
                                : isExam
                                ? "destructive"
                                : "default"
                            }
                            className="text-[10px] font-bold"
                          >
                            {session.type || "Session"}
                          </Badge>
                          {session.status && (
                            <Badge variant="outline" className="text-[10px] font-semibold capitalize text-[#64748B] border-[#F3E3D9]">
                              {session.status}
                            </Badge>
                          )}
                          <div className="flex items-center gap-1 text-[11px] font-medium text-[#64748B]">
                            <Clock className="size-3 text-[#FF6500]" />
                            <span>
                              {session.startTime || "Flexible"}
                              {session.endTime ? ` - ${session.endTime}` : ""}
                            </span>
                          </div>
                        </div>

                        <h4 className="text-sm font-bold text-[#102747] truncate">
                          {session.title}
                        </h4>

                        <div className="flex flex-wrap items-center gap-3 text-xs text-[#64748B]">
                          <div className="flex items-center gap-1 truncate max-w-[200px]">
                            <Users className="size-3 text-[#64748B]" />
                            <span className="truncate">{session.batchName || "Assigned Cohort"}</span>
                          </div>
                          {session.courseName && (
                            <div className="flex items-center gap-1 truncate max-w-[200px]">
                              <BookOpen className="size-3 text-[#64748B]" />
                              <span className="truncate">{session.courseName}</span>
                            </div>
                          )}
                        </div>

                        {session.description && (
                          <p className="text-xs text-[#64748B] line-clamp-2 pt-0.5">
                            {session.description}
                          </p>
                        )}
                      </div>

                      <div className="flex sm:flex-col items-center gap-2 shrink-0">
                        {session.meetingLink && (
                          <Button
                            asChild
                            size="sm"
                            className="h-8 rounded-lg text-xs font-semibold gap-1.5"
                          >
                            <a
                              href={session.meetingLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center gap-1.5"
                            >
                              <Video className="size-3.5" />
                              <span>Join</span>
                            </a>
                          </Button>
                        )}
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleOpenDetail(session)}
                          className="h-8 rounded-lg border-[#F3E3D9] text-xs font-semibold text-[#102747] hover:bg-[#FFF0E6] hover:text-[#FF6500] gap-1"
                        >
                          <Eye className="size-3 text-[#64748B]" />
                          <span>Details</span>
                        </Button>
                      </div>
                    </div>
                  </Card>
                );
              })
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
