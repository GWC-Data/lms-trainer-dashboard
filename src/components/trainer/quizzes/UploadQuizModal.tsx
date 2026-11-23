"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/Select";
import { UploadCloud, FileSpreadsheet, X, AlertCircle, Loader2 } from "lucide-react";
import { getTrainerFiltersApi, getModulesApi } from "@/services/api/trainerCoursesApi";
import { uploadQuizApi } from "@/services/api/trainerQuizzesApi";
import type { BatchFilterItem, CourseFilterItem, BackendModuleItem } from "@/services/types/trainerCourses.types";
import { cleanDisplayString } from "@/lib/utils";

interface UploadQuizModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultBatchId?: string;
  defaultCourseId?: string;
  onSuccess?: () => void;
}

export function UploadQuizModal({
  open,
  onOpenChange,
  defaultBatchId,
  defaultCourseId,
  onSuccess,
}: UploadQuizModalProps) {
  const [batches, setBatches] = useState<BatchFilterItem[]>([]);
  const [courses, setCourses] = useState<CourseFilterItem[]>([]);
  const [modules, setModules] = useState<BackendModuleItem[]>([]);

  const [loadingFilters, setLoadingFilters] = useState(false);
  const [loadingModules, setLoadingModules] = useState(false);

  // Form states
  const [title, setTitle] = useState("");
  const [batchId, setBatchId] = useState("");
  const [courseId, setCourseId] = useState("");
  const [moduleId, setModuleId] = useState("");
  const [numberOfQuestions, setNumberOfQuestions] = useState("");
  const [status, setStatus] = useState<"published" | "draft">("published");

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Fetch batches & courses once modal opens
  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    setLoadingFilters(true);
    setSubmitError(null);
    setFileError(null);
    setSelectedFile(null);
    setTitle("");
    setNumberOfQuestions("");
    setStatus("published");

    getTrainerFiltersApi()
      .then((data) => {
        if (cancelled) return;
        setBatches(data?.batches || []);
        setCourses(data?.courses || []);

        const initialBatchId =
          defaultBatchId && (data?.batches || []).some((b) => b.id === defaultBatchId)
            ? defaultBatchId
            : "";
        const initialCourseId =
          defaultCourseId && (data?.courses || []).some((c) => c.id === defaultCourseId)
            ? defaultCourseId
            : "";

        setBatchId(initialBatchId);
        setCourseId(initialCourseId);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error("Failed to load filter options:", err);
        toast.error("Failed to load authorized batches.");
      })
      .finally(() => {
        if (!cancelled) setLoadingFilters(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, defaultBatchId, defaultCourseId]);

  // When Batch changes -> resolve Course automatically
  useEffect(() => {
    setModuleId("");
    setModules([]);

    if (!batchId) {
      if (!defaultCourseId) setCourseId("");
      return;
    }

    const matchedBatch = batches.find((b) => b.id === batchId);
    if (matchedBatch?.courseId) {
      setCourseId(matchedBatch.courseId);
    }
  }, [batchId, batches, defaultCourseId]);

  // When Course is resolved -> load modules
  useEffect(() => {
    if (!courseId || courseId === "none" || courseId === "all") {
      setModules([]);
      return;
    }

    let cancelled = false;
    setLoadingModules(true);
    getModulesApi({ courseId })
      .then((res) => {
        if (cancelled) return;
        setModules(res.modules || []);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error("Failed to load modules:", err);
        setModules([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingModules(false);
      });

    return () => {
      cancelled = true;
    };
  }, [courseId]);

  // Resolved Human-Readable Labels for SelectTriggers (No UUID display)
  const selectedBatchObj = batches.find((b) => b.id === batchId);
  const selectedBatchLabel = selectedBatchObj
    ? cleanDisplayString(selectedBatchObj.batchName || selectedBatchObj.name)
    : "Select Target Batch";

  const selectedCourseObj = courses.find((c) => c.id === courseId);
  const selectedCourseLabel = selectedCourseObj
    ? cleanDisplayString(selectedCourseObj.courseName || selectedCourseObj.name)
    : "Auto-resolved Course";

  const selectedModuleObj = modules.find((m) => m.id === moduleId);
  const selectedModuleLabel = selectedModuleObj
    ? cleanDisplayString(selectedModuleObj.moduleName || selectedModuleObj.title)
    : "Select Associated Module";

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFileError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size === 0) {
      setFileError("Invalid or empty file.");
      e.target.value = "";
      return;
    }

    if (file.size > 50 * 1024 * 1024) {
      setFileError("File size must be 50 MB or less.");
      e.target.value = "";
      return;
    }

    const ext = file.name.split(".").pop()?.toLowerCase();
    if (!ext || !["xlsx", "xls"].includes(ext)) {
      setFileError("Only Excel question files (.xlsx or .xls) are allowed.");
      e.target.value = "";
      return;
    }

    setSelectedFile(file);
    e.target.value = "";
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const cleanTitle = title.trim();
    if (!cleanTitle) {
      toast.error("Quiz title is required.");
      return;
    }
    if (!batchId) {
      toast.error("Please select a target batch.");
      return;
    }
    if (!courseId) {
      toast.error("Course could not be resolved from the selected batch.");
      return;
    }
    if (!moduleId) {
      toast.error("Please select an associated module.");
      return;
    }
    if (!selectedFile) {
      setFileError("An Excel question file (.xlsx or .xls) is required.");
      toast.error("Please upload an Excel question spreadsheet.");
      return;
    }

    try {
      setSubmitting(true);
      const formData = new FormData();
      formData.append("file", selectedFile);
      formData.append("title", cleanTitle);
      formData.append("batchId", batchId.trim());
      formData.append("courseId", courseId.trim());
      formData.append("moduleId", moduleId.trim());
      if (numberOfQuestions.trim()) {
        formData.append("numberOfQuestions", numberOfQuestions.trim());
      }
      formData.append("status", status === "published" ? "Published" : "Draft");

      const res = await uploadQuizApi(formData);
      if (res.success) {
        toast.success(`Quiz "${cleanTitle}" uploaded and created successfully`);
        onOpenChange(false);
        onSuccess?.();
      } else {
        const msg = res.message || "Failed to create quiz.";
        setSubmitError(msg);
        toast.error(msg);
      }
    } catch (err: unknown) {
      console.error("Error creating quiz:", err);
      const apiErr = err as { response?: { data?: { message?: string } }; message?: string };
      const msg =
        apiErr?.response?.data?.message ||
        apiErr?.message ||
        "Failed to upload quiz. Please check spreadsheet format.";
      setSubmitError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold text-[#233047]">
            Upload & Create Quiz
          </DialogTitle>
          <DialogDescription className="text-xs text-[#8C7A70]">
            Deploy auto-evaluated question pools from an Excel (.xlsx, .xls) spreadsheet.
          </DialogDescription>
        </DialogHeader>

        {submitError && (
          <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-500" />
            <span>{submitError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 pt-1">
          {/* Title */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#233047]">
              Quiz Title <span className="text-[#DE896A]">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Chapter 4 Knowledge Check"
              className="h-10 w-full rounded-xl border border-[#F0EAE6] bg-white px-3.5 text-xs font-medium text-[#233047] placeholder:text-[#B7A79D] focus:border-[#DE896A] focus:outline-none focus:ring-2 focus:ring-[#DE896A]/20 transition-all"
              required
            />
          </div>

          {/* Batch Selector */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#233047]">
              Target Batch <span className="text-[#DE896A]">*</span>
            </label>
            <Select value={batchId} onValueChange={(val) => setBatchId(val)}>
              <SelectTrigger className="h-10 rounded-xl border-[#F0EAE6] bg-white text-xs font-semibold text-[#233047]">
                <SelectValue placeholder="Select Target Batch">
                  {loadingFilters ? "Loading batches..." : selectedBatchLabel}
                </SelectValue>
              </SelectTrigger>
              <SelectContent className="max-h-56 min-w-[280px]">
                {batches.map((b) => (
                  <SelectItem key={b.id} value={b.id}>
                    {cleanDisplayString(b.batchName || b.name)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Associated Course (Auto-resolved) */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#233047]">
              Associated Course (Auto-resolved)
            </label>
            <div className="flex h-10 w-full items-center rounded-xl border border-[#F0EAE6] bg-[#FAF7F5] px-3.5 text-xs font-semibold text-[#4A3E39]">
              {selectedCourseLabel}
            </div>
          </div>

          {/* Module Selector */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#233047]">
              Curriculum Module <span className="text-[#DE896A]">*</span>
            </label>
            <Select value={moduleId} onValueChange={(val) => setModuleId(val)}>
              <SelectTrigger className="h-10 rounded-xl border-[#F0EAE6] bg-white text-xs font-semibold text-[#233047]">
                <SelectValue placeholder="Select Associated Module">
                  {loadingModules ? "Loading modules..." : selectedModuleLabel}
                </SelectValue>
              </SelectTrigger>
              <SelectContent className="max-h-56 min-w-[280px]">
                {modules.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {cleanDisplayString(m.moduleName || m.title)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Optional Question Count & Publishing Status */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#233047]">
                Total Questions (Optional)
              </label>
              <input
                type="number"
                min="1"
                value={numberOfQuestions}
                onChange={(e) => setNumberOfQuestions(e.target.value)}
                placeholder="e.g. 20"
                className="h-10 w-full rounded-xl border border-[#F0EAE6] bg-white px-3.5 text-xs font-medium text-[#233047] placeholder:text-[#B7A79D] focus:border-[#DE896A] focus:outline-none focus:ring-2 focus:ring-[#DE896A]/20 transition-all"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#233047]">
                Initial Status
              </label>
              <Select value={status} onValueChange={(val: any) => setStatus(val)}>
                <SelectTrigger className="h-10 rounded-xl border-[#F0EAE6] bg-white text-xs font-semibold text-[#233047]">
                  <SelectValue placeholder="Status">
                    {status === "published" ? "Published (Live)" : "Draft (Hidden)"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="published">Published (Live to Trainees)</SelectItem>
                  <SelectItem value="draft">Draft (Saved Only)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Excel File Upload Area */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#233047]">
              Excel Question Pool (.xlsx, .xls) <span className="text-[#DE896A]">*</span>
            </label>
            {selectedFile ? (
              <div className="flex items-center justify-between rounded-xl border border-[#FADCD1] bg-[#FFF6F2] p-3">
                <div className="flex items-center gap-2.5 overflow-hidden">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#DE896A]/10 text-[#DE896A]">
                    <FileSpreadsheet className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[#233047]">
                      {selectedFile.name}
                    </p>
                    <p className="text-[10px] text-[#8C7A70]">
                      {(selectedFile.size / 1024).toFixed(1)} KB
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedFile(null)}
                  className="rounded-lg p-1 text-[#8C7A70] hover:bg-white hover:text-red-500 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#F0EAE6] bg-[#FAF7F5] py-5 px-4 text-center hover:bg-[#FDF9F7] hover:border-[#DE896A]/40 transition-colors">
                <UploadCloud className="h-6 w-6 text-[#DE896A] mb-1.5" />
                <span className="text-xs font-semibold text-[#233047]">
                  Upload questions template spreadsheet
                </span>
                <span className="text-[11px] text-[#8C7A70] mt-0.5">
                  Excel (.xlsx, .xls) up to 50 MB
                </span>
                <input
                  type="file"
                  onChange={handleFileChange}
                  accept=".xlsx,.xls"
                  className="hidden"
                />
              </label>
            )}
            {fileError && <p className="text-xs text-red-600 mt-1">{fileError}</p>}
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={submitting}
              className="bg-[#DE896A] hover:bg-[#D47A5B] text-white"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                  Uploading...
                </>
              ) : (
                "Upload & Deploy Quiz"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
