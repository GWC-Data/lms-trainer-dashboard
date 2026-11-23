"use client";

import React, { useEffect, useState, useCallback, useMemo, useRef, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Upload,
  FileText,
  FileSpreadsheet,
  Download,
  Eye,
  Search,
  X,
  Sparkles,
  Layers,
  RotateCcw,
  Users,
  Pencil,
  Trash2,
  Loader2,
  AlertCircle,
  RefreshCw,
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
import UploadDocumentModal from "@/components/forms/UploadDocumentModal";
import RenameDocumentModal from "@/components/forms/RenameDocumentModal";
import DocumentPreviewModal from "@/components/forms/DocumentPreviewModal";
import { triggerDownload, cleanDisplayString } from "@/lib/utils";
import { formatFileSize } from "@/components/ui/FileDropzone";
import {
  getDocumentsApi,
  getTrainerFiltersApi,
  getModulesApi,
  deleteDocumentApi,
  downloadDocumentFileApi,
} from "@/services/api/trainerCoursesApi";
import type {
  BackendDocumentItem,
  BatchFilterItem,
  CourseFilterItem,
  BackendModuleItem,
  PaginationMetadata,
} from "@/services/types/trainerCourses.types";
import { toast } from "sonner";
import { Pagination } from "@/components/ui/Pagination";

const fileToneMap: Record<string, "destructive" | "default" | "secondary" | "outline"> = {
  PDF: "destructive",
  DOCX: "default",
  DOC: "default",
  PPTX: "secondary",
  PPT: "secondary",
  XLSX: "secondary",
  XLS: "secondary",
  CSV: "secondary",
  TXT: "outline",
};

function getFileExtension(fileUrl?: string, fileType?: string): string {
  if (fileUrl) {
    try {
      const cleanUrl = fileUrl.split("?")[0].split("#")[0];
      const ext = cleanUrl.split(".").pop()?.toUpperCase().trim();
      if (ext && ["PDF", "DOCX", "DOC", "XLSX", "XLS", "PPTX", "PPT", "CSV", "TXT"].includes(ext)) {
        return ext;
      }
    } catch {
      // fallback
    }
  }

  if (fileType) {
    const ft = fileType.toLowerCase();
    if (ft.includes("pdf")) return "PDF";
    if (ft.includes("spreadsheetml") || ft.includes("xlsx")) return "XLSX";
    if (ft.includes("excel") || ft.endsWith("/xls")) return "XLS";
    if (ft.includes("wordprocessingml") || ft.includes("docx")) return "DOCX";
    if (ft.includes("msword") || ft.endsWith("/doc")) return "DOC";
    if (ft.includes("presentationml") || ft.includes("pptx")) return "PPTX";
    if (ft.includes("csv")) return "CSV";
    if (ft.includes("text")) return "TXT";
  }

  return "DOC";
}

function formatDate(dateStr?: string | { value?: string }): string {
  if (!dateStr) return "";
  const raw = typeof dateStr === "object" && (dateStr as any)?.value ? (dateStr as any).value : String(dateStr);
  try {
    const d = new Date(raw);
    if (isNaN(d.getTime())) return raw;
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  } catch {
    return String(raw);
  }
}

function DocumentsContent() {
  const searchParams = useSearchParams();

  const urlCourseId = searchParams?.get("courseId") || "";
  const urlBatchId = searchParams?.get("batchId") || "";
  const urlModuleId = searchParams?.get("moduleId") || "";
  const urlSearch = searchParams?.get("search") || "";
  const urlPage = Math.max(1, parseInt(searchParams?.get("page") || "1", 10) || 1);

  const [batches, setBatches] = useState<BatchFilterItem[]>([]);
  const [courses, setCourses] = useState<CourseFilterItem[]>([]);
  const [modules, setModules] = useState<BackendModuleItem[]>([]);
  const [loadingRef, setLoadingRef] = useState(true);

  const [selectedBatchId, setSelectedBatchId] = useState<string>(urlBatchId || "all");
  const [selectedCourseId, setSelectedCourseId] = useState<string>(urlCourseId || "all");
  const [selectedModuleId, setSelectedModuleId] = useState<string>(urlModuleId || "all");
  const [searchQuery, setSearchQuery] = useState(urlSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(urlSearch);
  const [page, setPage] = useState<number>(urlPage);
  const limit = 10;
  const [pagination, setPagination] = useState<PaginationMetadata | null>(null);

  const [documents, setDocuments] = useState<BackendDocumentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [editingDocument, setEditingDocument] = useState<BackendDocumentItem | null>(null);
  const [previewDocument, setPreviewDocument] = useState<BackendDocumentItem | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const isFirstMountRef = useRef(true);

  // Load reference filter options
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
          if (found?.courseId) {
            setSelectedCourseId(found.courseId);
          } else if (!urlCourseId) {
            setSelectedCourseId("none");
          }
        } else if (urlCourseId) {
          setSelectedCourseId(urlCourseId);
          if (!urlBatchId) {
            setSelectedBatchId("all");
          }
        }
      } catch (err) {
        console.error("Failed to load reference data for documents:", err);
      } finally {
        if (mounted) setLoadingRef(false);
      }
    }

    loadReferenceData();
    return () => {
      mounted = false;
    };
  }, [urlBatchId, urlCourseId]);

  // Load modules for the selected course
  useEffect(() => {
    if (!selectedCourseId || selectedCourseId === "all" || selectedCourseId === "none") {
      setModules([]);
      return;
    }

    let mounted = true;
    getModulesApi({ courseId: selectedCourseId })
      .then((res) => {
        if (mounted) {
          setModules(res?.modules || []);
        }
      })
      .catch(() => {
        if (mounted) setModules([]);
      });

    return () => {
      mounted = false;
    };
  }, [selectedCourseId]);

  // Debounce search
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

  const fetchDocuments = useCallback(async () => {
    if (selectedCourseId === "none") {
      setDocuments([]);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const res = await getDocumentsApi({
        courseId: selectedCourseId && selectedCourseId !== "all" ? selectedCourseId : undefined,
        batchId: selectedBatchId && selectedBatchId !== "all" ? selectedBatchId : undefined,
        moduleId: selectedModuleId && selectedModuleId !== "all" ? selectedModuleId : undefined,
        search: debouncedSearch.trim() || undefined,
        page,
        limit,
      });

      if (res.success && Array.isArray(res.documents)) {
        setDocuments(res.documents);
        if (res.pagination) {
          setPagination(res.pagination);
        }
      } else {
        setDocuments([]);
      }
    } catch (err: any) {
      console.error("Failed to load documents:", err);
      setError(err?.response?.data?.message || "Failed to load course materials.");
      setDocuments([]);
    } finally {
      setLoading(false);
    }
  }, [selectedCourseId, selectedBatchId, selectedModuleId, debouncedSearch, page, limit]);

  useEffect(() => {
    if (!loadingRef) {
      fetchDocuments();
    }
  }, [fetchDocuments, loadingRef]);

  const handleDownload = async (doc: BackendDocumentItem) => {
    try {
      const ext = getFileExtension(doc.fileUrl, doc.fileType);
      const blob = await downloadDocumentFileApi(doc.id, false);
      const url = URL.createObjectURL(blob);
      const fileName = doc.originalFileName || `${doc.title}.${ext.toLowerCase()}`;
      triggerDownload(url, fileName);
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      toast.success("Download started.");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to download material.");
    }
  };

  const handleDelete = async (doc: BackendDocumentItem) => {
    if (!window.confirm(`Are you sure you want to delete "${doc.title}"?`)) {
      return;
    }

    setDeletingId(doc.id);
    try {
      const res = await deleteDocumentApi(doc.id);
      if (res.success) {
        toast.success("Material deleted successfully.");
        fetchDocuments();
      } else {
        toast.error(res.message || "Failed to delete material.");
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to delete material.");
    } finally {
      setDeletingId(null);
    }
  };

  const handleClearFilters = () => {
    setSearchQuery("");
    setDebouncedSearch("");
    setSelectedBatchId("all");
    setSelectedCourseId("all");
    setSelectedModuleId("all");
    setPage(1);
  };

  const cleanTitle = selectedBatch
    ? cleanDisplayString(selectedBatch.name || selectedBatch.batchName)
    : selectedCourse
    ? cleanDisplayString(selectedCourse.name || selectedCourse.courseName)
    : "All Learning Materials";

  return (
    <div className="w-full min-w-0 max-w-full space-y-6">
      {/* Header & Filter Toolbar */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#3A2A22]">Course Materials</h1>
          <p className="mt-1 text-sm text-[#8C7A70]">
            Manage reference documents, study guides, slides, and learning assets.
          </p>
        </div>

        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Search Input */}
          <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#8C7A70]"
            />
            <Input
              type="text"
              placeholder="Search materials..."
              aria-label="Search materials"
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

          {/* Batch Selector */}
          <div className="w-full sm:w-44">
            <Select
              value={selectedBatchId}
              onValueChange={(val) => {
                setPage(1);
                setSelectedBatchId(val);
                if (val !== "all") {
                  const b = batches.find((x) => x.id === val);
                  if (b?.courseId) setSelectedCourseId(b.courseId);
                }
              }}
              disabled={loadingRef || batches.length === 0}
            >
              <SelectTrigger className="h-10 rounded-xl border-[#F0DED4] bg-white text-xs font-semibold text-[#233047] shadow-xs focus:ring-[#DE896A]/20">
                <SelectValue placeholder="All Batches">
                  {selectedBatchId === "all"
                    ? "All Batches"
                    : (() => {
                        const b = batches.find((x) => x.id === selectedBatchId);
                        return b ? cleanDisplayString(b.batchName || b.name) : undefined;
                      })()}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Batches</SelectItem>
                {batches.map((b) => (
                  <SelectItem key={b.id} value={b.id}>
                    {cleanDisplayString(b.batchName || b.name)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Course Selector */}
          <div className="w-full sm:w-48">
            <Select
              value={selectedCourseId}
              onValueChange={(val) => {
                setPage(1);
                setSelectedCourseId(val);
                setSelectedModuleId("all");
              }}
              disabled={loadingRef}
            >
              <SelectTrigger className="h-10 rounded-xl border-[#F0DED4] bg-white text-xs font-semibold text-[#233047] shadow-xs focus:ring-[#DE896A]/20">
                <SelectValue placeholder="All Courses">
                  {selectedCourseId === "all"
                    ? "All Courses"
                    : (() => {
                        const c = courses.find((x) => x.id === selectedCourseId);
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

          {/* Module Selector (if course selected) */}
          {modules.length > 0 && (
            <div className="w-full sm:w-44">
              <Select
                value={selectedModuleId}
                onValueChange={(val) => {
                  setPage(1);
                  setSelectedModuleId(val);
                }}
              >
                <SelectTrigger className="h-10 rounded-xl border-[#F0DED4] bg-white text-xs font-semibold text-[#233047] shadow-xs focus:ring-[#DE896A]/20">
                  <SelectValue placeholder="All Modules">
                    {selectedModuleId === "all"
                      ? "All Modules"
                      : (() => {
                          const m = modules.find((x) => x.id === selectedModuleId);
                          return m ? cleanDisplayString(m.moduleName || m.title) : undefined;
                        })()}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Modules</SelectItem>
                  {modules.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {cleanDisplayString(m.moduleName || m.title)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Clear Filters */}
          {(searchQuery || selectedBatchId !== "all" || selectedCourseId !== "all" || selectedModuleId !== "all" || page > 1) && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleClearFilters}
              className="h-10 rounded-xl border-[#F0DED4] bg-white px-3 text-xs text-[#8C7A70] hover:bg-[#FBECE7] hover:text-[#3A2A22]"
            >
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
              Clear
            </Button>
          )}

          <Button
            onClick={() => setUploadModalOpen(true)}
            className="h-10 rounded-xl bg-[#DE896A] text-xs font-semibold text-white hover:bg-[#C87556] shadow-xs"
          >
            <Upload className="mr-1.5 h-4 w-4" /> Upload Material
          </Button>
        </div>
      </div>

      {/* Context Hero Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-[#F5E2DA] bg-gradient-to-r from-[#FFFBF9] via-[#FFF6F2] to-[#FAF3EF] p-5 shadow-xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="border-[#DE896A] text-[#DE896A] bg-[#FFF6F2]">
                <Sparkles className="mr-1 h-3 w-3" />
                {selectedBatch ? "BATCH SCOPED" : selectedCourse ? "COURSE SCOPED" : "ALL MATERIALS"}
              </Badge>

              {selectedBatch && (
                <Badge variant="secondary">
                  <Users className="mr-1 h-3 w-3" />
                  BATCH: {cleanDisplayString(selectedBatch.batchName || selectedBatch.name)}
                </Badge>
              )}

              {selectedCourse && (
                <Badge variant="secondary">
                  COURSE: {cleanDisplayString(selectedCourse.courseName || selectedCourse.name)}
                </Badge>
              )}
            </div>

            <h2 className="text-xl font-bold text-[#233047] truncate">{cleanTitle}</h2>
            <p className="text-xs text-[#8C7A70]">
              Browse and distribute learning files, reference PDFs, and lecture presentations.
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-xl border border-[#F5E2DA] bg-white px-3 py-1.5 text-xs font-semibold text-[#233047] shadow-xs">
              <Layers className="h-3.5 w-3.5 text-[#DE896A]" />
              {documents.length} {documents.length === 1 ? "Material" : "Materials"}
            </div>
          </div>
        </div>
      </div>

      {/* Materials List Card */}
      <Card className="rounded-2xl border-[#F5E2DA] shadow-xs overflow-hidden bg-white">
        <CardContent className="divide-y divide-[#F5E2DA] p-0">
          {loading ? (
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
                  <div className="h-8 w-32 rounded-lg bg-[#FAF7F5]" />
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="p-8 text-center space-y-3">
              <AlertCircle className="mx-auto h-8 w-8 text-red-500" />
              <p className="text-sm font-semibold text-[#233047]">Failed to load materials</p>
              <p className="text-xs text-[#8C7A70] max-w-md mx-auto">{error}</p>
              <Button
                variant="outline"
                size="sm"
                onClick={fetchDocuments}
                className="rounded-xl border-[#DE896A] text-[#DE896A] hover:bg-[#FFF6F2]"
              >
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Retry
              </Button>
            </div>
          ) : documents.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FAF7F5] text-[#DE896A]">
                <FileText className="h-6 w-6" />
              </div>
              <h3 className="text-base font-bold text-[#233047]">No materials found</h3>
              <p className="text-xs text-[#8C7A70] max-w-md mx-auto">
                {searchQuery || selectedBatchId !== "all" || selectedCourseId !== "all"
                  ? "No materials match your current filter settings. Try clearing your filters."
                  : "No learning materials have been uploaded for this curriculum yet."}
              </p>
              <div className="pt-2">
                <Button
                  size="sm"
                  onClick={() => setUploadModalOpen(true)}
                  className="rounded-xl bg-[#DE896A] text-xs font-semibold text-white hover:bg-[#C87556]"
                >
                  <Upload className="mr-1.5 h-4 w-4" /> Upload First Material
                </Button>
              </div>
            </div>
          ) : (
            documents.map((doc) => {
              const ext = getFileExtension(doc.fileUrl, doc.fileType);
              const courseTitle = cleanDisplayString(doc.courseName);
              const moduleTitle = cleanDisplayString(doc.moduleName);

              return (
                <div
                  key={doc.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 hover:bg-[#FFFBF9] transition-colors"
                >
                  <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FAF3EF] text-[#DE896A]">
                      {ext === "XLSX" || ext === "CSV" ? (
                        <FileSpreadsheet className="h-6 w-6" />
                      ) : (
                        <FileText className="h-6 w-6" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-bold text-[#233047] truncate">
                          {doc.title}
                        </h4>
                        <Badge variant={fileToneMap[ext] || "outline"} className="text-[10px]">
                          {ext}
                        </Badge>
                        {doc.fileSize && (
                          <span className="text-[11px] text-[#8C7A70]">
                            {formatFileSize(doc.fileSize)}
                          </span>
                        )}
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[#8C7A70]">
                        {courseTitle && (
                          <span className="flex items-center gap-1">
                            <BookOpen className="h-3 w-3 text-[#DE896A]" />
                            {courseTitle}
                          </span>
                        )}
                        {moduleTitle && (
                          <span className="flex items-center gap-1">
                            <Layers className="h-3 w-3 text-[#DE896A]" />
                            {moduleTitle}
                          </span>
                        )}
                        <span>Uploaded {formatDate(doc.uploadedAt || doc.createdAt)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPreviewDocument(doc)}
                      className="h-8 px-2.5 rounded-xl border-[#F0DED4] text-xs text-[#233047] hover:bg-[#FFF6F2]"
                      title="Preview Material"
                    >
                      <Eye className="h-3.5 w-3.5 mr-1 text-[#DE896A]" /> Preview
                    </Button>

                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleDownload(doc)}
                      className="h-8 px-2.5 rounded-xl border-[#F0DED4] text-xs text-[#233047] hover:bg-[#FFF6F2]"
                      title="Download File"
                    >
                      <Download className="h-3.5 w-3.5 mr-1 text-[#DE896A]" /> Download
                    </Button>

                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setEditingDocument(doc)}
                      className="h-8 w-8 p-0 rounded-xl text-[#8C7A70] hover:text-[#233047] hover:bg-[#FAF3EF]"
                      title="Edit Title"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>

                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDelete(doc)}
                      disabled={deletingId === doc.id}
                      className="h-8 w-8 p-0 rounded-xl text-red-500 hover:text-red-700 hover:bg-red-50"
                      title="Delete Material"
                    >
                      {deletingId === doc.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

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
          itemLabel="materials"
          loading={loading}
        />
      )}

      {/* Modals */}
      <UploadDocumentModal
        open={uploadModalOpen}
        onOpenChange={setUploadModalOpen}
        defaultCourseId={selectedCourseId !== "all" && selectedCourseId !== "none" ? selectedCourseId : undefined}
        defaultBatchId={selectedBatchId !== "all" ? selectedBatchId : undefined}
        defaultModuleId={selectedModuleId !== "all" ? selectedModuleId : undefined}
        onSuccess={() => {
          fetchDocuments();
        }}
      />

      <RenameDocumentModal
        open={Boolean(editingDocument)}
        onOpenChange={(open) => !open && setEditingDocument(null)}
        document={editingDocument}
        onSuccess={() => {
          fetchDocuments();
        }}
      />

      <DocumentPreviewModal
        open={Boolean(previewDocument)}
        onOpenChange={(open) => !open && setPreviewDocument(null)}
        document={previewDocument}
        onDownload={handleDownload}
      />
    </div>
  );
}

export default function TrainerDocumentsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4 p-6 animate-pulse">
          <div className="h-24 rounded-2xl bg-white/60" />
          <div className="h-64 rounded-2xl bg-white/60" />
        </div>
      }
    >
      <DocumentsContent />
    </Suspense>
  );
}
