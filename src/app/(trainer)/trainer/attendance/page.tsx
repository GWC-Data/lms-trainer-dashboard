"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  CalendarCheck,
  Search,
  Users,
  CheckCircle2,
  XCircle,
  Clock,
  RotateCcw,
  RefreshCw,
  AlertCircle,
  Calendar,
  X,
  Check,
  Sparkles,
} from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Avatar, getInitials } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { ProgressBar } from "@/components/ui/ProgressBar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/Select";
import { Pagination } from "@/components/ui/Pagination";
import {
  getTrainerAttendanceApi,
  markAttendanceApi,
  bulkSaveAttendanceApi,
} from "@/services/api/trainerAttendanceApi";
import { getTrainerFiltersApi } from "@/services/api/trainerCoursesApi";
import type {
  TrainerAttendanceItem,
  AttendanceStatusValue,
} from "@/services/types/trainerAttendance.types";
import type {
  BatchFilterItem,
  CourseFilterItem,
  PaginationMetadata,
} from "@/services/types/trainerCourses.types";
import { cleanDisplayString } from "@/lib/utils";

const ALL = "all";

export default function TrainerAttendancePage() {
  const todayStr = useMemo(() => format(new Date(), "yyyy-MM-dd"), []);

  // Filter & Search states
  const [selectedBatchId, setSelectedBatchId] = useState<string>(ALL);
  const [selectedCourseId, setSelectedCourseId] = useState<string>(ALL);
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const limit = 20;

  // Data states
  const [batches, setBatches] = useState<BatchFilterItem[]>([]);
  const [courses, setCourses] = useState<CourseFilterItem[]>([]);
  const [loadingSelectors, setLoadingSelectors] = useState(true);

  const [roster, setRoster] = useState<TrainerAttendanceItem[]>([]);
  const [pagination, setPagination] = useState<PaginationMetadata | null>(null);
  const [loadingRoster, setLoadingRoster] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Row saving state tracking
  const [savingRowKey, setSavingRowKey] = useState<string | null>(null);
  const [bulkSaving, setBulkSaving] = useState(false);

  // Debounce search query
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // 1. Load batches and courses
  useEffect(() => {
    let mounted = true;
    async function loadSelectors() {
      try {
        setLoadingSelectors(true);
        const res = await getTrainerFiltersApi();
        if (!mounted) return;
        setBatches(res.batches || []);
        setCourses(res.courses || []);
      } catch (err) {
        console.error("Failed to load selectors:", err);
      } finally {
        if (mounted) setLoadingSelectors(false);
      }
    }
    loadSelectors();
    return () => {
      mounted = false;
    };
  }, []);

  // 2. Load attendance roster
  const loadRoster = useCallback(async () => {
    try {
      setLoadingRoster(true);
      setError(null);

      const res = await getTrainerAttendanceApi({
        batchId: selectedBatchId !== ALL ? selectedBatchId : undefined,
        courseId: selectedCourseId !== ALL ? selectedCourseId : undefined,
        date: selectedDate || undefined,
        search: debouncedSearch.trim() || undefined,
        page,
        limit,
      });

      setRoster(res.data || []);
      if (res.pagination) {
        setPagination(res.pagination);
      }
    } catch (err: unknown) {
      console.error("Failed to load attendance roster:", err);
      const apiErr = err as { response?: { data?: { message?: string } }; message?: string };
      setError(apiErr?.response?.data?.message || apiErr?.message || "Failed to load attendance records.");
      setRoster([]);
    } finally {
      setLoadingRoster(false);
    }
  }, [selectedBatchId, selectedCourseId, selectedDate, debouncedSearch, page, limit]);

  useEffect(() => {
    loadRoster();
  }, [loadRoster]);

  // Handle batch selection & auto-resolve course
  const handleBatchChange = (batchId: string) => {
    setSelectedBatchId(batchId);
    setPage(1);

    if (batchId === ALL) {
      setSelectedCourseId(ALL);
    } else {
      const match = batches.find((b) => b.id === batchId);
      if (match?.courseId) {
        setSelectedCourseId(match.courseId);
      }
    }
  };

  // Compute live KPIs from loaded roster
  const metrics = useMemo(() => {
    const total = roster.length;
    let present = 0;
    let absent = 0;
    let late = 0;

    roster.forEach((r) => {
      if (r.status === "present") present += 1;
      else if (r.status === "absent") absent += 1;
      else if (r.status === "late") late += 1;
    });

    const recorded = present + absent + late;
    const rate = recorded > 0 ? Math.round(((present + late * 0.5) / recorded) * 100) : 0;

    return { total, present, absent, late, rate };
  }, [roster]);

  // Mark single trainee attendance
  const handleMarkStatus = async (
    item: TrainerAttendanceItem,
    status: AttendanceStatusValue
  ) => {
    const targetBatchId = item.batchId || (selectedBatchId !== ALL ? selectedBatchId : undefined);
    if (!targetBatchId) {
      toast.error("Please filter by a specific cohort before marking attendance.");
      return;
    }

    const rowKeyId = `${item.traineeId}_${targetBatchId}_${item.date || selectedDate}`;

    // Optimistic UI update
    setRoster((prev) =>
      prev.map((r) =>
        r.traineeId === item.traineeId && (!item.batchId || r.batchId === item.batchId)
          ? { ...r, status }
          : r
      )
    );
    setSavingRowKey(rowKeyId);

    try {
      await markAttendanceApi({
        userId: item.traineeId,
        batchId: targetBatchId,
        courseId: item.courseId || (selectedCourseId !== ALL ? selectedCourseId : undefined),
        attendanceStatus: status,
        sessionDate: selectedDate,
      });
      toast.success(`${item.traineeName} marked as ${status}.`);
    } catch (err: unknown) {
      console.error("Failed to mark attendance:", err);
      const apiErr = err as { response?: { data?: { message?: string } }; message?: string };
      toast.error(apiErr?.response?.data?.message || "Failed to update attendance.");
      loadRoster(); // Rollback
    } finally {
      setSavingRowKey(null);
    }
  };

  // Mark all currently visible trainees as present
  const handleMarkAllPresent = async () => {
    if (selectedBatchId === ALL) {
      toast.error("Please select a specific batch before using Mark All Present.");
      return;
    }
    if (roster.length === 0) return;

    setBulkSaving(true);
    // Optimistic update
    setRoster((prev) => prev.map((r) => ({ ...r, status: "present" })));

    try {
      await bulkSaveAttendanceApi({
        batchId: selectedBatchId,
        courseId: selectedCourseId !== ALL ? selectedCourseId : undefined,
        sessionDate: selectedDate,
        records: roster.map((r) => ({
          userId: r.traineeId,
          status: "present",
        })),
      });
      toast.success(`All ${roster.length} trainees marked present.`);
    } catch (err: unknown) {
      console.error("Failed to bulk save attendance:", err);
      const apiErr = err as { response?: { data?: { message?: string } }; message?: string };
      toast.error(apiErr?.response?.data?.message || "Failed to save bulk attendance.");
      loadRoster();
    } finally {
      setBulkSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#233047]">
            Attendance Registry
          </h1>
          <p className="mt-1 text-sm text-[#8C7A70]">
            Log and review session participation records for course milestones and certification eligibility.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {selectedBatchId !== ALL && roster.length > 0 && (
            <Button
              onClick={handleMarkAllPresent}
              disabled={bulkSaving || loadingRoster}
              className="h-10 rounded-xl bg-[#DE896A] hover:bg-[#C87556] text-white text-xs font-semibold gap-1.5 shadow-xs"
            >
              <CheckCircle2 className="size-3.5" />
              <span>Mark All Present</span>
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={loadRoster}
            disabled={loadingRoster}
            className="h-10 rounded-xl border-[#F0EAE6] text-xs font-semibold text-[#233047] hover:bg-white bg-white shadow-xs gap-1.5"
          >
            <RefreshCw className={`size-3.5 text-[#DE896A] ${loadingRoster ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="rounded-2xl border border-[#F0EAE6] bg-white p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#8C7A70]">Roster Size</p>
          <p className="mt-1 text-2xl font-extrabold text-[#233047]">
            {pagination?.total !== undefined ? pagination.total : metrics.total}
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-100 bg-emerald-50/60 p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">Present</p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-700">{metrics.present}</p>
        </div>

        <div className="rounded-2xl border border-rose-100 bg-rose-50/60 p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-rose-800">Absent</p>
          <p className="mt-1 text-2xl font-extrabold text-rose-700">{metrics.absent}</p>
        </div>

        <div className="rounded-2xl border border-amber-100 bg-amber-50/60 p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800">Late</p>
          <p className="mt-1 text-2xl font-extrabold text-amber-700">{metrics.late}</p>
        </div>

        <div className="col-span-2 sm:col-span-1 rounded-2xl border border-[#F0EAE6] bg-[#FAF7F5] p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#8C7A70]">Session Rate</p>
          <p className="mt-1 text-2xl font-extrabold text-[#233047]">{metrics.rate}%</p>
        </div>
      </div>

      {/* Toolbar: Search, Date & Dropdown Filters */}
      <div className="rounded-2xl border border-[#F0EAE6] bg-white p-3.5 shadow-xs">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Search Input */}
          <div className="relative flex-1 min-w-[240px]">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#8C7A70]"
            />
            <Input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search trainees by name or email..."
              aria-label="Search trainees by name or email"
              className="h-10 w-full rounded-xl border-[#F0EAE6] bg-[#FFFBF9] pl-10 pr-9 text-xs font-medium text-[#233047] placeholder:text-[#B7A79D] focus:border-[#DE896A] focus:bg-white focus:ring-2 focus:ring-[#DE896A]/20 transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#8C7A70] hover:text-[#233047] cursor-pointer"
                aria-label="Clear search"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          {/* Filter Dropdowns and Date Picker */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Session Date Picker */}
            <div className="w-full sm:w-40 flex items-center gap-1.5 rounded-xl border border-[#F0EAE6] bg-white px-2.5 h-10 shadow-xs">
              <Calendar className="size-3.5 text-[#DE896A] shrink-0" />
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => {
                  setSelectedDate(e.target.value);
                  setPage(1);
                }}
                className="w-full text-xs font-semibold text-[#233047] bg-transparent focus:outline-none"
              />
            </div>

            {/* Batch Filter */}
            <div className="w-full sm:w-48 lg:w-52">
              <Select
                value={selectedBatchId}
                onValueChange={handleBatchChange}
                disabled={loadingSelectors}
              >
                <SelectTrigger className="h-10 rounded-xl border-[#F0EAE6] bg-white text-xs font-semibold text-[#233047] shadow-xs">
                  <SelectValue placeholder="All Batches" />
                </SelectTrigger>
                <SelectContent className="w-full min-w-[220px]">
                  <SelectItem value={ALL}>All Batches ({batches.length})</SelectItem>
                  {batches.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {cleanDisplayString(b.batchName || b.name || "Batch")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Course Filter */}
            <div className="w-full sm:w-56 lg:w-60">
              <Select
                value={selectedCourseId}
                onValueChange={(val) => {
                  setSelectedCourseId(val);
                  setPage(1);
                }}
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

            {/* Jump to Today */}
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSelectedDate(todayStr);
                setPage(1);
              }}
              className="h-10 rounded-xl border-[#F0EAE6] text-xs font-semibold text-[#233047] hover:bg-[#FAF7F5] shadow-xs"
            >
              Today
            </Button>
          </div>
        </div>
      </div>

      {/* Trainee Roster Table */}
      <Card className="rounded-2xl border border-[#F0EAE6] bg-white shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#F0EAE6] bg-[#FAF7F5] text-[11px] font-bold uppercase tracking-wider text-[#8C7A70]">
                <th className="py-3 px-4">Trainee</th>
                <th className="py-3 px-4">Cohort / Batch</th>
                <th className="py-3 px-4 text-center">Historical %</th>
                <th className="py-3 px-4 text-center">Session Status ({selectedDate})</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EAE6] text-xs">
              {loadingRoster ? (
                Array.from({ length: 6 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <div className="size-9 rounded-full bg-slate-200" />
                        <div className="space-y-1.5">
                          <div className="h-3 w-32 rounded bg-slate-200" />
                          <div className="h-2.5 w-44 rounded bg-slate-100" />
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="h-3 w-28 rounded bg-slate-100" />
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <div className="h-3 w-16 mx-auto rounded bg-slate-100" />
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <div className="h-8 w-44 mx-auto rounded-xl bg-slate-100" />
                    </td>
                  </tr>
                ))
              ) : error ? (
                <tr>
                  <td colSpan={4} className="py-12 text-center">
                    <AlertCircle className="size-8 text-rose-500 mx-auto" />
                    <p className="mt-2 text-xs font-semibold text-rose-700">{error}</p>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={loadRoster}
                      className="mt-3 h-8 rounded-lg text-xs font-semibold"
                    >
                      Retry
                    </Button>
                  </td>
                </tr>
              ) : roster.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-14 text-center">
                    <div className="size-12 rounded-full bg-[#FAF7F5] flex items-center justify-center text-[#DE896A] mx-auto mb-3">
                      <Users className="size-5" />
                    </div>
                    <h3 className="text-sm font-bold text-[#233047]">No trainees found</h3>
                    <p className="mt-1 text-xs text-[#8C7A70] max-w-sm mx-auto">
                      No trainee records matched your search criteria or assigned cohort filters.
                    </p>
                  </td>
                </tr>
              ) : (
                roster.map((item, idx) => {
                  const targetBatch = item.batchId || selectedBatchId || "nobatch";
                  const rowKey = `${item.traineeId}_${targetBatch}_${item.date || selectedDate}_${idx}`;
                  const rowKeyId = `${item.traineeId}_${targetBatch}_${item.date || selectedDate}`;
                  const isSaving = savingRowKey === rowKeyId;
                  const isPresent = item.status === "present";
                  const isAbsent = item.status === "absent";
                  const isLate = item.status === "late";

                  return (
                    <tr
                      key={rowKey}
                      className="hover:bg-[#FFFBF9] transition-colors"
                    >
                      {/* Trainee Identity */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <Avatar
                            initials={getInitials(item.traineeName)}
                            className="size-9 rounded-full bg-[#FAF7F5] text-xs font-bold text-[#DE896A] border border-[#F0EAE6]"
                          />
                          <div className="min-w-0">
                            <p className="font-bold text-[#233047] truncate">{item.traineeName}</p>
                            {item.email && (
                              <p className="text-[11px] text-[#8C7A70] truncate">{item.email}</p>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Cohort / Course */}
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-[#233047] truncate">
                          {item.batchName || "Assigned Cohort"}
                        </p>
                        {item.courseName && (
                          <p className="text-[11px] text-[#8C7A70] truncate">{item.courseName}</p>
                        )}
                      </td>

                      {/* Overall Percentage */}
                      <td className="py-3.5 px-4 text-center">
                        {item.percentage != null ? (
                          <div className="inline-flex items-center gap-2">
                            <span
                              className={`text-xs font-bold ${
                                item.percentage >= 80
                                  ? "text-emerald-700"
                                  : item.percentage >= 65
                                  ? "text-amber-700"
                                  : "text-rose-700"
                              }`}
                            >
                              {item.percentage}%
                            </span>
                            <div className="w-16 hidden sm:block">
                              <ProgressBar
                                value={item.percentage}
                                barClassName={
                                  item.percentage >= 80
                                    ? "bg-emerald-600"
                                    : item.percentage >= 65
                                    ? "bg-amber-600"
                                    : "bg-rose-600"
                                }
                              />
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-[#8C7A70]">—</span>
                        )}
                      </td>

                      {/* Session Attendance Controls */}
                      <td className="py-3.5 px-4 text-center">
                        <div className="inline-flex items-center rounded-xl border border-[#F0EAE6] bg-[#FAF7F5] p-1 gap-1">
                          <button
                            type="button"
                            onClick={() => handleMarkStatus(item, "present")}
                            disabled={isSaving}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                              isPresent
                                ? "bg-emerald-600 text-white shadow-xs"
                                : "text-emerald-800 hover:bg-emerald-100/60"
                            }`}
                            title="Mark Present"
                          >
                            Present
                          </button>

                          <button
                            type="button"
                            onClick={() => handleMarkStatus(item, "absent")}
                            disabled={isSaving}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                              isAbsent
                                ? "bg-rose-600 text-white shadow-xs"
                                : "text-rose-800 hover:bg-rose-100/60"
                            }`}
                            title="Mark Absent"
                          >
                            Absent
                          </button>

                          <button
                            type="button"
                            onClick={() => handleMarkStatus(item, "late")}
                            disabled={isSaving}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                              isLate
                                ? "bg-amber-600 text-white shadow-xs"
                                : "text-amber-800 hover:bg-amber-100/60"
                            }`}
                            title="Mark Late"
                          >
                            Late
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {pagination && pagination.totalPages > 1 && (
          <div className="p-4 border-t border-[#F0EAE6] flex justify-center">
            <Pagination
              page={page}
              totalPages={pagination.totalPages}
              total={pagination.total}
              limit={pagination.limit || limit}
              onPageChange={setPage}
            />
          </div>
        )}
      </Card>
    </div>
  );
}
