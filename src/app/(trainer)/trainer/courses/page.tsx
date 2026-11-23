"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Layers,
  Clock,
  BookOpen,
  Play,
  AlertCircle,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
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
  getTrainerCoursesApi,
  getTrainerFiltersApi,
} from "@/services/api/trainerCoursesApi";
import type {
  TrainerCourseItem,
  CourseFilterItem,
  BatchFilterItem,
  PaginationMetadata,
} from "@/services/types/trainerCourses.types";
import { Pagination } from "@/components/ui/Pagination";
import { cleanDisplayString } from "@/lib/utils";

function cleanCourseTitle(name: string): string {
  if (!name) return "Course";
  return name
    .replace(/\s*-\s*cid-[a-zA-Z0-9_-]+/gi, "")
    .replace(/\s*-\s*[0-9a-fA-F-]{36}/gi, "")
    .replace(/^cid-[a-zA-Z0-9_-]+\s*/gi, "")
    .trim();
}

function getCourseImage(courseName: string, index: number, serverImage?: string): string {
  if (serverImage && (serverImage.startsWith("http") || serverImage.startsWith("/"))) {
    return serverImage;
  }
  const name = (courseName || "").toLowerCase();
  if (name.includes("associate") && !name.includes("developer")) return "/assets/1.png";
  if (name.includes("developer")) return "/assets/2.png";
  if (name.includes("architect")) return "/assets/3.png";
  if (name.includes("foundation")) return "/assets/1.png";
  const list = ["/assets/1.png", "/assets/2.png", "/assets/3.png", "/assets/4.png"];
  return list[index % list.length];
}

function getCourseLevel(courseName: string, levelStr?: string): { label: string; className: string } {
  const name = (courseName || "").toLowerCase();
  if (levelStr && !levelStr.toLowerCase().startsWith("cid-") && !levelStr.includes("-") && levelStr.trim()) {
    return {
      label: levelStr,
      className: "border-sky-200 text-sky-600 bg-sky-50/80",
    };
  }
  if (name.includes("foundation") || name.includes("associate")) {
    return {
      label: "Foundation",
      className: "border-sky-200 text-sky-600 bg-sky-50/80",
    };
  }
  if (name.includes("developer")) {
    return {
      label: "Intermediate",
      className: "border-amber-200 text-amber-700 bg-amber-50/80",
    };
  }
  if (name.includes("architect")) {
    return {
      label: "Professional",
      className: "border-purple-200 text-purple-700 bg-purple-50/80",
    };
  }
  return {
    label: "Foundation",
    className: "border-sky-200 text-sky-600 bg-sky-50/80",
  };
}

function getCourseStatus(progress: number, batchCount: number): { label: string; className: string } {
  if (progress === 100) {
    return {
      label: "Completed",
      className: "border-emerald-200 text-emerald-700 bg-emerald-50/80",
    };
  }
  if (batchCount > 0 || progress > 0) {
    return {
      label: "In Progress",
      className: "border-[#FADCD1] text-[#DE896A] bg-[#FFF6F2]",
    };
  }
  return {
    label: "Scheduled",
    className: "border-slate-200 text-slate-600 bg-slate-50",
  };
}

function getCourseSubtitle(c: TrainerCourseItem): string {
  if (c.description && c.description.trim()) {
    return c.description.trim();
  }
  return "Comprehensive training program covering core concepts and hands-on skills";
}

