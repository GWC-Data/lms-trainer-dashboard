"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef, Suspense } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import {
  Search,
  AlertTriangle,
  Users,
  X,
  RefreshCw,
  AlertCircle,
  BookOpen,
  Layers,
  Mail,
  Eye,
  Laptop,
  MapPin,
  CheckCircle2,
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Avatar } from "@/components/ui/Avatar";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/Select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/Dialog";
import { Pagination } from "@/components/ui/Pagination";
import { PageLoader } from "@/components/ui/PageLoader";
import {
  getTrainerTraineesApi,
  getTrainerTraineeByIdApi,
} from "@/services/api/trainerBatchesApi";
import { getTrainerFiltersApi } from "@/services/api/trainerCoursesApi";
import type {
  TrainerTraineeItem,
  TraineeDetailData,
} from "@/services/types/trainerBatches.types";
import type {
  BatchFilterItem,
  CourseFilterItem,
  PaginationMetadata,
} from "@/services/types/trainerCourses.types";
import { cleanDisplayString, cn } from "@/lib/utils";

const ALL = "all";

function TraineesContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // URL Query Parameters
  const urlSearch = searchParams.get("search") || "";
  const urlBatchId = searchParams.get("batchId") || ALL;
  const urlCourseId = searchParams.get("courseId") || ALL;
  const urlMode = searchParams.get("mode") || ALL;
  const urlRiskOnly = searchParams.get("riskOnly") === "true";
  const urlPage = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);

  // Filter States
  const [query, setQuery] = useState(urlSearch);
  const [debouncedQuery, setDebouncedQuery] = useState(urlSearch);
  const [batchFilter, setBatchFilter] = useState<string>(urlBatchId);
  const [courseFilter, setCourseFilter] = useState<string>(urlCourseId);
  const [modeFilter, setModeFilter] = useState<string>(urlMode);
  const [riskOnly, setRiskOnly] = useState(urlRiskOnly);
  const [page, setPage] = useState<number>(urlPage);
  const limit = 20;

  // Data States
  const [courses, setCourses] = useState<CourseFilterItem[]>([]);
  const [batches, setBatches] = useState<BatchFilterItem[]>([]);
  const [loadingSelectors, setLoadingSelectors] = useState(true);
  const [trainees, setTrainees] = useState<TrainerTraineeItem[]>([]);
  const [pagination, setPagination] = useState<PaginationMetadata | null>(null);
  const [loadingTrainees, setLoadingTrainees] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Detail Modal State
  const [selectedTraineeId, setSelectedTraineeId] = useState<string | null>(null);
  const [selectedTraineeBatchId, setSelectedTraineeBatchId] = useState<string | undefined>(undefined);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [detailData, setDetailData] = useState<TraineeDetailData | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const isFirstMountRef = useRef(true);

  // 1. Load Filter Selectors (Courses and Batches)
  useEffect(() => {
    let mounted = true;
    async function loadSelectors() {
      try {
        setLoadingSelectors(true);
        const { courses: courseFilters, batches: batchFilters } = await getTrainerFiltersApi();
        if (!mounted) return;
        setCourses(courseFilters || []);
        setBatches(batchFilters || []);

        // If batchId was provided in URL query, ensure it is selected and resolves course
        const paramBatchId = searchParams.get("batchId");
        if (paramBatchId && paramBatchId !== ALL) {
          const match = (batchFilters || []).find((b) => b.id === paramBatchId);
          if (match) {
            setBatchFilter(match.id);
            if (match.courseId) {
              setCourseFilter(match.courseId);
            }
          }
        }
      } catch (err) {
        console.error("Failed to load course/batch selectors:", err);
      } finally {
        if (mounted) setLoadingSelectors(false);
      }
    }
    loadSelectors();
    return () => {
      mounted = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Debounce search query and reset page to 1
  useEffect(() => {
    if (isFirstMountRef.current) {
      isFirstMountRef.current = false;
      return;
    }
    const handler = setTimeout(() => {
      setDebouncedQuery(query);
      setPage(1);
    }, 350);
    return () => clearTimeout(handler);
  }, [query]);

  // Synchronize URL search params with active filters
  useEffect(() => {
    const next = new URLSearchParams();
    if (debouncedQuery.trim()) next.set("search", debouncedQuery.trim());
    if (batchFilter && batchFilter !== ALL) next.set("batchId", batchFilter);
    if (courseFilter && courseFilter !== ALL) next.set("courseId", courseFilter);
    if (modeFilter && modeFilter !== ALL) next.set("mode", modeFilter);
    if (riskOnly) next.set("riskOnly", "true");
    if (page > 1) next.set("page", String(page));

    const nextQuery = next.toString();
    const currentQuery = searchParams.toString();
    if (nextQuery !== currentQuery) {
      router.replace(`${pathname}${nextQuery ? `?${nextQuery}` : ""}`, { scroll: false });
    }
  }, [debouncedQuery, batchFilter, courseFilter, modeFilter, riskOnly, page, pathname, router, searchParams]);

  // Sync external URL changes back to state
  useEffect(() => {
    const s = searchParams.get("search") || "";
    const b = searchParams.get("batchId") || ALL;
    const c = searchParams.get("courseId") || ALL;
    const m = searchParams.get("mode") || ALL;
    const r = searchParams.get("riskOnly") === "true";
    const p = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);

    if (s !== debouncedQuery) {
      setQuery(s);
      setDebouncedQuery(s);
    }
    if (b !== batchFilter) {
      setBatchFilter(b);
    }
    if (c !== courseFilter) {
      setCourseFilter(c);
    }
    if (m !== modeFilter) {
      setModeFilter(m);
    }
    if (r !== riskOnly) {
      setRiskOnly(r);
    }
    if (p !== page) {
      setPage(p);
    }
  }, [searchParams]); // eslint-disable-line react-hooks/exhaustive-deps

  // Filter Handlers
  const handleBatchChange = (selectedId: string) => {
    setPage(1);
    setBatchFilter(selectedId);
    if (selectedId === ALL) {
      setCourseFilter(ALL);
    } else {
      const b = batches.find((item) => item.id === selectedId);
      if (b?.courseId) {
        setCourseFilter(b.courseId);
      }
    }
  };

  const handleCourseChange = (selectedId: string) => {
    setPage(1);
    setCourseFilter(selectedId);
    if (selectedId !== ALL && batchFilter !== ALL) {
      const b = batches.find((item) => item.id === batchFilter);
      if (b && b.courseId !== selectedId) {
        setBatchFilter(ALL);
      }
    }
  };

  const handleModeChange = (selectedMode: string) => {
    setPage(1);
    setModeFilter(selectedMode);
  };

  const handleToggleRiskOnly = () => {
    setPage(1);
    setRiskOnly((prev) => !prev);
  };

  // Fetch Trainees from Real Backend API
  const fetchTrainees = useCallback(async () => {
    try {
      setLoadingTrainees(true);
      setError(null);
      const res = await getTrainerTraineesApi({
        courseId: courseFilter !== ALL ? courseFilter : undefined,
        batchId: batchFilter !== ALL ? batchFilter : undefined,
        search: debouncedQuery.trim() || undefined,
        mode: modeFilter !== ALL ? modeFilter : undefined,
        riskOnly: riskOnly || undefined,
        page,
        limit,
      });

      if (res.success) {
        const list = res.data || res.trainees || [];
        setTrainees(Array.isArray(list) ? list : []);
        if (res.pagination) {
          setPagination(res.pagination);
        }
      } else {
        setTrainees([]);
      }
    } catch (err: unknown) {
      console.error("Failed to load trainees:", err);
      const apiErr = err as { response?: { data?: { message?: string } }; message?: string };
      setError(apiErr?.response?.data?.message || apiErr?.message || "Failed to load trainees. Please try again.");
      setTrainees([]);
    } finally {
      setLoadingTrainees(false);
    }
  }, [courseFilter, batchFilter, debouncedQuery, modeFilter, riskOnly, page, limit]);

  useEffect(() => {
    if (!loadingSelectors) {
      fetchTrainees();
    }
  }, [loadingSelectors, fetchTrainees]);

  // Open Trainee Details Modal
  const handleOpenDetail = useCallback(async (traineeId: string, batchId?: string) => {
    setSelectedTraineeId(traineeId);
    setSelectedTraineeBatchId(batchId);
    setIsModalOpen(true);
    setLoadingDetail(true);
    setDetailError(null);
    setDetailData(null);

    try {
      const res = await getTrainerTraineeByIdApi(traineeId, batchId);
      if (res.success && res.data) {
        setDetailData(res.data);
      } else {
        setDetailError("Trainee performance details not found.");
      }
    } catch (err: unknown) {
      console.error("Failed to load trainee detail:", err);
      const apiErr = err as { response?: { data?: { message?: string } }; message?: string };
      setDetailError(apiErr?.response?.data?.message || apiErr?.message || "Failed to load trainee performance metrics.");
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setSelectedTraineeId(null);
    setSelectedTraineeBatchId(undefined);
    setDetailData(null);
  };

  // Resolved Human-Readable Labels (Never raw UUID)
  const selectedBatchItem = batches.find((b) => b.id === batchFilter);
  const selectedBatchLabel =
    batchFilter === ALL
      ? (batches.length > 0 ? `All Batches (${batches.length})` : "All Batches")
      : selectedBatchItem
      ? cleanDisplayString(selectedBatchItem.batchName || selectedBatchItem.name)
      : loadingSelectors
      ? "Loading batches..."
      : "Selected Batch";

  const selectedCourseItem = courses.find((c) => c.id === courseFilter);
  const selectedCourseLabel =
    courseFilter === ALL
      ? (courses.length > 0 ? `All Courses (${courses.length})` : "All Courses")
      : selectedCourseItem
      ? cleanDisplayString(selectedCourseItem.courseName || selectedCourseItem.name)
      : loadingSelectors
      ? "Loading courses..."
      : "Selected Course";

  const selectedModeLabel =
    modeFilter === ALL
      ? "All Modes"
      : modeFilter === "online"
      ? "Online"
      : modeFilter === "offline"
      ? "Offline"
      : "Delivery Mode";

  const hasActiveFilters =
    Boolean(query.trim()) ||
    batchFilter !== ALL ||
    courseFilter !== ALL ||
    modeFilter !== ALL ||
    riskOnly ||
    page > 1;

  const resetFilters = () => {
    setQuery("");
    setDebouncedQuery("");
    setBatchFilter(ALL);
    setCourseFilter(ALL);
    setModeFilter(ALL);
    setRiskOnly(false);
    setPage(1);
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#233047]">Trainee Directory</h1>
          <p className="mt-1 text-sm text-[#8C7A70]">
            Monitor curriculum completion, assessment results, and attendance records across assigned cohorts.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-[#8C7A70] shadow-xs border border-[#F0EAE6]">
          <Users className="h-4 w-4 text-[#DE896A]" />
          <span>
            {pagination?.total !== undefined ? `${pagination.total} enrolled trainees` : `${trainees.length} trainees`}
          </span>
        </div>
      </div>

      {/* Filter and Search Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#F0EAE6] bg-white p-4 shadow-xs">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Search Bar */}
          <div className="relative flex-1 min-w-[220px] sm:min-w-[260px]">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#8C7A70]"
            />
            <Input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by trainee name or email..."
              aria-label="Search trainees by name or email"
              className="h-10 w-full rounded-xl border-[#F0EAE6] bg-[#FFFBF9] pl-10 pr-9 text-xs font-medium text-[#233047] placeholder:text-[#B7A79D] focus:border-[#DE896A] focus:bg-white focus:ring-2 focus:ring-[#DE896A]/20 transition-all"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#8C7A70] hover:text-[#233047] cursor-pointer"
                title="Clear search"
                aria-label="Clear search"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          {/* Filter Dropdowns and Toggle */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Batch Filter */}
            <div className="w-full sm:w-48 lg:w-52">
              <Select
                value={batchFilter}
                onValueChange={handleBatchChange}
                disabled={loadingSelectors}
              >
                <SelectTrigger className="h-10 rounded-xl border-[#F0EAE6] bg-white text-xs font-semibold text-[#233047] shadow-xs focus:ring-[#DE896A]/20">
                  <SelectValue placeholder="All Batches">
                    {selectedBatchLabel}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent className="w-full min-w-[220px] max-w-[340px]">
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
            <div className="w-full sm:w-56 lg:w-64">
              <Select
                value={courseFilter}
                onValueChange={handleCourseChange}
                disabled={loadingSelectors || batchFilter !== ALL}
              >
                <SelectTrigger className="h-10 rounded-xl border-[#F0EAE6] bg-white text-xs font-semibold text-[#233047] shadow-xs focus:ring-[#DE896A]/20">
                  <SelectValue placeholder="All Courses">
                    {selectedCourseLabel}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent className="w-full min-w-[260px] max-w-[380px]">
                  <SelectItem value={ALL}>All Courses ({courses.length})</SelectItem>
                  {courses.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {cleanDisplayString(c.courseName || c.name || "Course")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Delivery Mode Filter */}
            <div className="w-full sm:w-32">
              <Select value={modeFilter} onValueChange={handleModeChange}>
                <SelectTrigger className="h-10 rounded-xl border-[#F0EAE6] bg-white text-xs font-semibold text-[#233047] shadow-xs focus:ring-[#DE896A]/20">
                  <SelectValue placeholder="Delivery Mode">
                    {selectedModeLabel}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All Modes</SelectItem>
                  <SelectItem value="online">Online</SelectItem>
                  <SelectItem value="offline">Offline</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* At-Risk Only Toggle */}
            <button
              onClick={handleToggleRiskOnly}
              className={cn(
                "flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors cursor-pointer",
                riskOnly
                  ? "border-red-200 bg-red-50 text-red-600 shadow-xs"
                  : "border-[#F0EAE6] bg-[#FFFBF9] text-[#8C7A70] hover:bg-[#FBECE7] hover:text-[#DE896A]"
              )}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>At-risk only</span>
            </button>

            {/* Reset Filters */}
            {hasActiveFilters && (
              <button
                onClick={resetFilters}
                className="h-10 rounded-xl border border-[#FADCD1] bg-[#FFF6F2] px-3.5 text-xs font-semibold text-[#DE896A] hover:bg-[#FCEEE8] transition-colors cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Trainees Directory Content */}
      {loadingTrainees ? (
        <Card className="rounded-2xl border border-[#F0EAE6] bg-white p-6 shadow-xs">
          <div className="space-y-4 animate-pulse">
            <div className="h-5 w-48 rounded bg-[#FAF7F5]" />
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="flex items-center justify-between gap-4 py-3 border-b border-[#FAF7F5]">
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-full bg-[#FAF7F5]" />
                  <div className="space-y-1.5">
                    <div className="h-4 w-32 rounded bg-[#FAF7F5]" />
                    <div className="h-3 w-40 rounded bg-[#FAF7F5]" />
                  </div>
                </div>
                <div className="h-4 w-28 rounded bg-[#FAF7F5]" />
                <div className="h-4 w-24 rounded bg-[#FAF7F5]" />
                <div className="h-5 w-16 rounded-full bg-[#FAF7F5]" />
              </div>
            ))}
          </div>
        </Card>
      ) : error ? (
        <div className="rounded-2xl border border-red-100 bg-red-50/50 p-6 text-center">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-red-100 text-red-600">
            <AlertCircle className="h-5 w-5" />
          </div>
          <p className="mt-2 text-sm font-medium text-red-800">{error}</p>
          <div className="mt-4 flex justify-center">
            <Button
              onClick={fetchTrainees}
              className="inline-flex items-center gap-2 rounded-xl bg-[#DE896A] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#C87556] transition-colors"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Retry
            </Button>
          </div>
        </div>
      ) : trainees.length === 0 ? (
        hasActiveFilters ? (
          <div className="rounded-2xl border border-[#F0EAE6] bg-white p-12 text-center shadow-xs">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#FAF7F5] text-[#DE896A]">
              <Search className="h-6 w-6" />
            </div>
            <h3 className="mt-3 text-base font-bold text-[#233047]">No trainees match these filters</h3>
            <p className="mt-1 text-xs text-[#8C7A70]">
              Try adjusting your search criteria, cohort selection, or disabling the at-risk filter.
            </p>
            <div className="mt-4 flex justify-center">
              <Button
                onClick={resetFilters}
                className="rounded-xl bg-[#DE896A] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#C87556] transition-colors"
              >
                Reset Filters
              </Button>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-[#F0EAE6] bg-white p-12 text-center shadow-xs">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#FAF7F5] text-[#DE896A]">
              <Users className="h-6 w-6" />
            </div>
            <h3 className="mt-3 text-base font-bold text-[#233047]">No trainees currently enrolled</h3>
            <p className="mt-1 text-xs text-[#8C7A70]">
              There are no learners enrolled in your assigned cohorts yet.
            </p>
          </div>
        )
      ) : (
        <Card className="rounded-2xl border border-[#F0EAE6] bg-white shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-[#F0EAE6] bg-[#FFFBF9] text-[10px] font-bold uppercase tracking-wider text-[#B7A79D]">
                  <th className="px-5 py-3.5">Trainee</th>
                  <th className="px-5 py-3.5">Assigned Cohort & Course</th>
                  <th className="px-5 py-3.5">Module Progress</th>
                  <th className="px-5 py-3.5">Quiz Average</th>
                  <th className="px-5 py-3.5">Attendance</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EAE6]">
                {trainees.map((t, idx) => {
                  const displayName = t.name || "Trainee";
                  const initials = displayName
                    .split(" ")
                    .filter(Boolean)
                    .map((n) => n[0])
                    .slice(0, 2)
                    .join("")
                    .toUpperCase() || "TR";

                  const totalMods = Number(t.totalModules ?? t.moduleCompletion?.total ?? 0);
                  const compMods = Number(t.completedModules ?? t.moduleCompletion?.completed ?? 0);
                  const progressPct = totalMods > 0
                    ? Math.round((compMods / totalMods) * 100)
                    : Number(t.progressPct || 0);

                  const quizAvg = Number(t.quizAvgScore ?? t.quiz?.averageScore ?? 0);
                  const attendancePct = Number(t.attendancePct ?? t.attendance?.percentage ?? 100);

                  return (
                    <tr
                      key={`${t.id}-${t.batchId}-${idx}`}
                      className="hover:bg-[#FFFBF9]/80 transition-colors group cursor-pointer"
                      onClick={() => handleOpenDetail(t.id, t.batchId)}
                    >
                      {/* Trainee Profile */}
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <Avatar initials={initials} className="h-9 w-9 text-xs font-bold" />
                          <div className="min-w-0">
                            <p className="font-bold text-xs text-[#233047] group-hover:text-[#DE896A] transition-colors truncate">
                              {displayName}
                            </p>
                            <p className="text-[11px] text-[#8C7A70] truncate">{t.email || "—"}</p>
                          </div>
                        </div>
                      </td>

                      {/* Batch & Course */}
                      <td className="px-5 py-3.5 text-[#233047]">
                        <p className="font-semibold text-xs text-[#233047] truncate max-w-[200px]" title={t.courseName}>
                          {t.courseName || "Unassigned"}
                        </p>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#8C7A70]">
                          <span className="truncate max-w-[140px]" title={t.batchName}>
                            {t.batchName || "Unassigned"}
                          </span>
                          {t.mode && (
                            <Badge
                              tone={t.mode === "online" ? "blue" : "amber"}
                              className="scale-90 origin-left px-1.5 py-0 text-[10px]"
                            >
                              {t.mode === "online" ? (
                                <Laptop className="h-2.5 w-2.5 mr-0.5" />
                              ) : (
                                <MapPin className="h-2.5 w-2.5 mr-0.5" />
                              )}
                              {t.mode}
                            </Badge>
                          )}
                        </div>
                      </td>

                      {/* Module Completion */}
                      <td className="px-5 py-3.5">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <ProgressBar value={progressPct} className="w-20" />
                            <span className="text-xs font-bold text-[#233047]">{progressPct}%</span>
                          </div>
                          <p className="text-[10px] text-[#8C7A70]">
                            {compMods}/{totalMods} modules completed
                          </p>
                        </div>
                      </td>

                      {/* Quiz Average */}
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={cn(
                              "text-xs font-bold",
                              quizAvg < 60 ? "text-red-600" : "text-[#233047]"
                            )}
                          >
                            {quizAvg}%
                          </span>
                          {quizAvg < 60 && (
                            <Badge tone="red" className="text-[9px] px-1 py-0 font-bold">
                              Low
                            </Badge>
                          )}
                        </div>
                      </td>

                      {/* Attendance */}
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={cn(
                              "text-xs font-bold",
                              attendancePct < 75 ? "text-red-600" : "text-[#233047]"
                            )}
                          >
                            {attendancePct}%
                          </span>
                          {attendancePct < 75 && (
                            <Badge tone="red" className="text-[9px] px-1 py-0 font-bold">
                              Irregular
                            </Badge>
                          )}
                        </div>
                      </td>

                      {/* At-Risk Status */}
                      <td className="px-5 py-3.5">
                        {t.isAtRisk ? (
                          <Badge tone="red" className="text-[11px] font-semibold px-2 py-0.5">
                            <AlertTriangle className="h-3 w-3 mr-1" /> At Risk
                          </Badge>
                        ) : (
                          <Badge tone="green" className="text-[11px] font-semibold px-2 py-0.5">
                            <CheckCircle2 className="h-3 w-3 mr-1" /> On Track
                          </Badge>
                        )}
                      </td>

                      {/* Action */}
                      <td className="px-5 py-3.5 text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenDetail(t.id, t.batchId);
                          }}
                          className="h-8 px-2.5 text-xs font-semibold text-[#DE896A] hover:bg-[#FBECE7] rounded-lg cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5 mr-1" /> Inspect
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination Controls */}
          {pagination && pagination.total > 0 && (
            <div className="border-t border-[#F0EAE6] p-4">
              <Pagination
                page={page}
                totalPages={pagination.totalPages}
                total={pagination.total}
                limit={limit}
                hasPreviousPage={pagination.hasPreviousPage}
                hasNextPage={pagination.hasNextPage}
                onPageChange={setPage}
                itemLabel="trainees"
                loading={loadingTrainees}
              />
            </div>
          )}
        </Card>
      )}

      {/* Trainee Detail Modal */}
      <Dialog open={isModalOpen} onOpenChange={(open) => !open && handleCloseModal()}>
        <DialogContent className="max-w-xl p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-[#233047]">
              Trainee Performance Profile
            </DialogTitle>
            <DialogDescription className="text-xs text-[#8C7A70]">
              Verified metrics and completion records from backend evaluation engines.
            </DialogDescription>
          </DialogHeader>

          {loadingDetail ? (
            <div className="py-8">
              <PageLoader label="Loading trainee metrics..." />
            </div>
          ) : detailError ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-center">
              <AlertCircle className="h-6 w-6 text-red-600 mx-auto mb-2" />
              <p className="text-xs font-semibold text-red-800">{detailError}</p>
              <Button
                size="sm"
                onClick={() => selectedTraineeId && handleOpenDetail(selectedTraineeId, selectedTraineeBatchId)}
                className="mt-3 bg-[#DE896A] text-white text-xs rounded-xl"
              >
                Retry
              </Button>
            </div>
          ) : detailData ? (
            <div className="space-y-4 pt-2">
              {/* Profile Card */}
              <div className="flex items-center justify-between gap-3 rounded-xl border border-[#F0EAE6] bg-[#FFFBF9] p-4">
                <div className="flex items-center gap-3">
                  <Avatar
                    initials={
                      detailData.trainee.name
                        ?.split(" ")
                        .filter(Boolean)
                        .map((n) => n[0])
                        .slice(0, 2)
                        .join("")
                        .toUpperCase() || "TR"
                    }
                    className="h-12 w-12 text-sm font-bold bg-[#FBECE7] text-[#DE896A]"
                  />
                  <div>
                    <h3 className="text-sm font-bold text-[#233047]">{detailData.trainee.name}</h3>
                    <p className="text-xs text-[#8C7A70] flex items-center gap-1 mt-0.5">
                      <Mail className="h-3 w-3 text-[#B7A79D]" /> {detailData.trainee.email}
                    </p>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <Badge tone="green" className="text-[11px] font-semibold">
                    {detailData.trainee.status || "Active"}
                  </Badge>
                  {detailData.risk.isAtRisk && (
                    <Badge tone="red" className="text-[10px] font-bold">
                      <AlertTriangle className="h-3 w-3 mr-1" /> AT RISK
                    </Badge>
                  )}
                </div>
              </div>

              {/* Course & Batch Context */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-[#F0EAE6] bg-white p-3.5 flex items-start gap-3">
                  <div className="h-8 w-8 rounded-lg bg-[#FBECE7] text-[#DE896A] flex items-center justify-center shrink-0">
                    <BookOpen className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#B7A79D]">Course</p>
                    <p className="text-xs font-bold text-[#233047] truncate">
                      {detailData.course.name || "Unassigned"}
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-[#F0EAE6] bg-white p-3.5 flex items-start gap-3">
                  <div className="h-8 w-8 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
                    <Layers className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#B7A79D]">Cohort Batch</p>
                    <p className="text-xs font-bold text-[#233047] truncate">
                      {detailData.batch.name || "Unassigned"}
                    </p>
                  </div>
                </div>
              </div>

              {/* Metrics Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* Module Completion */}
                <div className="rounded-xl border border-[#F0EAE6] bg-white p-3.5 space-y-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#B7A79D]">
                    Curriculum Progress
                  </p>
                  <div className="flex items-baseline justify-between">
                    <span className="text-lg font-black text-[#233047]">
                      {detailData.progress.percentage}%
                    </span>
                    <span className="text-[11px] font-semibold text-[#8C7A70]">
                      {detailData.progress.completed}/{detailData.progress.total}
                    </span>
                  </div>
                  <ProgressBar value={detailData.progress.percentage} />
                </div>

                {/* Quiz Average */}
                <div className="rounded-xl border border-[#F0EAE6] bg-white p-3.5 space-y-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#B7A79D]">
                    Average Quiz Score
                  </p>
                  <div className="flex items-baseline justify-between">
                    <span
                      className={cn(
                        "text-lg font-black",
                        detailData.quiz.score < 60 ? "text-red-600" : "text-[#233047]"
                      )}
                    >
                      {detailData.quiz.score}%
                    </span>
                    <Badge
                      tone={detailData.quiz.score >= 60 ? "green" : "red"}
                      className="text-[10px] px-1.5 py-0"
                    >
                      {detailData.quiz.score >= 60 ? "Passed" : "Needs Review"}
                    </Badge>
                  </div>
                  <p className="text-[10px] text-[#8C7A70]">Passing benchmark: 60%</p>
                </div>

                {/* Attendance */}
                <div className="rounded-xl border border-[#F0EAE6] bg-white p-3.5 space-y-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#B7A79D]">
                    Attendance Rate
                  </p>
                  <div className="flex items-baseline justify-between">
                    <span
                      className={cn(
                        "text-lg font-black",
                        detailData.attendance.percentage < 75 ? "text-red-600" : "text-[#233047]"
                      )}
                    >
                      {detailData.attendance.percentage}%
                    </span>
                    <Badge
                      tone={detailData.attendance.percentage >= 75 ? "green" : "red"}
                      className="text-[10px] px-1.5 py-0"
                    >
                      {detailData.attendance.percentage >= 75 ? "Regular" : "Irregular"}
                    </Badge>
                  </div>
                  <p className="text-[10px] text-[#8C7A70]">Minimum threshold: 75%</p>
                </div>
              </div>

              {/* Risk Factor Callout */}
              {detailData.risk.isAtRisk && (
                <div className="rounded-xl border border-red-200 bg-red-50/90 p-3.5">
                  <p className="text-xs font-bold text-red-700 flex items-center gap-1.5">
                    <AlertTriangle className="h-4 w-4 text-red-600" />
                    <span>Risk Diagnostic</span>
                  </p>
                  <p className="text-xs text-red-800 font-medium mt-1">
                    {detailData.risk.reason || "Performance is below required benchmarks in attendance or quizzes."}
                  </p>
                </div>
              )}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function TrainerTraineesPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6">
          <PageLoader label="Loading Trainee Directory..." />
        </div>
      }
    >
      <TraineesContent />
    </Suspense>
  );
}
