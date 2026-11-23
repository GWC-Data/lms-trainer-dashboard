"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef, Suspense } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import {
  PencilLine,
  Plus,
  Search,
  X,
  Calendar,
  Users,
  FileText,
  Download,
  AlertCircle,
  RefreshCw,
  CheckCircle2,
  Clock,
  Trash2,
  ChevronDown,
  ChevronUp,
  Award,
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
import { AddAssignmentModal } from "@/components/trainer/assignments/AddAssignmentModal";
import { ScoreSubmissionModal } from "@/components/trainer/assignments/ScoreSubmissionModal";
import {
  getAssignmentsApi,
  deleteAssignmentApi,
  getAssignmentSubmissionsApi,
} from "@/services/api/trainerAssignmentsApi";
import { getTrainerFiltersApi } from "@/services/api/trainerCoursesApi";
import type {
  AssignmentItem,
  AssignmentSubmissionItem,
} from "@/services/types/trainerAssignments.types";
import type {
  BatchFilterItem,
  CourseFilterItem,
  PaginationMetadata,
} from "@/services/types/trainerCourses.types";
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

function formatBytes(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function AssignmentsContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // Data collections
  const [assignments, setAssignments] = useState<AssignmentItem[]>([]);
  const [courses, setCourses] = useState<CourseFilterItem[]>([]);
  const [batches, setBatches] = useState<BatchFilterItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingFilters, setLoadingFilters] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Submissions State per Assignment
  const [expandedAssignmentId, setExpandedAssignmentId] = useState<string | null>(null);
  const [submissions, setSubmissions] = useState<Record<string, AssignmentSubmissionItem[]>>({});
  const [loadingSubmissions, setLoadingSubmissions] = useState<Record<string, boolean>>({});

  // Modals state
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [scoringSubmission, setScoringSubmission] = useState<{
    assignmentId: string;
    submission: AssignmentSubmissionItem;
  } | null>(null);
  const [deletingAssignment, setDeletingAssignment] = useState<AssignmentItem | null>(null);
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
  const limit = 8;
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

  const fetchAssignments = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await getAssignmentsApi({
        courseId: selectedCourseFilter !== "all" ? selectedCourseFilter : undefined,
        batchId: selectedBatchFilter !== "all" ? selectedBatchFilter : undefined,
        search: debouncedSearch.trim() || undefined,
        page,
        limit,
      });

      if (res.success && Array.isArray(res.assignments)) {
        setAssignments(res.assignments);
        if (res.pagination) {
          setPagination(res.pagination);
        }
      } else {
        setAssignments([]);
      }
    } catch (err: unknown) {
      console.error("Failed to load assignments:", err);
      const apiErr = err as { response?: { data?: { message?: string } }; message?: string };
      setError(apiErr?.response?.data?.message || apiErr?.message || "Failed to load assignments. Please try again.");
      setAssignments([]);
    } finally {
      setLoading(false);
    }
  }, [selectedCourseFilter, selectedBatchFilter, debouncedSearch, page, limit]);

  useEffect(() => {
    fetchAssignments();
  }, [fetchAssignments]);

  // Load submissions for a specific assignment when expanded
  const toggleExpandSubmissions = async (assignmentId: string) => {
    if (expandedAssignmentId === assignmentId) {
      setExpandedAssignmentId(null);
      return;
    }

    setExpandedAssignmentId(assignmentId);
    if (!submissions[assignmentId]) {
      setLoadingSubmissions((prev) => ({ ...prev, [assignmentId]: true }));
      try {
        const subs = await getAssignmentSubmissionsApi(assignmentId);
        setSubmissions((prev) => ({ ...prev, [assignmentId]: subs }));
      } catch (err) {
        console.error("Failed to load submissions:", err);
        toast.error("Failed to load trainee submissions.");
      } finally {
        setLoadingSubmissions((prev) => ({ ...prev, [assignmentId]: false }));
      }
    }
  };

  const reloadSubmissionsFor = async (assignmentId: string) => {
    try {
      const subs = await getAssignmentSubmissionsApi(assignmentId);
      setSubmissions((prev) => ({ ...prev, [assignmentId]: subs }));
      fetchAssignments();
    } catch (err) {
      console.error("Failed to refresh submissions:", err);
    }
  };

  const handleDelete = async () => {
    if (!deletingAssignment) return;
    try {
      setDeleting(true);
      const res = await deleteAssignmentApi(deletingAssignment.id);
      if (res.success) {
        toast.success(`Assignment "${deletingAssignment.title}" deleted.`);
        setDeletingAssignment(null);
        fetchAssignments();
      } else {
        toast.error(res.message || "Failed to delete assignment.");
      }
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { message?: string } }; message?: string };
      toast.error(apiErr?.response?.data?.message || apiErr?.message || "Failed to delete assignment.");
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
    const total = pagination?.total ?? assignments.length;
    let submittedCount = 0;
    let gradedCount = 0;
    assignments.forEach((a) => {
      submittedCount += a.totalSubmissions || 0;
      gradedCount += a.gradedSubmissions || 0;
    });
    return {
      total,
      submittedCount,
      gradedCount,
      pendingCount: Math.max(0, submittedCount - gradedCount),
    };
  }, [assignments, pagination]);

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
              <PencilLine className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-[#233047]">
                Assignments & Tasks
              </h1>
              <p className="text-xs text-[#8C7A70]">
                Assign coursework, review submissions, and evaluate practical deliverables.
              </p>
            </div>
          </div>
        </div>

        <Button
          onClick={() => setAddModalOpen(true)}
          className="h-10 rounded-xl bg-[#DE896A] hover:bg-[#D47A5B] text-white font-semibold text-xs gap-2 shadow-xs cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>New Assignment</span>
        </Button>
      </div>

      {/* KPI Stats Bar */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-[#F0EAE6] bg-white p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-[#8C7A70] uppercase tracking-wider">
            Total Tasks
          </p>
          <p className="mt-1 text-2xl font-extrabold text-[#233047]">{metrics.total}</p>
        </div>
        <div className="rounded-2xl border border-[#F0EAE6] bg-white p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-[#8C7A70] uppercase tracking-wider">
            Total Submissions
          </p>
          <p className="mt-1 text-2xl font-extrabold text-[#233047]">{metrics.submittedCount}</p>
        </div>
        <div className="rounded-2xl border border-[#F0EAE6] bg-white p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-emerald-600 uppercase tracking-wider">
            Graded
          </p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-700">{metrics.gradedCount}</p>
        </div>
        <div className="rounded-2xl border border-[#F0EAE6] bg-white p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-amber-600 uppercase tracking-wider">
            Needs Review
          </p>
          <p className="mt-1 text-2xl font-extrabold text-amber-700">{metrics.pendingCount}</p>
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
              placeholder="Search assignments by title..."
              aria-label="Search assignments by title"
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
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="rounded-2xl border border-[#F0EAE6] bg-white p-5 space-y-4 animate-pulse shadow-xs"
            >
              <div className="flex justify-between items-start">
                <div className="space-y-2 flex-1 pr-4">
                  <div className="h-5 w-48 rounded bg-[#FAF7F5]" />
                  <div className="h-3.5 w-32 rounded bg-[#FAF7F5]" />
                </div>
                <div className="h-6 w-20 rounded-full bg-[#FAF7F5]" />
              </div>
              <div className="h-12 rounded-xl bg-[#FAF7F5]" />
              <div className="flex justify-between pt-2">
                <div className="h-4 w-28 rounded bg-[#FAF7F5]" />
                <div className="h-4 w-20 rounded bg-[#FAF7F5]" />
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center space-y-3">
          <AlertCircle className="mx-auto h-8 w-8 text-red-500" />
          <h3 className="text-sm font-bold text-red-900">Failed to Load Assignments</h3>
          <p className="text-xs text-red-700 max-w-md mx-auto">{error}</p>
          <Button
            size="sm"
            variant="outline"
            onClick={fetchAssignments}
            className="gap-2 border-red-300 text-red-800 hover:bg-red-100"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Try Again</span>
          </Button>
        </div>
      ) : assignments.length === 0 ? (
        <div className="rounded-2xl border border-[#F0EAE6] bg-white p-12 text-center shadow-xs space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFF6F2] text-[#DE896A]">
            <PencilLine className="h-6 w-6" />
          </div>
          <h3 className="text-base font-bold text-[#233047]">No Assignments Found</h3>
          <p className="text-xs text-[#8C7A70] max-w-sm mx-auto">
            {hasActiveFilters
              ? "No assignments matched your active filters. Try adjusting your search query or reset the filters."
              : "No coursework tasks have been assigned to your cohorts yet. Click below to deploy your first assignment."}
          </p>
          <div className="pt-2">
            {hasActiveFilters ? (
              <Button size="sm" variant="outline" onClick={resetFilters}>
                Clear Active Filters
              </Button>
            ) : (
              <Button
                size="sm"
                onClick={() => setAddModalOpen(true)}
                className="bg-[#DE896A] hover:bg-[#D47A5B] text-white"
              >
                <Plus className="h-4 w-4 mr-1.5" />
                Create First Assignment
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {assignments.map((item) => {
              const isExpanded = expandedAssignmentId === item.id;
              const subList = submissions[item.id] || [];
              const isLoadingSubs = loadingSubmissions[item.id] || false;

              return (
                <div
                  key={item.id}
                  className="rounded-2xl border border-[#F0EAE6] bg-white p-5 shadow-xs hover:border-[#DE896A]/30 transition-all flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    {/* Top Row: Title + Delete Action */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <h3 className="text-sm font-bold text-[#233047] truncate" title={item.title}>
                          {item.title}
                        </h3>
                        <p className="text-xs text-[#8C7A70] truncate mt-0.5">
                          {item.courseName || "General Course"}
                        </p>
                      </div>
                      <button
                        onClick={() => setDeletingAssignment(item)}
                        className="rounded-lg p-1.5 text-[#8C7A70] hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
                        title="Delete assignment"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    {/* Metadata Badges */}
                    <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                      <div className="flex items-center gap-1.5 rounded-lg bg-[#FAF7F5] px-2.5 py-1 font-semibold text-[#4A3E39]">
                        <Users className="h-3.5 w-3.5 text-[#DE896A]" />
                        <span>{item.batchName || "Assigned Batch"}</span>
                      </div>
                      <div className="flex items-center gap-1.5 rounded-lg bg-[#FAF7F5] px-2.5 py-1 font-medium text-[#4A3E39]">
                        <Calendar className="h-3.5 w-3.5 text-[#DE896A]" />
                        <span>Due {formatDate(item.dueDate)}</span>
                      </div>
                    </div>

                    {/* Optional Attachment Link */}
                    {item.attachmentUrl && (
                      <div className="flex items-center justify-between rounded-xl border border-[#F0EAE6] bg-[#FAF7F5] px-3 py-2 text-xs">
                        <div className="flex items-center gap-2 overflow-hidden">
                          <FileText className="h-4 w-4 text-[#DE896A] shrink-0" />
                          <span className="truncate font-semibold text-[#233047]">
                            {item.attachmentName || "Reference Attachment"}
                          </span>
                          {item.attachmentSize && (
                            <span className="text-[10px] text-[#8C7A70] shrink-0">
                              ({formatBytes(item.attachmentSize)})
                            </span>
                          )}
                        </div>
                        <a
                          href={item.attachmentUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1 text-[11px] font-bold text-[#DE896A] hover:underline shrink-0 ml-2"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>Download</span>
                        </a>
                      </div>
                    )}
                  </div>

                  {/* Bottom Stats & Submissions Drawer Toggle */}
                  <div className="pt-4 border-t border-[#F0EAE6] mt-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3 text-xs">
                        <span className="font-semibold text-[#233047]">
                          {item.totalSubmissions || 0}{" "}
                          <span className="text-[#8C7A70] font-normal">Submissions</span>
                        </span>
                        {item.gradedSubmissions !== undefined && (
                          <span className="text-emerald-700 font-semibold bg-emerald-50 px-2 py-0.5 rounded-md text-[11px]">
                            {item.gradedSubmissions} Graded
                          </span>
                        )}
                      </div>

                      <button
                        onClick={() => toggleExpandSubmissions(item.id)}
                        className="flex items-center gap-1.5 text-xs font-bold text-[#DE896A] hover:text-[#D47A5B] transition-colors cursor-pointer"
                      >
                        <span>{isExpanded ? "Hide Submissions" : "View Submissions"}</span>
                        {isExpanded ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </button>
                    </div>

                    {/* Expanded Submissions Roster */}
                    {isExpanded && (
                      <div className="mt-3.5 pt-3 border-t border-dashed border-[#F0EAE6] space-y-2.5">
                        {isLoadingSubs ? (
                          <div className="p-4 text-center text-xs text-[#8C7A70]">
                            Loading trainee submissions...
                          </div>
                        ) : subList.length === 0 ? (
                          <div className="rounded-xl bg-[#FAF7F5] p-3 text-center text-xs text-[#8C7A70]">
                            No submissions submitted by trainees yet.
                          </div>
                        ) : (
                          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                            {subList.map((sub, idx) => {
                              const isGraded =
                                sub.status === "graded" ||
                                sub.status === "scored" ||
                                sub.obtainedMarks !== null;

                              return (
                                <div
                                  key={sub.id || `${sub.traineeId || "trainee"}_${idx}`}
                                  className="flex items-center justify-between rounded-xl border border-[#F0EAE6] bg-[#FAF7F5] p-2.5 text-xs"
                                >
                                  <div className="min-w-0 flex-1 pr-3">
                                    <div className="flex items-center gap-2">
                                      <p className="font-bold text-[#233047] truncate">
                                        {cleanDisplayString(sub.traineeName || "Trainee")}
                                      </p>
                                      <Badge
                                        variant="outline"
                                        className={
                                          isGraded
                                            ? "border-emerald-200 bg-emerald-50 text-emerald-700 text-[9px] py-0"
                                            : "border-amber-200 bg-amber-50 text-amber-700 text-[9px] py-0"
                                        }
                                      >
                                        {isGraded ? `${sub.obtainedMarks} pts` : "Submitted"}
                                      </Badge>
                                    </div>
                                    <p className="text-[10px] text-[#8C7A70] mt-0.5">
                                      {sub.submittedAt ? formatDate(sub.submittedAt) : "Recently"}
                                      {sub.traineeCustomId ? ` • ID: ${sub.traineeCustomId}` : ""}
                                    </p>
                                  </div>

                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() =>
                                      setScoringSubmission({
                                        assignmentId: item.id,
                                        submission: sub,
                                      })
                                    }
                                    className="h-7 text-xs font-semibold px-2.5 border-[#DE896A]/30 text-[#DE896A] hover:bg-[#DE896A]/10"
                                  >
                                    {isGraded ? "Update Grade" : "Evaluate"}
                                  </Button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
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
                itemLabel="assignments"
                onPageChange={(p) => setPage(p)}
              />
            </div>
          )}
        </div>
      )}

      {/* Add Assignment Modal */}
      <AddAssignmentModal
        open={addModalOpen}
        onOpenChange={setAddModalOpen}
        defaultCourseId={selectedCourseFilter !== "all" ? selectedCourseFilter : undefined}
        defaultBatchId={selectedBatchFilter !== "all" ? selectedBatchFilter : undefined}
        onSuccess={() => {
          fetchAssignments();
        }}
      />

      {/* Score Submission Modal */}
      {scoringSubmission && (
        <ScoreSubmissionModal
          open={Boolean(scoringSubmission)}
          onOpenChange={(open: boolean) => {
            if (!open) setScoringSubmission(null);
          }}
          assignmentId={scoringSubmission.assignmentId}
          submission={scoringSubmission.submission}
          onSuccess={() => {
            if (scoringSubmission) {
              reloadSubmissionsFor(scoringSubmission.assignmentId);
            }
          }}
        />
      )}

      {/* Delete Confirmation Dialog */}
      <Dialog open={Boolean(deletingAssignment)} onOpenChange={(open) => !open && setDeletingAssignment(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-[#233047]">
              Delete Assignment
            </DialogTitle>
            <DialogDescription className="text-xs text-[#8C7A70]">
              Are you sure you want to delete assignment &quot;{deletingAssignment?.title}&quot;?
              This will remove the assignment and associated submissions. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="pt-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setDeletingAssignment(null)}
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
              {deleting ? "Deleting..." : "Delete Assignment"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function TrainerAssignmentsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-xs text-[#8C7A70]">
          Loading assignment workspace...
        </div>
      }
    >
      <AssignmentsContent />
    </Suspense>
  );
}
