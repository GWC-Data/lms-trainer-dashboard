"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef, Suspense } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import {
  ClipboardList,
  Plus,
  Search,
  X,
  Users,
  BookOpen,
  Calendar,
  Layers,
  AlertCircle,
  RefreshCw,
  Award,
  Clock,
  Trash2,
  Pencil,
  FileCheck2,
  UploadCloud,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/Select";
import { Pagination } from "@/components/ui/Pagination";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/Dialog";
import { UploadQuizModal } from "@/components/trainer/quizzes/UploadQuizModal";
import { QuizResultsModal } from "@/components/trainer/quizzes/QuizResultsModal";
import { EditQuizModal } from "@/components/trainer/quizzes/EditQuizModal";
import { getTrainerQuizzesApi, deleteQuizApi } from "@/services/api/trainerQuizzesApi";
import { getTrainerFiltersApi } from "@/services/api/trainerCoursesApi";
import type { BackendQuizItem } from "@/services/types/trainerQuizzes.types";
import type {
  BatchFilterItem,
  CourseFilterItem,
  PaginationMetadata,
} from "@/services/types/trainerCourses.types";
import { cleanDisplayString } from "@/lib/utils";

function formatDate(dateStr?: string | null): string {
  if (!dateStr) return "Recently";
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return "Recently";
    return d.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return "Recently";
  }
}

function QuizzesContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // Data collections
  const [quizzes, setQuizzes] = useState<BackendQuizItem[]>([]);
  const [courses, setCourses] = useState<CourseFilterItem[]>([]);
  const [batches, setBatches] = useState<BatchFilterItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingFilters, setLoadingFilters] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modals state
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [resultsQuiz, setResultsQuiz] = useState<BackendQuizItem | null>(null);
  const [editingQuiz, setEditingQuiz] = useState<BackendQuizItem | null>(null);
  const [deletingQuiz, setDeletingQuiz] = useState<BackendQuizItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Filters & Pagination from URL
  const initialSearch = searchParams.get("search") || "";
  const initialCourse = searchParams.get("courseId") || "all";
  const initialBatch = searchParams.get("batchId") || "all";
  const initialPage = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);

  const [searchQuery, setSearchQuery] = useState(initialSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(initialSearch);
  const [selectedCourseFilter, setSelectedCourseFilter] = useState(initialCourse);
  const [selectedBatchFilter, setSelectedBatchFilter] = useState(initialBatch);
  const [page, setPage] = useState<number>(initialPage);
  const limit = 9;
  const [pagination, setPagination] = useState<PaginationMetadata | null>(null);

  const isFirstMountRef = useRef(true);

  // Load course and batch filters once on mount
  useEffect(() => {
    let mounted = true;
    setLoadingFilters(true);
    getTrainerFiltersApi()
      .then((data) => {
        if (mounted) {
          setCourses(data?.courses || []);
          setBatches(data?.batches || []);
        }
      })
      .catch((err) => console.error("Failed to load filter options:", err))
      .finally(() => {
        if (mounted) setLoadingFilters(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  // Debounce search query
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

  // Synchronize URL search params
  useEffect(() => {
    const next = new URLSearchParams();
    if (debouncedSearch.trim()) next.set("search", debouncedSearch.trim());
    if (selectedCourseFilter && selectedCourseFilter !== "all") {
      next.set("courseId", selectedCourseFilter);
    }
    if (selectedBatchFilter && selectedBatchFilter !== "all") {
      next.set("batchId", selectedBatchFilter);
    }
    if (page > 1) next.set("page", String(page));

    const nextQuery = next.toString();
    const currentQuery = searchParams.toString();
    if (nextQuery !== currentQuery) {
      router.replace(`${pathname}${nextQuery ? `?${nextQuery}` : ""}`, { scroll: false });
    }
  }, [debouncedSearch, selectedCourseFilter, selectedBatchFilter, page, pathname, router, searchParams]);

  // Sync external URL changes back to local state
  useEffect(() => {
    const urlSearch = searchParams.get("search") || "";
    const urlCourse = searchParams.get("courseId") || "all";
    const urlBatch = searchParams.get("batchId") || "all";
    const urlPage = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);

    if (urlSearch !== debouncedSearch) {
      setSearchQuery(urlSearch);
      setDebouncedSearch(urlSearch);
    }
    if (urlCourse !== selectedCourseFilter) {
      setSelectedCourseFilter(urlCourse);
    }
    if (urlBatch !== selectedBatchFilter) {
      setSelectedBatchFilter(urlBatch);
    }
    if (urlPage !== page) {
      setPage(urlPage);
    }
  }, [searchParams]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleCourseChange = (newCourseId: string) => {
    setPage(1);
    setSelectedCourseFilter(newCourseId);
    if (newCourseId !== "all" && selectedBatchFilter !== "all") {
      const match = batches.some((b) => b.id === selectedBatchFilter && b.courseId === newCourseId);
      if (!match) setSelectedBatchFilter("all");
    }
  };

  const handleBatchChange = (newBatchId: string) => {
    setPage(1);
    setSelectedBatchFilter(newBatchId);
    if (newBatchId !== "all") {
      const parent = batches.find((b) => b.id === newBatchId);
      if (parent?.courseId) setSelectedCourseFilter(parent.courseId);
    }
  };

  const fetchQuizzes = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await getTrainerQuizzesApi({
        courseId: selectedCourseFilter !== "all" ? selectedCourseFilter : undefined,
        batchId: selectedBatchFilter !== "all" ? selectedBatchFilter : undefined,
        search: debouncedSearch.trim() || undefined,
        page,
        limit,
      });

      if (res.success && Array.isArray(res.quizzes)) {
        setQuizzes(res.quizzes);
        if (res.pagination) {
          setPagination(res.pagination);
        }
      } else {
        setQuizzes([]);
      }
    } catch (err: unknown) {
      console.error("Failed to load quizzes:", err);
      const apiErr = err as { response?: { data?: { message?: string } }; message?: string };
      setError(apiErr?.response?.data?.message || apiErr?.message || "Failed to load quizzes. Please try again.");
      setQuizzes([]);
    } finally {
      setLoading(false);
    }
  }, [selectedCourseFilter, selectedBatchFilter, debouncedSearch, page, limit]);

  useEffect(() => {
    fetchQuizzes();
  }, [fetchQuizzes]);

  const handleDelete = async () => {
    if (!deletingQuiz) return;
    try {
      setDeleting(true);
      const res = await deleteQuizApi(deletingQuiz.id);
      if (res.success) {
        toast.success(`Quiz "${deletingQuiz.title}" deleted.`);
        setDeletingQuiz(null);
        fetchQuizzes();
      } else {
        toast.error(res.message || "Failed to delete quiz.");
      }
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { message?: string } }; message?: string };
      toast.error(apiErr?.response?.data?.message || apiErr?.message || "Failed to delete quiz.");
    } finally {
      setDeleting(false);
    }
  };

  // Resolved Human-Readable Labels for SelectTriggers (No UUID display)
  const courseMap = useMemo(() => {
    const map = new Map<string, CourseFilterItem>();
    courses.forEach((c) => {
      if (c.id) map.set(c.id, c);
    });
    return map;
  }, [courses]);

  const batchMap = useMemo(() => {
    const map = new Map<string, BatchFilterItem>();
    batches.forEach((b) => {
      if (b.id) map.set(b.id, b);
    });
    return map;
  }, [batches]);

  const selectedCourseItem = courseMap.get(selectedCourseFilter);
  const selectedCourseLabel =
    selectedCourseFilter === "all"
      ? (courses.length > 0 ? `All Courses (${courses.length})` : "All Courses")
      : selectedCourseItem
      ? cleanDisplayString(selectedCourseItem.courseName || selectedCourseItem.name)
      : loadingFilters
      ? "Loading courses..."
      : "Selected Course";

  const availableBatches = useMemo(() => {
    if (selectedCourseFilter === "all") return batches;
    return batches.filter((b) => b.courseId === selectedCourseFilter);
  }, [batches, selectedCourseFilter]);

  const selectedBatchItem = batchMap.get(selectedBatchFilter);
  const selectedBatchLabel =
    selectedBatchFilter === "all"
      ? (availableBatches.length > 0 ? `All Batches (${availableBatches.length})` : "All Batches")
      : selectedBatchItem
      ? cleanDisplayString(selectedBatchItem.batchName || selectedBatchItem.name)
      : loadingFilters
      ? "Loading batches..."
      : "Selected Batch";

  // Summary Metrics
  const metrics = useMemo(() => {
    const total = pagination?.total ?? quizzes.length;
    let published = 0;
    let totalAttempts = 0;
    let totalPassRates = 0;
    let quizzesWithRate = 0;

    quizzes.forEach((q) => {
      if (q.status?.toLowerCase() === "published") published++;
      totalAttempts += q.totalAttempts || 0;
      if (q.passRate !== undefined && q.passRate !== null) {
        const rate = Number(q.passRate);
        if (!isNaN(rate) && rate > 0) {
          totalPassRates += rate;
          quizzesWithRate++;
        }
      }
    });

    const avgPassRate = quizzesWithRate > 0 ? Math.round(totalPassRates / quizzesWithRate) : 0;
    return { total, published, totalAttempts, avgPassRate };
  }, [quizzes, pagination]);

  const hasActiveFilters =
    debouncedSearch.trim() !== "" ||
    selectedCourseFilter !== "all" ||
    selectedBatchFilter !== "all";

  const resetFilters = () => {
    setSearchQuery("");
    setDebouncedSearch("");
    setSelectedCourseFilter("all");
    setSelectedBatchFilter("all");
    setPage(1);
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#DE896A]/10 text-[#DE896A]">
              <ClipboardList className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-[#233047]">
                Assessments &amp; Quizzes
              </h1>
              <p className="text-xs text-[#8C7A70]">
                Deploy automated question pools and review trainee evaluations.
              </p>
            </div>
          </div>
        </div>

        <Button
          onClick={() => setUploadModalOpen(true)}
          className="h-10 rounded-xl bg-[#DE896A] hover:bg-[#D47A5B] text-white font-semibold text-xs gap-2 shadow-xs cursor-pointer"
        >
          <UploadCloud className="h-4 w-4" />
          <span>Upload Quiz</span>
        </Button>
      </div>

      {/* KPI Stats Bar */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-[#F0EAE6] bg-white p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-[#8C7A70] uppercase tracking-wider">
            Total Quizzes
          </p>
          <p className="mt-1 text-2xl font-extrabold text-[#233047]">{metrics.total}</p>
        </div>
        <div className="rounded-2xl border border-[#F0EAE6] bg-white p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-emerald-600 uppercase tracking-wider">
            Live / Published
          </p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-700">{metrics.published}</p>
        </div>
        <div className="rounded-2xl border border-[#F0EAE6] bg-white p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-[#8C7A70] uppercase tracking-wider">
            Total Attempts
          </p>
          <p className="mt-1 text-2xl font-extrabold text-[#233047]">{metrics.totalAttempts}</p>
        </div>
        <div className="rounded-2xl border border-[#F0EAE6] bg-white p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-amber-600 uppercase tracking-wider">
            Avg Pass Rate
          </p>
          <p className="mt-1 text-2xl font-extrabold text-amber-700">{metrics.avgPassRate}%</p>
        </div>
      </div>

      {/* Toolbar: Search & Select Filters */}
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
              placeholder="Search quizzes by title..."
              aria-label="Search quizzes by title"
              className="h-10 w-full rounded-xl border-[#F0EAE6] bg-white pl-10 pr-9 text-xs font-medium text-[#233047] placeholder:text-[#B7A79D] focus:border-[#DE896A] focus:ring-2 focus:ring-[#DE896A]/20 transition-all"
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

          {/* Select Filters */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Course Filter */}
            <div className="w-full sm:w-60 lg:w-64">
              <Select value={selectedCourseFilter} onValueChange={handleCourseChange}>
                <SelectTrigger className="h-10 rounded-xl border-[#F0EAE6] bg-white text-xs font-semibold text-[#233047]">
                  <SelectValue placeholder="Filter by Course">
                    {selectedCourseLabel}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent className="min-w-[260px] max-w-[360px]">
                  <SelectItem value="all">
                    All Courses ({courses.length})
                  </SelectItem>
                  {courses.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {cleanDisplayString(c.courseName || c.name)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Batch Filter */}
            <div className="w-full sm:w-52 lg:w-56">
              <Select value={selectedBatchFilter} onValueChange={handleBatchChange}>
                <SelectTrigger className="h-10 rounded-xl border-[#F0EAE6] bg-white text-xs font-semibold text-[#233047]">
                  <SelectValue placeholder="Filter by Batch">
                    {selectedBatchLabel}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent className="min-w-[240px] max-w-[320px]">
                  <SelectItem value="all">
                    All Batches ({availableBatches.length})
                  </SelectItem>
                  {availableBatches.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {cleanDisplayString(b.batchName || b.name)}
                    </SelectItem>
                  ))}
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

      {/* Main Content Area */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="rounded-2xl border border-[#F0EAE6] bg-white p-5 space-y-4 animate-pulse shadow-xs"
            >
              <div className="flex justify-between items-start">
                <div className="space-y-2 flex-1 pr-4">
                  <div className="h-5 w-44 rounded bg-[#FAF7F5]" />
                  <div className="h-3.5 w-28 rounded bg-[#FAF7F5]" />
                </div>
                <div className="h-6 w-16 rounded-full bg-[#FAF7F5]" />
              </div>
              <div className="h-10 rounded-xl bg-[#FAF7F5]" />
              <div className="flex justify-between pt-2">
                <div className="h-4 w-24 rounded bg-[#FAF7F5]" />
                <div className="h-4 w-16 rounded bg-[#FAF7F5]" />
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center space-y-3">
          <AlertCircle className="mx-auto h-8 w-8 text-red-500" />
          <h3 className="text-sm font-bold text-red-900">Failed to Load Quizzes</h3>
          <p className="text-xs text-red-700 max-w-md mx-auto">{error}</p>
          <Button
            size="sm"
            variant="outline"
            onClick={fetchQuizzes}
            className="gap-2 border-red-300 text-red-800 hover:bg-red-100"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Try Again</span>
          </Button>
        </div>
      ) : quizzes.length === 0 ? (
        <div className="rounded-2xl border border-[#F0EAE6] bg-white p-12 text-center shadow-xs space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFF6F2] text-[#DE896A]">
            <ClipboardList className="h-6 w-6" />
          </div>
          <h3 className="text-base font-bold text-[#233047]">No Quizzes Available</h3>
          <p className="text-xs text-[#8C7A70] max-w-sm mx-auto">
            {hasActiveFilters
              ? "No quizzes matched your active filter parameters. Try clearing search or selecting a different cohort."
              : "No quizzes have been deployed for your assigned cohorts. Click below to upload your first question spreadsheet."}
          </p>
          <div className="pt-2">
            {hasActiveFilters ? (
              <Button size="sm" variant="outline" onClick={resetFilters}>
                Clear Active Filters
              </Button>
            ) : (
              <Button
                size="sm"
                onClick={() => setUploadModalOpen(true)}
                className="bg-[#DE896A] hover:bg-[#D47A5B] text-white"
              >
                <Plus className="h-4 w-4 mr-1.5" />
                Upload First Quiz
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {quizzes.map((quiz) => {
              const isPublished = quiz.status?.toLowerCase() === "published";
              const passRateNum = Number(quiz.passRate) || 0;

              return (
                <div
                  key={quiz.id}
                  className="rounded-2xl border border-[#F0EAE6] bg-white p-5 shadow-xs hover:border-[#DE896A]/30 transition-all flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    {/* Header: Title + Status Badge */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <h3 className="text-sm font-bold text-[#233047] truncate" title={quiz.title}>
                          {quiz.title}
                        </h3>
                        <p className="text-xs text-[#8C7A70] truncate mt-0.5">
                          {quiz.courseName || "General Course"}
                        </p>
                      </div>
                      <Badge
                        variant="outline"
                        className={
                          isPublished
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700 text-[10px] shrink-0"
                            : "border-slate-200 bg-slate-50 text-slate-600 text-[10px] shrink-0"
                        }
                      >
                        {isPublished ? "Published" : "Draft"}
                      </Badge>
                    </div>

                    {/* Meta Badges */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px]">
                      <div className="flex items-center gap-1.5 rounded-lg bg-[#FAF7F5] px-2.5 py-1 font-semibold text-[#4A3E39]">
                        <Users className="h-3.5 w-3.5 text-[#DE896A]" />
                        <span>{quiz.batchName || "Assigned Batch"}</span>
                      </div>
                      {quiz.moduleName && (
                        <div className="flex items-center gap-1.5 rounded-lg bg-[#FAF7F5] px-2.5 py-1 font-medium text-[#4A3E39]">
                          <Layers className="h-3.5 w-3.5 text-[#DE896A]" />
                          <span className="truncate max-w-[140px]">{quiz.moduleName}</span>
                        </div>
                      )}
                    </div>

                    {/* Stats Pill */}
                    <div className="rounded-xl border border-[#F0EAE6] bg-[#FAF7F5] p-2.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-[#8C7A70]">Questions:</span>
                        <span className="font-bold text-[#233047]">
                          {quiz.totalQuestions || "—"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between mt-1">
                        <span className="text-[#8C7A70]">Attempts / Pass Rate:</span>
                        <span className="font-bold text-[#233047]">
                          {quiz.totalAttempts || 0} attempts ({passRateNum}%)
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Card Actions */}
                  <div className="pt-3 border-t border-[#F0EAE6] mt-4 flex items-center justify-between gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setResultsQuiz(quiz)}
                      className="flex-1 h-8 text-xs font-semibold border-[#DE896A]/30 text-[#DE896A] hover:bg-[#DE896A]/10"
                    >
                      <Award className="h-3.5 w-3.5 mr-1.5" />
                      Results
                    </Button>

                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setEditingQuiz(quiz)}
                      className="h-8 px-2.5 text-xs text-[#8C7A70] hover:text-[#233047] hover:bg-[#FAF7F5]"
                      title="Edit quiz"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>

                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setDeletingQuiz(quiz)}
                      className="h-8 px-2.5 text-xs text-[#8C7A70] hover:text-red-600 hover:bg-red-50"
                      title="Delete quiz"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination */}
          {pagination && pagination.totalPages > 1 && (
            <div className="pt-2">
              <Pagination
                page={page}
                totalPages={pagination.totalPages}
                total={pagination.total}
                limit={pagination.limit || limit}
                itemLabel="quizzes"
                onPageChange={(p) => setPage(p)}
              />
            </div>
          )}
        </div>
      )}

      {/* Upload Quiz Modal */}
      <UploadQuizModal
        open={uploadModalOpen}
        onOpenChange={setUploadModalOpen}
        defaultCourseId={selectedCourseFilter !== "all" ? selectedCourseFilter : undefined}
        defaultBatchId={selectedBatchFilter !== "all" ? selectedBatchFilter : undefined}
        onSuccess={() => {
          fetchQuizzes();
        }}
      />

      {/* Quiz Results Modal */}
      {resultsQuiz && (
        <QuizResultsModal
          open={Boolean(resultsQuiz)}
          onOpenChange={(open: boolean) => {
            if (!open) setResultsQuiz(null);
          }}
          quiz={resultsQuiz}
        />
      )}

      {/* Edit Quiz Modal */}
      {editingQuiz && (
        <EditQuizModal
          open={Boolean(editingQuiz)}
          onOpenChange={(open: boolean) => {
            if (!open) setEditingQuiz(null);
          }}
          quiz={editingQuiz}
          onSuccess={() => {
            fetchQuizzes();
          }}
        />
      )}

      {/* Delete Confirmation Dialog */}
      <Dialog open={Boolean(deletingQuiz)} onOpenChange={(open) => !open && setDeletingQuiz(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-[#233047]">
              Delete Quiz
            </DialogTitle>
            <DialogDescription className="text-xs text-[#8C7A70]">
              Are you sure you want to delete quiz &quot;{deletingQuiz?.title}&quot;?
              This will remove all associated question pools and attempt records. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="pt-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setDeletingQuiz(null)}
              disabled={deleting}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleDelete}
              disabled={deleting}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              {deleting ? "Deleting..." : "Delete Quiz"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function TrainerQuizzesPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-xs text-[#8C7A70]">
          Loading quizzes workspace...
        </div>
      }
    >
      <QuizzesContent />
    </Suspense>
  );
}
