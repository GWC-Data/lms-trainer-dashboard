"use client";

import React, { useState, useEffect, useCallback, useMemo, useRef, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Plus,
  Boxes,
  ChevronRight,
  AlertCircle,
  RefreshCw,
  Clock,
  Layers,
  Sparkles,
  RotateCcw,
  Users,
  Search,
  X,
  FileText,
  ArrowLeft,
  Pencil,
  Trash2,
  BookOpen,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Input } from "@/components/ui/Input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/Select";
import {
  getModulesApi,
  getTrainerFiltersApi,
  getTrainerCourseByIdApi,
} from "@/services/api/trainerCoursesApi";
import type {
  BackendModuleItem,
  BatchFilterItem,
  CourseFilterItem,
  PaginationMetadata,
  TrainerCourseDetail,
} from "@/services/types/trainerCourses.types";
import AddModuleModal from "@/components/forms/AddModuleModal";
import EditModuleModal from "@/components/forms/EditModuleModal";
import DeleteModuleModal from "@/components/forms/DeleteModuleModal";
import { Pagination } from "@/components/ui/Pagination";
import { cleanDisplayString } from "@/lib/utils";

function formatUpdatedDate(dateStr: string | null | undefined): string {
  if (!dateStr) return "recently";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return String(dateStr);

  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  if (diffHours < 1) return "just now";
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return "yesterday";
  if (diffDays < 7) return `${diffDays}d ago`;

  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function ModulesContent() {
  const searchParams = useSearchParams();

  const urlCourseId = searchParams?.get("courseId") || "";
  const urlBatchId = searchParams?.get("batchId") || "";
  const urlSearch = searchParams?.get("search") || "";
  const urlPage = Math.max(1, parseInt(searchParams?.get("page") || "1", 10) || 1);

  // Course Details State (when navigated from Manage Content)
  const [courseDetail, setCourseDetail] = useState<TrainerCourseDetail | null>(null);
  const [courseLoading, setCourseLoading] = useState<boolean>(Boolean(urlCourseId));
  const [courseError, setCourseError] = useState<string | null>(null);

  // Modules State
  const [modules, setModules] = useState<BackendModuleItem[]>([]);
  const [batches, setBatches] = useState<BatchFilterItem[]>([]);
  const [courses, setCourses] = useState<CourseFilterItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingRef, setLoadingRef] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modals State
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editingModule, setEditingModule] = useState<BackendModuleItem | null>(null);
  const [deletingModule, setDeletingModule] = useState<BackendModuleItem | null>(null);

  // Filter States
  const [selectedBatchId, setSelectedBatchId] = useState<string>(urlBatchId || "all");
  const [selectedCourseId, setSelectedCourseId] = useState<string>(urlCourseId || "all");
  const [searchQuery, setSearchQuery] = useState(urlSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(urlSearch);
  const [page, setPage] = useState<number>(urlPage);
  const limit = 10;
  const [pagination, setPagination] = useState<PaginationMetadata | null>(null);

  const isFirstMountRef = useRef(true);

  // 1. Fetch Course Details when urlCourseId is provided
  useEffect(() => {
    let mounted = true;
    if (!urlCourseId) {
      setCourseDetail(null);
      setCourseLoading(false);
      setCourseError(null);
      return;
    }

    async function loadCourseDetail() {
      try {
        setCourseLoading(true);
        setCourseError(null);
        const res = await getTrainerCourseByIdApi(urlCourseId);
        if (!mounted) return;

        if (res.success && res.data) {
          setCourseDetail(res.data);
          setSelectedCourseId(urlCourseId);
        } else {
          setCourseError(res.message || "Course not found or access denied.");
        }
      } catch (err: any) {
        if (!mounted) return;
        const status = err?.response?.status;
        if (status === 404 || status === 403 || status === 401) {
          setCourseError(
            err?.response?.data?.message ||
              "Course not found or you are not authorized to manage its curriculum."
          );
        } else {
          setCourseError("Failed to load course details. Please verify your connection.");
        }
      } finally {
        if (mounted) setCourseLoading(false);
      }
    }

    loadCourseDetail();
    return () => {
      mounted = false;
    };
  }, [urlCourseId]);

  // 2. Load filter reference data
  useEffect(() => {
    let mounted = true;
    async function loadReferenceData() {
      try {
        setLoadingRef(true);
        const { courses: coursesRes, batches: batchesRes } = await getTrainerFiltersApi().catch(() => ({
          courses: [] as CourseFilterItem[],
          batches: [] as BatchFilterItem[],
        }));

        if (!mounted) return;
        setBatches(batchesRes);
        setCourses(coursesRes);

        if (urlBatchId && batchesRes.some((b) => b.id === urlBatchId)) {
          setSelectedBatchId(urlBatchId);
          const found = batchesRes.find((b) => b.id === urlBatchId);
          const targetCourseId = found?.courseId;
          if (targetCourseId) {
            setSelectedCourseId(targetCourseId);
          } else {
            setSelectedCourseId("none");
          }
        } else if (urlCourseId && coursesRes.some((c) => c.id === urlCourseId)) {
          setSelectedCourseId(urlCourseId);
          setSelectedBatchId("all");
        }
      } catch (err) {
        // Handled gracefully without crash
      } finally {
        if (mounted) setLoadingRef(false);
      }
    }

    loadReferenceData();
    return () => {
      mounted = false;
    };
  }, [urlBatchId, urlCourseId]);

  // 3. Debounce search query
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

  const selectedBatch = useMemo(
    () => (selectedBatchId === "all" ? null : batches.find((b) => b.id === selectedBatchId) || null),
    [batches, selectedBatchId]
  );

  const selectedCourse = useMemo(() => {
    if (selectedCourseId === "all" || selectedCourseId === "none") return null;
    return courses.find((c) => c.id === selectedCourseId) || null;
  }, [courses, selectedCourseId]);

  const batchResolvedCourseName = useMemo(() => {
    if (!selectedBatch) return null;
    const targetCourseId = selectedBatch.courseId;
    if (targetCourseId) {
      const match = courses.find((c) => c.id === targetCourseId);
      if (match?.name) return cleanDisplayString(match.name);
    }
    return null;
  }, [selectedBatch, courses]);

  const availableBatches = useMemo(() => {
    const effectiveCourseId = urlCourseId || selectedCourseId;
    if (effectiveCourseId === "all" || effectiveCourseId === "none" || !effectiveCourseId) {
      return batches;
    }
    return batches.filter((b) => b.courseId === effectiveCourseId);
  }, [batches, urlCourseId, selectedCourseId]);

  // 4. Fetch Modules for course/batch
  const fetchModules = useCallback(async () => {
    const effectiveCourseId = urlCourseId || selectedCourseId;
    if (effectiveCourseId === "none") {
      setModules([]);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const res = await getModulesApi({
        courseId: effectiveCourseId && effectiveCourseId !== "all" ? effectiveCourseId : undefined,
        batchId: selectedBatchId && selectedBatchId !== "all" ? selectedBatchId : undefined,
        search: debouncedSearch.trim() || undefined,
        page,
        limit,
      });

      if (res.success && Array.isArray(res.modules)) {
        setModules(res.modules);
        if (res.pagination) {
          setPagination(res.pagination);
        }
      } else {
        setModules([]);
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || "Failed to load modules for the selected filter.");
      setModules([]);
    } finally {
      setLoading(false);
    }
  }, [urlCourseId, selectedCourseId, selectedBatchId, debouncedSearch, page, limit]);

  useEffect(() => {
    if (!loadingRef && !courseLoading && !courseError) {
      fetchModules();
    }
  }, [fetchModules, loadingRef, courseLoading, courseError]);

  const handleBatchChange = (newBatchId: string) => {
    setPage(1);
    setSelectedBatchId(newBatchId);
    if (newBatchId !== "all") {
      const found = batches.find((b) => b.id === newBatchId);
      const targetCourseId = found?.courseId;
      if (targetCourseId && !urlCourseId) {
        setSelectedCourseId(targetCourseId);
      }
    }
  };

  const handleCourseChange = (newCourseId: string) => {
    setPage(1);
    setSelectedCourseId(newCourseId);
    if (newCourseId !== "all" && newCourseId !== "none" && selectedBatchId !== "all") {
      const currentBatch = batches.find((b) => b.id === selectedBatchId);
      if (currentBatch && currentBatch.courseId && currentBatch.courseId !== newCourseId) {
        setSelectedBatchId("all");
      }
    }
  };

  const handleClearFilters = () => {
    setSearchQuery("");
    setDebouncedSearch("");
    setSelectedBatchId("all");
    if (!urlCourseId) {
      setSelectedCourseId("all");
    }
    setPage(1);
  };

  // If a specific courseId was passed in URL and failed with 404 or authorization error:
  if (urlCourseId && courseError) {
    return (
      <div className="w-full min-w-0 max-w-full space-y-6">
        <div className="flex items-center gap-2">
          <Link
            href="/trainer/courses"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8C7A70] hover:text-[#DE896A] transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Courses
          </Link>
        </div>

        <Card className="rounded-2xl border-[#F5E2DA] shadow-xs bg-white p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600">
            <AlertCircle className="h-7 w-7" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-[#233047]">
            Course Not Found or Access Denied
          </h2>
          <p className="mt-2 text-xs text-[#8C7A70] max-w-md mx-auto">
            {courseError}
          </p>
          <div className="mt-6 flex justify-center">
            <Button
              asChild
              className="rounded-xl bg-[#DE896A] text-xs font-semibold text-white hover:bg-[#C87556]"
            >
              <Link href="/trainer/courses">
                <ArrowLeft className="mr-1.5 h-4 w-4" /> Return to My Courses
              </Link>
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  const cleanCourseTitle = courseDetail
    ? cleanDisplayString(courseDetail.name || courseDetail.courseName)
    : selectedCourse
    ? cleanDisplayString(selectedCourse.name || selectedCourse.courseName)
    : selectedBatch
    ? cleanDisplayString(selectedBatch.name || selectedBatch.batchName)
    : "All Curriculum Modules";

  const courseDescription =
    courseDetail?.description ||
    (selectedBatch
      ? `Modules assigned to ${cleanDisplayString(selectedBatch.batchName || selectedBatch.name)} · ${batchResolvedCourseName || "No course"}`
      : selectedCourse
      ? "Browse curriculum modules and manage instructional documents."
      : "Browse modules for your assigned curriculum and manage teaching materials.");

  return (
    <div className="w-full min-w-0 max-w-full space-y-6">
      {/* ─────────────────────────────────────────────────────────────────────────
          1. NAVIGATION & HERO CONTEXT BANNER
          ───────────────────────────────────────────────────────────────────────── */}
      {urlCourseId ? (
        // Course-Specific Header (from "Manage Content" in Courses)
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <Link
              href="/trainer/courses"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#F0DED4] bg-white px-3 py-1.5 text-xs font-semibold text-[#8C7A70] hover:text-[#DE896A] hover:border-[#DE896A] transition-colors shadow-2xs"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Courses
            </Link>

            <div className="flex items-center gap-2">
              <Button
                onClick={() => setAddModalOpen(true)}
                className="h-9 rounded-xl bg-[#DE896A] text-xs font-semibold text-white hover:bg-[#C87556] shadow-xs"
              >
                <Plus className="mr-1.5 h-3.5 w-3.5" /> Add Module
              </Button>
            </div>
          </div>

          <div className="relative overflow-hidden rounded-2xl border border-[#F5E2DA] bg-gradient-to-r from-[#FFFBF9] via-[#FFF6F2] to-[#FAF3EF] p-6 shadow-xs">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-2 min-w-0 max-w-3xl">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="border-[#DE896A] text-[#DE896A] bg-[#FFF6F2] font-semibold text-xs">
                    <Sparkles className="mr-1 h-3 w-3" />
                    COURSE CURRICULUM
                  </Badge>

                  {courseDetail?.courseCode && (
                    <Badge variant="secondary" className="font-semibold text-xs uppercase">
                      CODE: {courseDetail.courseCode}
                    </Badge>
                  )}

                  {courseDetail?.deliveryMode && (
                    <Badge variant="outline" className="font-semibold text-xs capitalize text-sky-700 border-sky-200 bg-sky-50">
                      {courseDetail.deliveryMode}
                    </Badge>
                  )}

                  {courseDetail?.hours && (
                    <Badge variant="secondary" className="font-semibold text-xs">
                      <Clock className="mr-1 h-3 w-3 text-[#DE896A]" />
                      {courseDetail.hours} hrs
                    </Badge>
                  )}
                </div>

                <h1 className="text-2xl font-bold tracking-tight text-[#233047] leading-tight">
                  {cleanCourseTitle}
                </h1>
                <p className="text-xs text-[#8C7A70] line-clamp-2 leading-relaxed">
                  {courseDescription}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-3">
                <div className="flex items-center gap-2 rounded-xl border border-[#F5E2DA] bg-white px-3.5 py-2 text-xs font-semibold text-[#233047] shadow-xs">
                  <Layers className="h-4 w-4 text-[#DE896A]" />
                  <span>
                    {modules.length} {modules.length === 1 ? "Module" : "Modules"}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        // General Modules Header & Filter Toolbar
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#3A2A22]">Curriculum Modules</h1>
            <p className="mt-1 text-sm text-[#8C7A70]">
              Browse modules for your assigned courses and batches, and manage teaching materials.
            </p>
          </div>

          {/* Responsive Toolbar with Search, Batch & Course Dropdowns */}
          <div className="flex flex-wrap items-center gap-3">
            {/* Search Input */}
            <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#8C7A70]"
              />
              <Input
                type="text"
                placeholder="Search modules..."
                aria-label="Search modules"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10 pr-9 h-10 rounded-xl border-[#F0DED4] bg-white text-xs font-medium text-[#233047] placeholder:text-[#8C7A70] focus:ring-[#DE896A]/20"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#8C7A70] hover:text-[#3A2A22]"
                  aria-label="Clear search"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>

            {/* Batch Selector Dropdown */}
            <div className="w-full sm:w-48">
              <Select
                value={selectedBatchId}
                onValueChange={handleBatchChange}
                disabled={loadingRef || availableBatches.length === 0}
              >
                <SelectTrigger className="h-10 rounded-xl border-[#F0DED4] bg-white text-xs font-semibold text-[#233047] shadow-xs focus:ring-[#DE896A]/20">
                  <SelectValue placeholder={loadingRef ? "Loading batches..." : "All Batches"}>
                    {selectedBatchId === "all"
                      ? "All Batches"
                      : (() => {
                          const b = availableBatches.find((item) => item.id === selectedBatchId);
                          return b ? cleanDisplayString(b.batchName || b.name) : undefined;
                        })()}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Batches</SelectItem>
                  {availableBatches.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {cleanDisplayString(b.batchName || b.name)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Course Selector Dropdown */}
            <div className="w-full sm:w-56">
              <Select
                value={selectedCourseId}
                onValueChange={handleCourseChange}
                disabled={loadingRef}
              >
                <SelectTrigger className="h-10 rounded-xl border-[#F0DED4] bg-white text-xs font-semibold text-[#233047] shadow-xs focus:ring-[#DE896A]/20">
                  <SelectValue placeholder="All Courses">
                    {selectedCourseId === "all"
                      ? "All Courses"
                      : (() => {
                          const c = courses.find((item) => item.id === selectedCourseId);
                          return c ? cleanDisplayString(c.courseName || c.name) : undefined;
                        })()}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Courses</SelectItem>
                  {courses.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {cleanDisplayString(c.courseName || c.name)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Clear Filters Button */}
            {(searchQuery || selectedBatchId !== "all" || selectedCourseId !== "all" || page > 1) && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleClearFilters}
                className="h-10 rounded-xl border-[#F0DED4] bg-white px-3 text-xs text-[#8C7A70] hover:bg-[#FBECE7] hover:text-[#3A2A22]"
              >
                <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                Clear Filters
              </Button>
            )}

            <Button
              onClick={() => setAddModalOpen(true)}
              className="h-10 rounded-xl bg-[#DE896A] text-xs font-semibold text-white hover:bg-[#C87556] shadow-xs"
            >
              <Plus className="mr-1.5 h-4 w-4" /> New Module
            </Button>
          </div>
        </div>
      )}

      {/* Hero Banner for General Modules View */}
      {!urlCourseId && (
        <div className="relative overflow-hidden rounded-2xl border border-[#F5E2DA] bg-gradient-to-r from-[#FFFBF9] via-[#FFF6F2] to-[#FAF3EF] p-5 shadow-xs">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline" className="border-[#DE896A] text-[#DE896A] bg-[#FFF6F2]">
                  <Sparkles className="mr-1 h-3 w-3" />
                  {selectedBatch ? "BATCH SCOPED" : selectedCourse ? "COURSE SCOPED" : "ALL MODULES"}
                </Badge>

                {selectedBatch && (
                  <Badge variant="secondary">
                    <Users className="mr-1 h-3 w-3" />
                    BATCH: {cleanDisplayString(selectedBatch.batchName || selectedBatch.name)}
                  </Badge>
                )}

                {batchResolvedCourseName ? (
                  <Badge variant="secondary">COURSE: {cleanDisplayString(batchResolvedCourseName)}</Badge>
                ) : selectedCourse ? (
                  <Badge variant="secondary">
                    COURSE: {cleanDisplayString(selectedCourse.courseName || selectedCourse.name)}
                  </Badge>
                ) : selectedBatch ? (
                  <Badge variant="destructive">NO COURSE ASSIGNED</Badge>
                ) : null}
              </div>

              <h2 className="text-xl font-bold text-[#233047] truncate">{cleanCourseTitle}</h2>
              <p className="text-xs text-[#8C7A70] line-clamp-2 max-w-2xl">{courseDescription}</p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <div className="flex items-center gap-1.5 rounded-xl border border-[#F5E2DA] bg-white px-3 py-1.5 text-xs font-semibold text-[#233047] shadow-xs">
                <Layers className="h-3.5 w-3.5 text-[#DE896A]" />
                {modules.length} {modules.length === 1 ? "Module" : "Modules"}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────────────
          2. MODULES LIST CARD
          ───────────────────────────────────────────────────────────────────────── */}
      <Card className="rounded-2xl border-[#F5E2DA] shadow-xs overflow-hidden bg-white">
        <CardContent className="divide-y divide-[#F5E2DA] p-0">
          {loading || courseLoading ? (
            <div className="divide-y divide-[#F5E2DA]">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="flex items-center justify-between gap-4 p-4 animate-pulse">
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-xl bg-[#FAF7F5]" />
                    <div className="space-y-2">
                      <div className="h-4 w-48 rounded bg-[#FAF7F5]" />
                      <div className="h-3 w-32 rounded bg-[#FAF7F5]" />
                    </div>
                  </div>
                  <div className="h-8 w-24 rounded-lg bg-[#FAF7F5]" />
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="p-8 text-center space-y-3">
              <AlertCircle className="mx-auto h-8 w-8 text-red-500" />
              <p className="text-sm font-semibold text-[#233047]">Failed to load modules</p>
              <p className="text-xs text-[#8C7A70] max-w-md mx-auto">{error}</p>
              <Button
                variant="outline"
                size="sm"
                onClick={fetchModules}
                className="rounded-xl border-[#DE896A] text-[#DE896A] hover:bg-[#FFF6F2]"
              >
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Retry
              </Button>
            </div>
          ) : modules.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FAF7F5] text-[#DE896A]">
                <Boxes className="h-6 w-6" />
              </div>
              <h3 className="text-base font-bold text-[#233047]">No curriculum modules found</h3>
              <p className="text-xs text-[#8C7A70] max-w-md mx-auto">
                {searchQuery || selectedBatchId !== "all" || selectedCourseId !== "all"
                  ? "No modules match your current filter settings. Try clearing your filters."
                  : "No modules have been created for this course yet. Add the first module to start organizing lessons."}
              </p>
              <div className="pt-2">
                <Button
                  size="sm"
                  onClick={() => setAddModalOpen(true)}
                  className="rounded-xl bg-[#DE896A] text-xs font-semibold text-white hover:bg-[#C87556]"
                >
                  <Plus className="mr-1.5 h-4 w-4" /> Add First Module
                </Button>
              </div>
            </div>
          ) : (
            modules.map((m, idx) => {
              const displayOrder =
                typeof m.orderIndex === "number" && m.orderIndex > 0
                  ? String(m.orderIndex).padStart(2, "0")
                  : String(idx + 1).padStart(2, "0");
              const moduleTitle = cleanDisplayString(m.moduleName || m.title || "Module");
              const courseTitle = cleanDisplayString(m.courseName);
              const effectiveCourseId = m.courseId || urlCourseId;

              return (
                <div
                  key={m.id}
                  className="group flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 hover:bg-[#FFFBF9] transition-colors"
                >
                  <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FAF3EF] font-bold text-xs text-[#DE896A] group-hover:bg-[#DE896A] group-hover:text-white transition-colors">
                      {displayOrder}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-bold text-[#233047] truncate group-hover:text-[#DE896A] transition-colors">
                          {moduleTitle}
                        </h4>

                        {m.deliveryMode && (
                          <Badge variant="outline" className="text-[10px] uppercase font-semibold text-sky-700 border-sky-200 bg-sky-50">
                            {m.deliveryMode}
                          </Badge>
                        )}
                      </div>

                      {m.moduleDescription && (
                        <p className="mt-0.5 text-xs text-[#8C7A70] line-clamp-1">
                          {m.moduleDescription}
                        </p>
                      )}

                      <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[#8C7A70]">
                        {courseTitle && !urlCourseId && (
                          <span className="flex items-center gap-1 font-medium">
                            <BookOpen className="h-3 w-3 text-[#DE896A]" />
                            {courseTitle}
                          </span>
                        )}

                        <span className="flex items-center gap-1">
                          <FileText className="h-3 w-3 text-[#DE896A]" />
                          {m.lessonsCount !== undefined ? `${m.lessonsCount} lessons` : "0 lessons"}
                        </span>

                        {m.durationHours !== undefined && m.durationHours !== null && (
                          <span className="flex items-center gap-1">
                            <Clock className="h-3 w-3 text-[#DE896A]" />
                            {m.durationHours} hrs
                          </span>
                        )}

                        <span suppressHydrationWarning>
                          Updated {formatUpdatedDate(m.updatedAt || m.createdAt)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Module Action Buttons */}
                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    <Button
                      asChild
                      variant="outline"
                      size="sm"
                      className="h-9 rounded-xl border-[#F0DED4] text-xs font-semibold text-[#DE896A] hover:bg-[#FFF6F2] hover:border-[#DE896A]"
                      title="View module materials and documents"
                    >
                      <Link
                        href={`/trainer/content/documents?courseId=${effectiveCourseId}&moduleId=${m.id}${
                          selectedBatchId && selectedBatchId !== "all" ? `&batchId=${selectedBatchId}` : ""
                        }`}
                      >
                        <FileText className="mr-1.5 h-3.5 w-3.5" />
                        Materials
                        <ChevronRight className="ml-1 h-3.5 w-3.5" />
                      </Link>
                    </Button>

                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setEditingModule(m)}
                      className="h-9 w-9 p-0 rounded-xl border-[#F0DED4] text-[#8C7A70] hover:text-[#DE896A] hover:bg-[#FFF6F2] hover:border-[#DE896A]"
                      title="Edit Module Details"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span className="sr-only">Edit Module</span>
                    </Button>

                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setDeletingModule(m)}
                      className="h-9 w-9 p-0 rounded-xl border-[#F0DED4] text-[#8C7A70] hover:text-red-600 hover:bg-red-50 hover:border-red-200"
                      title="Delete Module"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span className="sr-only">Delete Module</span>
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      {/* ─────────────────────────────────────────────────────────────────────────
          3. PAGINATION
          ───────────────────────────────────────────────────────────────────────── */}
      {!loading && pagination && pagination.total > 0 && (
        <Pagination
          page={page}
          totalPages={pagination.totalPages}
          total={pagination.total}
          limit={limit}
          hasPreviousPage={pagination.hasPreviousPage}
          hasNextPage={pagination.hasNextPage}
          onPageChange={setPage}
          itemLabel="modules"
          loading={loading}
        />
      )}

      {/* ─────────────────────────────────────────────────────────────────────────
          4. MODALS (Add, Edit, Delete)
          ───────────────────────────────────────────────────────────────────────── */}
      <AddModuleModal
        open={addModalOpen}
        onOpenChange={setAddModalOpen}
        defaultBatchId={selectedBatchId !== "all" ? selectedBatchId : undefined}
        defaultCourseId={urlCourseId || (selectedCourseId !== "all" && selectedCourseId !== "none" ? selectedCourseId : undefined)}
        onSuccess={() => {
          fetchModules();
        }}
      />

      <EditModuleModal
        open={Boolean(editingModule)}
        onOpenChange={(open) => {
          if (!open) setEditingModule(null);
        }}
        module={editingModule}
        onSuccess={() => {
          fetchModules();
        }}
      />

      <DeleteModuleModal
        open={Boolean(deletingModule)}
        onOpenChange={(open) => {
          if (!open) setDeletingModule(null);
        }}
        module={deletingModule}
        onSuccess={() => {
          fetchModules();
        }}
      />
    </div>
  );
}

export default function TrainerModulesPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4 p-6 animate-pulse">
          <div className="h-24 rounded-2xl bg-white/60" />
          <div className="h-64 rounded-2xl bg-white/60" />
        </div>
      }
    >
      <ModulesContent />
    </Suspense>
  );
}
