"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import {
  Layers,
  Calendar,
  Users,
  Laptop,
  MapPin,
  Search,
  X,
  AlertCircle,
  RefreshCw,
  BookOpen,
  ArrowRight,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { ProgressBar } from "@/components/ui/ProgressBar";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/Select";
import { Pagination } from "@/components/ui/Pagination";
import { getTrainerBatchesApi } from "@/services/api/trainerBatchesApi";
import { getTrainerFiltersApi } from "@/services/api/trainerCoursesApi";
import type { TrainerBatchItem } from "@/services/types/trainerBatches.types";
import type { CourseFilterItem, PaginationMetadata } from "@/services/types/trainerCourses.types";
import { cleanDisplayString } from "@/lib/utils";

function formatDate(dateStr?: string | null): string {
  if (!dateStr) return "Not scheduled";
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return String(dateStr);
    return d.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return String(dateStr);
  }
}

function BatchesContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [batches, setBatches] = useState<TrainerBatchItem[]>([]);
  const [courses, setCourses] = useState<CourseFilterItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingFilters, setLoadingFilters] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters & Pagination initialized from URL
  const initialSearch = searchParams.get("search") || "";
  const initialCourse = searchParams.get("courseId") || "all";
  const initialMode = searchParams.get("mode") || "all";
  const initialPage = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);

  const [searchQuery, setSearchQuery] = useState(initialSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(initialSearch);
  const [selectedCourseFilter, setSelectedCourseFilter] = useState(initialCourse);
  const [selectedModeFilter, setSelectedModeFilter] = useState(initialMode);
  const [page, setPage] = useState<number>(initialPage);
  const limit = 9;
  const [pagination, setPagination] = useState<PaginationMetadata | null>(null);

  const isFirstMountRef = useRef(true);

  // Load course filter options once
  useEffect(() => {
    let mounted = true;
    setLoadingFilters(true);
    getTrainerFiltersApi()
      .then(({ courses: coursesRes }) => {
        if (mounted) {
          setCourses(Array.isArray(coursesRes) ? coursesRes : []);
        }
      })
      .catch((err) => console.error("Failed to load course filters:", err))
      .finally(() => {
        if (mounted) setLoadingFilters(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  // Debounce search query and reset page to 1
  useEffect(() => {
    if (isFirstMountRef.current) {
      isFirstMountRef.current = false;
      return;
    }
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Synchronize URL search params with active filters
  useEffect(() => {
    const next = new URLSearchParams();
    if (debouncedSearch.trim()) next.set("search", debouncedSearch.trim());
    if (selectedCourseFilter && selectedCourseFilter !== "all") {
      next.set("courseId", selectedCourseFilter);
    }
    if (selectedModeFilter && selectedModeFilter !== "all") {
      next.set("mode", selectedModeFilter);
    }
    if (page > 1) next.set("page", String(page));

    const nextQuery = next.toString();
    const currentQuery = searchParams.toString();
    if (nextQuery !== currentQuery) {
      router.replace(`${pathname}${nextQuery ? `?${nextQuery}` : ""}`, { scroll: false });
    }
  }, [debouncedSearch, selectedCourseFilter, selectedModeFilter, page, pathname, router, searchParams]);

  // Sync external URL changes back to state
  useEffect(() => {
    const urlSearch = searchParams.get("search") || "";
    const urlCourse = searchParams.get("courseId") || "all";
    const urlMode = searchParams.get("mode") || "all";
    const urlPage = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);

    if (urlSearch !== debouncedSearch) {
      setSearchQuery(urlSearch);
      setDebouncedSearch(urlSearch);
    }
    if (urlCourse !== selectedCourseFilter) {
      setSelectedCourseFilter(urlCourse);
    }
    if (urlMode !== selectedModeFilter) {
      setSelectedModeFilter(urlMode);
    }
    if (urlPage !== page) {
      setPage(urlPage);
    }
  }, [searchParams]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleCourseChange = (newCourseId: string) => {
    setPage(1);
    setSelectedCourseFilter(newCourseId);
  };

  const handleModeChange = (newMode: string) => {
    setPage(1);
    setSelectedModeFilter(newMode);
  };

  const fetchBatches = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await getTrainerBatchesApi({
        courseId: selectedCourseFilter !== "all" ? selectedCourseFilter : undefined,
        mode: selectedModeFilter !== "all" ? selectedModeFilter : undefined,
        search: debouncedSearch.trim() || undefined,
        page,
        limit,
      });

      if (res.success && Array.isArray(res.data)) {
        setBatches(res.data);
        if (res.pagination) {
          setPagination(res.pagination);
        }
      } else {
        setBatches([]);
      }
    } catch (err: unknown) {
      console.error("Failed to load batches:", err);
      const apiErr = err as { response?: { data?: { message?: string } }; message?: string };
      setError(apiErr?.response?.data?.message || apiErr?.message || "Failed to load batches. Please try again.");
      setBatches([]);
    } finally {
      setLoading(false);
    }
  }, [selectedCourseFilter, selectedModeFilter, debouncedSearch, page, limit]);

  useEffect(() => {
    fetchBatches();
  }, [fetchBatches]);

  const courseMap = useMemo(() => {
    const map = new Map<string, CourseFilterItem>();
    courses.forEach((c) => {
      if (c.id) map.set(c.id, c);
    });
    return map;
  }, [courses]);

  // Resolved Human-Readable Dropdown Labels (Never raw UUID)
  const selectedCourseItem = courseMap.get(selectedCourseFilter);
  const selectedCourseLabel =
    selectedCourseFilter === "all"
      ? (courses.length > 0 ? `All Courses (${courses.length})` : "All Courses")
      : selectedCourseItem
      ? cleanDisplayString(selectedCourseItem.courseName || selectedCourseItem.name)
      : loadingFilters
      ? "Loading courses..."
      : "Selected Course";

  const selectedModeLabel =
    selectedModeFilter === "all"
      ? "All Modes"
      : selectedModeFilter === "online"
      ? "Online"
      : selectedModeFilter === "offline"
      ? "Offline"
      : "Delivery Mode";

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    selectedCourseFilter !== "all" ||
    selectedModeFilter !== "all" ||
    page > 1;

  const resetFilters = () => {
    setSearchQuery("");
    setDebouncedSearch("");
    setSelectedCourseFilter("all");
    setSelectedModeFilter("all");
    setPage(1);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#233047]">Assigned Batches</h1>
        <p className="mt-1 text-sm text-[#8C7A70]">
          Manage and review all cohorts and training batches assigned to your instructional account.
        </p>
      </div>

      {/* Search and Filters Toolbar */}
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
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search batches by cohort name or course..."
              aria-label="Search batches by cohort name or course"
              className="h-10 w-full rounded-xl border-[#F0EAE6] bg-[#FFFBF9] pl-10 pr-9 text-xs font-medium text-[#233047] placeholder:text-[#B7A79D] focus:border-[#DE896A] focus:bg-white focus:ring-2 focus:ring-[#DE896A]/20 transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#8C7A70] hover:text-[#233047] cursor-pointer"
                title="Clear search"
                aria-label="Clear search"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          {/* Filter Dropdowns and Actions */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Course Filter */}
            <div className="w-full sm:w-64 lg:w-72">
              <Select value={selectedCourseFilter} onValueChange={handleCourseChange}>
                <SelectTrigger className="h-10 rounded-xl border-[#F0EAE6] bg-white text-xs font-semibold text-[#233047] shadow-xs focus:ring-[#DE896A]/20">
                  <SelectValue placeholder="Filter by Course">
                    {selectedCourseLabel}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent className="w-full min-w-[260px] max-w-[380px]">
                  <SelectItem value="all">
                    All Courses ({courses.length})
                  </SelectItem>
                  {courses.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {cleanDisplayString(c.courseName || c.name || "Course")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Mode Filter */}
            <div className="w-full sm:w-36">
              <Select value={selectedModeFilter} onValueChange={handleModeChange}>
                <SelectTrigger className="h-10 rounded-xl border-[#F0EAE6] bg-white text-xs font-semibold text-[#233047] shadow-xs focus:ring-[#DE896A]/20">
                  <SelectValue placeholder="Delivery Mode">
                    {selectedModeLabel}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Modes</SelectItem>
                  <SelectItem value="online">Online</SelectItem>
                  <SelectItem value="offline">Offline</SelectItem>
                </SelectContent>
              </Select>
            </div>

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

      {/* Batches Content Grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="overflow-hidden rounded-2xl border border-[#F0EAE6] bg-white p-5 shadow-xs animate-pulse space-y-4"
            >
              <div className="flex justify-between items-start">
                <div className="space-y-1.5 flex-1 pr-3">
                  <div className="h-5 w-40 rounded bg-[#FAF7F5]" />
                  <div className="h-3.5 w-28 rounded bg-[#FAF7F5]" />
                </div>
                <div className="h-5 w-16 rounded-full bg-[#FAF7F5]" />
              </div>
              <div className="h-4 w-32 rounded bg-[#FAF7F5]" />
              <div className="h-20 rounded-xl bg-[#FAF7F5]" />
              <div className="flex justify-between pt-2 border-t border-[#F0EAE6]">
                <div className="h-8 w-24 rounded-xl bg-[#FAF7F5]" />
                <div className="h-8 w-24 rounded-xl bg-[#FAF7F5]" />
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-red-100 bg-red-50/50 p-6 text-center">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-red-100 text-red-600">
            <AlertCircle className="h-5 w-5" />
          </div>
          <p className="mt-2 text-sm font-medium text-red-800">{error}</p>
          <div className="mt-4 flex justify-center">
            <Button
              onClick={fetchBatches}
              className="inline-flex items-center gap-2 rounded-xl bg-[#DE896A] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#C87556] transition-colors"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Retry
            </Button>
          </div>
        </div>
      ) : batches.length === 0 ? (
        hasActiveFilters ? (
          <div className="rounded-2xl border border-[#F0EAE6] bg-white p-12 text-center shadow-xs">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#FAF7F5] text-[#DE896A]">
              <Search className="h-6 w-6" />
            </div>
            <h3 className="mt-3 text-base font-bold text-[#233047]">No matching batches found</h3>
            <p className="mt-1 text-xs text-[#8C7A70]">
              Try adjusting your search query, course filter, or delivery mode.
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
              <Layers className="h-6 w-6" />
            </div>
            <h3 className="mt-3 text-base font-bold text-[#233047]">No batches currently assigned</h3>
            <p className="mt-1 text-xs text-[#8C7A70]">
              No cohorts have been assigned to your trainer profile yet.
            </p>
          </div>
        )
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {batches.map((b) => {
              const courseName =
                b.courseName || (b.courseId && courseMap.get(b.courseId)?.courseName) || "";
              const rawDeliveryMode = (b.deliveryMode || "online").toLowerCase().trim();
              const deliveryModes =
                rawDeliveryMode === "both" ? ["online", "offline"] : [rawDeliveryMode];
              const traineeCount = Number(b.traineeCount || 0);
              const progressVal = Number(b.progress || 0);

              return (
                <div
                  key={b.id}
                  className="flex flex-col justify-between rounded-2xl border border-[#F0EAE6] bg-white p-5 shadow-xs hover:shadow-md transition-all duration-200"
                >
                  <div className="space-y-3.5">
                    {/* Batch Header: Name & Mode Badges */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <h3 className="text-base font-bold text-[#233047] truncate" title={b.batchName}>
                          {b.batchName}
                        </h3>
                        <div className="mt-1 flex items-center gap-1.5 text-xs text-[#8C7A70]">
                          <Calendar className="h-3.5 w-3.5 text-[#DE896A] shrink-0" />
                          <span>
                            {formatDate(b.startDate)} &ndash; {formatDate(b.endDate)}
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1 shrink-0 scale-95 origin-top-right">
                        {deliveryModes.map((dm) => (
                          <Badge
                            key={dm}
                            tone={dm === "online" ? "blue" : "amber"}
                            className="shrink-0"
                          >
                            {dm === "online" ? (
                              <Laptop className="h-3 w-3 mr-1" />
                            ) : (
                              <MapPin className="h-3 w-3 mr-1" />
                            )}
                            {dm === "online" ? "Online" : "Offline"}
                          </Badge>
                        ))}
                      </div>
                    </div>

                    {/* Trainees Count & Status */}
                    <div className="flex items-center justify-between text-xs font-semibold text-[#8C7A70]">
                      <div className="flex items-center gap-1.5">
                        <Users className="h-3.5 w-3.5 text-[#DE896A]" />
                        <span>
                          {traineeCount} {traineeCount === 1 ? "trainee" : "trainees"} enrolled
                        </span>
                      </div>
                      <Badge
                        tone={b.status === "active" ? "green" : "neutral"}
                        className="text-[11px] font-semibold"
                      >
                        {b.status === "active" ? "Active" : "Completed"}
                      </Badge>
                    </div>

                    {/* Allocated Course Block */}
                    <div className="rounded-xl border border-[#F0EAE6] bg-[#FFFBF9] p-3 transition-colors">
                      <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#B7A79D] mb-1">
                        <BookOpen className="h-3 w-3 text-[#DE896A]" />
                        <span>Allocated Course</span>
                      </div>

                      {courseName && b.courseId ? (
                        <Link
                          href={`/trainer/content/modules?courseId=${encodeURIComponent(b.courseId)}&batchId=${encodeURIComponent(b.id)}`}
                          className="group block space-y-1"
                          title="Click to view modules and course content"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-bold text-[#233047] group-hover:text-[#DE896A] transition-colors line-clamp-1">
                              {cleanDisplayString(courseName)}
                            </p>
                            <ArrowRight className="h-3.5 w-3.5 text-[#DE896A] opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                          </div>
                          <p className="pt-0.5 text-[11px] font-semibold text-[#DE896A] group-hover:underline inline-flex items-center gap-1">
                            Manage Curriculum &rarr;
                          </p>
                        </Link>
                      ) : (
                        <p className="text-xs font-medium text-[#8C7A70] italic">
                          No course allocated
                        </p>
                      )}
                    </div>

                    {/* Progress Bar (Only when backend provides progress metric) */}
                    {progressVal > 0 && (
                      <div className="space-y-1.5 pt-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[#8C7A70] font-medium">Batch Progress</span>
                          <span className="font-bold text-[#233047]">{progressVal}%</span>
                        </div>
                        <ProgressBar value={progressVal} />
                      </div>
                    )}
                  </div>

                  {/* Batch Footer Actions */}
                  <div className="mt-4 pt-3 border-t border-[#F0EAE6] flex items-center justify-between gap-2">
                    <Link
                      href={`/trainer/trainees?batchId=${encodeURIComponent(b.id)}`}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#DE896A] hover:text-[#C87556] transition-colors px-2 py-1 rounded-lg hover:bg-[#FBECE7]"
                    >
                      <Users className="h-3.5 w-3.5" /> View Trainees
                    </Link>

                    {b.courseId && (
                      <Link
                        href={`/trainer/content/modules?courseId=${encodeURIComponent(b.courseId)}&batchId=${encodeURIComponent(b.id)}`}
                      >
                        <Button
                          size="sm"
                          className="bg-[#DE896A] hover:bg-[#C87556] text-white text-xs px-3 py-1.5 rounded-xl font-semibold shadow-xs"
                        >
                          Course Content
                        </Button>
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination Controls */}
          {!loading && pagination && pagination.total > 0 && (
            <Pagination
              page={page}
              totalPages={pagination.totalPages}
              total={pagination.total}
              limit={limit}
              hasPreviousPage={pagination.hasPreviousPage}
              hasNextPage={pagination.hasNextPage}
              onPageChange={setPage}
              itemLabel="batches"
              loading={loading}
            />
          )}
        </div>
      )}
    </div>
  );
}

export default function TrainerBatchesPage() {
  return (
    <Suspense
      fallback={
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3 animate-pulse p-4">
          <div className="h-64 rounded-2xl bg-white/60" />
          <div className="h-64 rounded-2xl bg-white/60" />
          <div className="h-64 rounded-2xl bg-white/60" />
        </div>
      }
    >
      <BatchesContent />
    </Suspense>
  );
}