function CoursesContent() {
  const searchParams = useSearchParams();

  const [courses, setCourses] = useState<TrainerCourseItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [filterCourses, setFilterCourses] = useState<CourseFilterItem[]>([]);
  const [filterBatches, setFilterBatches] = useState<BatchFilterItem[]>([]);

  const initialSearch = searchParams?.get("search") || "";
  const initialCourse = searchParams?.get("courseId") || "all";
  const initialBatch = searchParams?.get("batchId") || "all";
  const initialPage = Math.max(1, parseInt(searchParams?.get("page") || "1", 10) || 1);

  const [searchQuery, setSearchQuery] = useState(initialSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(initialSearch);
  const [selectedCourseFilter, setSelectedCourseFilter] = useState(initialCourse);
  const [selectedBatchFilter, setSelectedBatchFilter] = useState(initialBatch);
  const [page, setPage] = useState<number>(initialPage);
  const limit = 6;
  const [pagination, setPagination] = useState<PaginationMetadata | null>(null);

  const isFirstMountRef = useRef(true);

  useEffect(() => {
    getTrainerFiltersApi()
      .then((data) => {
        setFilterCourses(data?.courses || []);
        setFilterBatches(data?.batches || []);
      })
      .catch((err) => console.error("Failed to load course/batch filter options:", err));
  }, []);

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

  const availableBatches = useMemo(() => {
    if (selectedCourseFilter === "all") return filterBatches;
    return filterBatches.filter((b) => b.courseId === selectedCourseFilter);
  }, [filterBatches, selectedCourseFilter]);

  const handleCourseChange = (newCourseId: string) => {
    setPage(1);
    setSelectedCourseFilter(newCourseId);
    if (newCourseId !== "all" && selectedBatchFilter !== "all") {
      const batchExists = filterBatches.some(
        (b) => b.id === selectedBatchFilter && b.courseId === newCourseId
      );
      if (!batchExists) {
        setSelectedBatchFilter("all");
      }
    }
  };

  const handleBatchChange = (newBatchId: string) => {
    setPage(1);
    setSelectedBatchFilter(newBatchId);
    if (newBatchId !== "all") {
      const parentBatch = filterBatches.find((b) => b.id === newBatchId);
      if (parentBatch?.courseId) {
        setSelectedCourseFilter(parentBatch.courseId);
      }
    }
  };

  const fetchCourses = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await getTrainerCoursesApi({
        page,
        limit,
        search: debouncedSearch.trim() || undefined,
        courseId: selectedCourseFilter !== "all" ? selectedCourseFilter : undefined,
        batchId: selectedBatchFilter !== "all" ? selectedBatchFilter : undefined,
      });

      if (res.success && Array.isArray(res.courses)) {
        setCourses(res.courses);
        if (res.pagination) {
          setPagination(res.pagination);
        }
      } else {
        setCourses([]);
      }
    } catch (err: any) {
      console.error("Failed to load trainer courses:", err);
      setError(
        err?.response?.data?.message ||
          "Failed to load assigned courses. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, [page, limit, debouncedSearch, selectedCourseFilter, selectedBatchFilter]);

  useEffect(() => {
    fetchCourses();
  }, [fetchCourses]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    selectedCourseFilter !== "all" ||
    selectedBatchFilter !== "all" ||
    page > 1;

  const resetFilters = () => {
    setSearchQuery("");
    setDebouncedSearch("");
    setSelectedCourseFilter("all");
    setSelectedBatchFilter("all");
    setPage(1);
  };

  return (
    <div className="space-y-6">
      {/* Search and Filters Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-[#F0EAE6] bg-white p-4 shadow-xs">
        {/* Search Bar */}
        <div className="relative flex-1 min-w-[240px]">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#8C7A70]"
          />
          <Input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search courses or batches..."
            aria-label="Search courses or batches"
            className="h-10 w-full rounded-xl border-[#F0EAE6] bg-[#FFFBF9] pl-10 pr-9 text-xs font-medium text-[#233047] placeholder:text-[#B7A79D] focus:border-[#DE896A] focus:bg-white focus:ring-2 focus:ring-[#DE896A]/20 transition-all"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#8C7A70] hover:text-[#233047]"
              title="Clear search"
              aria-label="Clear search"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>

        {/* Filter Controls using Select */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Course Filter */}
          <div className="w-[180px]">
            <Select value={selectedCourseFilter} onValueChange={handleCourseChange}>
              <SelectTrigger className="h-9 rounded-xl border-[#F0EAE6] bg-[#FFFBF9] text-xs font-medium text-[#233047] hover:border-[#DE896A]/40 focus:ring-[#DE896A]/20">
                <SelectValue placeholder="Filter by Course">
                  {selectedCourseFilter === "all"
                    ? `All Courses (${filterCourses.length})`
                    : (() => {
                        const c = filterCourses.find((item) => item.id === selectedCourseFilter);
                        return c ? cleanCourseTitle(c.courseName || c.name || "") : undefined;
                      })()}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Courses ({filterCourses.length})</SelectItem>
                {filterCourses.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {cleanCourseTitle(c.courseName || c.name || "")}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Batch Filter */}
          <div className="w-[180px]">
            <Select value={selectedBatchFilter} onValueChange={handleBatchChange}>
              <SelectTrigger className="h-9 rounded-xl border-[#F0EAE6] bg-[#FFFBF9] text-xs font-medium text-[#233047] hover:border-[#DE896A]/40 focus:ring-[#DE896A]/20">
                <SelectValue placeholder="Filter by Batch">
                  {selectedBatchFilter === "all"
                    ? `All Batches (${availableBatches.length})`
                    : (() => {
                        const b = availableBatches.find((item) => item.id === selectedBatchFilter);
                        return b ? cleanDisplayString(b.batchName || b.name || "") : undefined;
                      })()}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Batches ({availableBatches.length})</SelectItem>
                {availableBatches.map((b) => (
                  <SelectItem key={b.id} value={b.id}>
                    {cleanDisplayString(b.batchName || b.name || "")}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Reset Filters Button */}
          {hasActiveFilters && (
            <button
              onClick={resetFilters}
              className="rounded-xl border border-[#FADCD1] bg-[#FFF6F2] px-3 py-2 text-xs font-semibold text-[#DE896A] hover:bg-[#FCEEE8] transition-colors"
            >
              Reset Filters
            </button>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      {loading ? (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="overflow-hidden rounded-2xl border border-[#F0EAE6] bg-white p-6 shadow-sm shadow-black/[0.02] animate-pulse space-y-4"
            >
              <div className="flex justify-between">
                <div className="h-6 w-24 rounded-full bg-[#FAF7F5]" />
                <div className="h-6 w-24 rounded-full bg-[#FAF7F5]" />
              </div>
              <div className="mx-auto h-40 w-40 rounded-xl bg-[#FAF7F5]" />
              <div className="space-y-2">
                <div className="h-4 w-48 rounded bg-[#FAF7F5]" />
                <div className="h-6 w-3/4 rounded bg-[#FAF7F5]" />
                <div className="h-4 w-full rounded bg-[#FAF7F5]" />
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
            <button
              onClick={fetchCourses}
              className="inline-flex items-center gap-2 rounded-xl bg-[#DE896A] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#c97455] transition-colors"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Retry
            </button>
          </div>
        </div>
      ) : courses.length === 0 ? (
        hasActiveFilters ? (
          <div className="rounded-2xl border border-[#F0EAE6] bg-white p-12 text-center shadow-sm">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#FAF7F5] text-[#DE896A]">
              <Search className="h-6 w-6" />
            </div>
            <h3 className="mt-3 text-base font-bold text-[#233047]">No matching courses found.</h3>
            <p className="mt-1 text-xs text-[#8C7A70]">
              Try adjusting your search query or filter options.
            </p>
            <div className="mt-4 flex justify-center">
              <button
                onClick={resetFilters}
                className="rounded-xl bg-[#DE896A] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#C87556] transition-colors"
              >
                Reset Filters
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-[#F0EAE6] bg-white p-12 text-center shadow-sm">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#FAF7F5] text-[#DE896A]">
              <Layers className="h-6 w-6" />
            </div>
            <h3 className="mt-3 text-base font-bold text-[#233047]">No assigned courses found.</h3>
            <p className="mt-1 text-xs text-[#8C7A70]">
              You have not been assigned to any courses yet. Please contact your system administrator.
            </p>
          </div>
        )
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {courses.map((c, idx) => {
              const courseBatches = c.batches || [];
              const progress = Number(c.progress || 0);
              const status = getCourseStatus(progress, courseBatches.length);
              const level = getCourseLevel(c.name, c.level);
              const imageSrc = getCourseImage(c.name, idx, c.image);
              const cleanTitle = cleanCourseTitle(c.name);
              const subtitle = getCourseSubtitle(c);

              return (
                <div
                  key={c.id}
                  className="flex flex-col justify-between rounded-2xl border border-[#F0EAE6] bg-white p-5 shadow-sm shadow-black/[0.03] transition-all duration-200 hover:shadow-md"
                >
                  <div>
                    {/* Top Bar: Status pill (left) & Level pill (right) */}
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center rounded-full border px-3 py-0.5 text-xs font-semibold ${status.className}`}
                      >
                        {status.label}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-full border px-3 py-0.5 text-xs font-semibold ${level.className}`}
                      >
                        {level.label}
                      </span>
                    </div>

                    {/* Centered Illustration Image */}
                    <div className="my-3 flex h-48 w-full items-center justify-center overflow-hidden relative">
                      <Image
                        src={imageSrc}
                        alt={cleanTitle}
                        width={240}
                        height={192}
                        className="h-full w-auto max-h-48 object-contain transition-transform duration-200 hover:scale-105"
                      />
                    </div>

                    {/* Clean Course Title */}
                    <h3 className="mt-2 text-lg font-bold text-[#233047] leading-snug line-clamp-1">
                      {cleanTitle}
                    </h3>

                    {/* Course Subtitle Description */}
                    <p className="mt-1 text-xs text-[#8C7A70] line-clamp-2 min-h-[32px]">
                      {subtitle}
                    </p>

                    {/* Metadata Row */}
                    <div className="mt-3 flex flex-wrap items-center gap-4 text-xs font-medium text-[#8C7A70]">
                      <span className="flex items-center gap-1.5">
                        <Layers className="h-3.5 w-3.5 text-[#DE896A]" />
                        {c.domains || 0} modules
                      </span>
                      <span className="flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-[#DE896A]" />
                        {c.hours || "4"} hrs
                      </span>
                      <span className="flex items-center gap-1.5">
                        <BookOpen className="h-3.5 w-3.5 text-[#DE896A]" />
                        {courseBatches.length} {courseBatches.length === 1 ? "batch" : "batches"}
                      </span>
                    </div>

                    {/* Progress Bar Section */}
                    <div className="mt-4">
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="font-medium text-[#8C7A70]">Progress</span>
                        <span className="font-bold text-[#233047]">{progress}%</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-[#F5EBE6] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            progress === 100 ? "bg-emerald-500" : "bg-[#DE896A]"
                          }`}
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Primary Action Button */}
                  <div className="mt-5 pt-4 border-t border-[#F0EAE6] flex justify-end">
                    <Button
                      asChild
                      size="sm"
                      className="w-full sm:w-auto bg-[#DE896A] hover:bg-[#C87556] text-white flex items-center justify-center gap-1.5 text-xs px-5 py-2.5 rounded-xl font-semibold shadow-xs transition-all"
                    >
                      <Link href={`/trainer/content/modules?courseId=${c.id}`}>
                        <Play className="h-3.5 w-3.5 fill-white" /> Manage Content
                      </Link>
                    </Button>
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
              itemLabel="courses"
              loading={loading}
            />
          )}
        </div>
      )}
    </div>
  );
}

export default function TrainerCoursesPage() {
  return (
    <React.Suspense
      fallback={
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 p-6 animate-pulse">
          <div className="h-72 rounded-2xl bg-white/60" />
          <div className="h-72 rounded-2xl bg-white/60" />
        </div>
      }
    >
      <CoursesContent />
    </React.Suspense>
  );
}
