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
  const [isModalOpen, setIsModalOpen] = useState(false);

  // 1. Load batches & courses for filtering
  useEffect(() => {
    let mounted = true;
    async function loadFilters() {
      try {
        setLoadingSelectors(true);
        const res = await getTrainerFiltersApi();
        if (!mounted) return;
        setBatches(res.batches || []);
        setCourses(res.courses || []);
      } catch (err) {
        console.error("Failed to load calendar filters:", err);
      } finally {
        if (mounted) setLoadingSelectors(false);
      }
    }
    loadFilters();
    return () => {
      mounted = false;
    };
  }, []);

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
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1E293B] sm:text-page-title">
            Instructional Calendar
          </h1>
          <p className="mt-1 text-sm text-[#8C7A70]">
            Scheduled class sessions, batch milestones, and holiday timetable across assigned cohorts.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleToday}
            className="h-10 rounded-xl border-[#F0EAE6] text-xs font-semibold text-[#233047] hover:bg-white bg-white shadow-xs"
          >
            Today
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={loadSchedule}
            disabled={loadingSchedule}
            className="h-10 rounded-xl border-[#F0EAE6] text-xs font-semibold text-[#233047] hover:bg-white bg-white shadow-xs gap-1.5"
          >
            <RefreshCw className={`size-3.5 text-[#DE896A] ${loadingSchedule ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </Button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="rounded-2xl border border-[#F0EAE6] bg-white p-4 shadow-xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <CalendarIcon className="size-4 text-[#DE896A]" />
            <span className="text-xs font-bold r text-[#233047]">
              Scope &amp; Timetable Filters
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Batch Filter */}
            <div className="w-full sm:w-52">
              <Select
                value={selectedBatchId}
                onValueChange={(val) => setSelectedBatchId(val)}
                disabled={loadingSelectors}
              >
                <SelectTrigger className="h-10 rounded-xl border-[#F0EAE6] bg-white text-xs font-semibold text-[#233047] shadow-xs">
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
                <SelectTrigger className="h-10 rounded-xl border-[#F0EAE6] bg-white text-xs font-semibold text-[#233047] shadow-xs">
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
      </div>

      {/* Main 2-Column Responsive Calendar Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Month Picker & Day Grid */}
        <div className="lg:col-span-5 rounded-2xl border border-[#F0EAE6] bg-[#FAF7F5] p-5 sm:p-6 shadow-xs">
          {/* Header with Icon and Select Date */}
          <div className="flex items-center gap-2 text-xs font-bold r text-[#8C7A70] mb-4">
            <CalendarIcon className="size-4 text-[#DE896A]" />
            <span>Select Date</span>
          </div>

          {/* Month Navigation Row */}
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base sm:text-lg font-bold text-[#233047]">
              {format(currentMonth, "MMMM yyyy")}
            </h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handlePrevMonth}
                className="p-1.5 hover:bg-white rounded-lg transition-colors text-[#8C7A70] hover:text-[#233047] cursor-pointer"
                aria-label="Previous month"
              >
                <ChevronLeft className="size-4" />
              </button>
              <button
                type="button"
                onClick={handleNextMonth}
                className="p-1.5 hover:bg-white rounded-lg transition-colors text-[#8C7A70] hover:text-[#233047] cursor-pointer"
                aria-label="Next month"
              >
                <ChevronRight className="size-4" />
              </button>
            </div>
          </div>

          {/* Weekday Names Header */}
          <div className="grid grid-cols-7 text-center mb-2">
            {["SU", "MO", "TU", "WE", "TH", "FR", "SA"].map((d) => (
              <div key={d} className="text-[11px] font-bold text-[#8C7A70] tracking-wider py-1">
                {d}
              </div>
            ))}
          </div>

          {/* Calendar Days Grid */}
          <div className="grid grid-cols-7 gap-y-1.5 text-center">
            {calendarDays.map((day) => {
              const dayStr = format(day, "yyyy-MM-dd");
              const isSelected = isSameDay(day, selectedDate);
              const inCurrentMonth = isSameMonth(day, currentMonth);
              const dayToday = isToday(day);
              const hasEvents = (eventsByDate.get(dayStr) || []).length > 0;

              return (
                <button
                  key={dayStr}
                  type="button"
                  onClick={() => setSelectedDate(day)}
                  className="relative flex flex-col items-center justify-center h-10 group cursor-pointer focus:outline-none"
                >
                  <span
                    className={`size-8 sm:size-9 flex items-center justify-center rounded-full text-xs font-semibold transition-all ${
                      isSelected
                        ? "bg-white text-[#233047] font-bold border border-[#F0EAE6] shadow-sm"
                        : inCurrentMonth
                        ? dayToday
                          ? "bg-[#DE896A]/10 text-[#DE896A] font-bold"
                          : "text-[#233047] hover:bg-white/70"
                        : "text-[#C4B5AD] hover:bg-white/40"
                    }`}
                  >
                    {format(day, "d")}
                  </span>

                  {/* Indicator bar under dates with sessions */}
                  {hasEvents && (
                    <span className="w-3 h-0.5 bg-[#DE896A] rounded-full mt-0.5 mx-auto block" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Legend */}
          <div className="mt-5 pt-4 border-t border-[#F0EAE6] flex items-center justify-around text-[11px] text-[#8C7A70]">
            <div className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-[#DE896A]" />
              <span>Session / Event</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-white border border-[#233047]" />
              <span>Selected Day</span>
            </div>
          </div>
        </div>

        {/* Right Column: Sessions on Selected Date */}
        <div className="lg:col-span-7 rounded-2xl border border-[#F0EAE6] bg-[#FAF7F5] p-5 sm:p-6 min-h-[460px] flex flex-col shadow-xs">
          {/* Header: Date + Count Badge */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#F0EAE6]">
            <div>
              <p className="text-[11px] font-bold r text-[#8C7A70]">
                Schedule Overview
              </p>
              <h2 className="text-base sm:text-lg font-bold text-[#233047] mt-0.5">
                {format(selectedDate, "EEEE, MMMM d, yyyy")}
              </h2>
            </div>
            <Badge
              variant="outline"
              className="rounded-xl border-[#F0EAE6] bg-white px-2.5 py-1 text-xs font-semibold text-[#233047]"
            >
              {sessionsOnSelectedDay.length} {sessionsOnSelectedDay.length === 1 ? "Session" : "Sessions"}
            </Badge>
          </div>

          {/* Sessions List */}
          <div className="mt-4 flex-1 space-y-3">
            {loadingSchedule ? (
              <div className="space-y-3">
                {[1, 2].map((i) => (
                  <div key={i} className="h-28 rounded-2xl bg-white/70 animate-pulse border border-[#F0EAE6]" />
                ))}
              </div>
            ) : error ? (
              <div className="rounded-2xl border border-rose-100 bg-rose-50/50 p-6 text-center">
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
              <div className="rounded-2xl border border-dashed border-[#F0EAE6] bg-white p-10 text-center flex flex-col items-center justify-center my-auto">
                <div className="size-12 rounded-full bg-[#FAF7F5] flex items-center justify-center text-[#DE896A] mb-3">
                  <CalendarIcon className="size-5" />
                </div>
                <h3 className="text-sm font-bold text-[#233047]">
                  No sessions scheduled for this date
                </h3>
                <p className="mt-1 text-xs text-[#8C7A70] max-w-sm">
                  There are no active training classes, exams, or holiday events recorded on {format(selectedDate, "MMM d, yyyy")}.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleToday}
                  className="mt-4 h-8 rounded-lg text-xs font-semibold border-[#F0EAE6] text-[#233047]"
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
                    className="p-4 rounded-2xl border-[#F0EAE6] bg-white hover:border-[#DE896A]/40 transition-all shadow-xs"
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
                            className="text-[10px] font-bold r"
                          >
                            {session.type || "Session"}
                          </Badge>
                          {session.status && (
                            <Badge variant="outline" className="text-[10px] font-semibold capitalize text-[#8C7A70]">
                              {session.status}
                            </Badge>
                          )}
                          <div className="flex items-center gap-1 text-[11px] font-medium text-[#8C7A70]">
                            <Clock className="size-3 text-[#DE896A]" />
                            <span>
                              {session.startTime || "Flexible"}
                              {session.endTime ? ` - ${session.endTime}` : ""}
                            </span>
                          </div>
                        </div>

                        <h4 className="text-sm font-bold text-[#233047] truncate">
                          {session.title}
                        </h4>

                        <div className="flex flex-wrap items-center gap-3 text-xs text-[#8C7A70]">
                          <div className="flex items-center gap-1 truncate max-w-[200px]">
                            <Users className="size-3 text-[#8C7A70]" />
                            <span className="truncate">{session.batchName || "Assigned Cohort"}</span>
                          </div>
                          {session.courseName && (
                            <div className="flex items-center gap-1 truncate max-w-[200px]">
                              <BookOpen className="size-3 text-[#8C7A70]" />
                              <span className="truncate">{session.courseName}</span>
                            </div>
                          )}
                        </div>

                        {session.description && (
                          <p className="text-xs text-[#8C7A70] line-clamp-2 pt-0.5">
                            {session.description}
                          </p>
                        )}
                      </div>

                      <div className="flex sm:flex-col items-center gap-2 shrink-0">
                        {session.meetingLink && (
                          <Button
                            asChild
                            size="sm"
                            className="h-8 rounded-lg bg-[#DE896A] hover:bg-[#C87556] text-white text-xs font-semibold gap-1.5 shadow-xs"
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
                          className="h-8 rounded-lg border-[#F0EAE6] text-xs font-semibold text-[#233047] hover:bg-[#FAF7F5] gap-1"
                        >
                          <Eye className="size-3 text-[#8C7A70]" />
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
