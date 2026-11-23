"use client";

import React, { useEffect, useState, useMemo } from "react";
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
import { Upload, FileText, X, AlertCircle, Calendar as CalendarIcon, Loader2 } from "lucide-react";
import { getTrainerFiltersApi } from "@/services/api/trainerCoursesApi";
import { createAssignmentApi } from "@/services/api/trainerAssignmentsApi";
import type { BatchFilterItem, CourseFilterItem } from "@/services/types/trainerCourses.types";
import { cleanDisplayString } from "@/lib/utils";

interface AddAssignmentModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultBatchId?: string;
  defaultCourseId?: string;
  onSuccess?: () => void;
}

function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function AddAssignmentModal({
  open,
  onOpenChange,
  defaultBatchId,
  defaultCourseId,
  onSuccess,
}: AddAssignmentModalProps) {
  const [batches, setBatches] = useState<BatchFilterItem[]>([]);
  const [courses, setCourses] = useState<CourseFilterItem[]>([]);
  const [loadingFilters, setLoadingFilters] = useState(false);

  // Form states
  const [title, setTitle] = useState("");
  const [batchId, setBatchId] = useState("");
  const [courseId, setCourseId] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const todayStr = useMemo(() => getTodayDateString(), []);

  // Fetch batches & courses once modal opens
  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    setLoadingFilters(true);
    setSubmitError(null);
    setFileError(null);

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
        setTitle("");
        setDueDate("");
        setSelectedFile(null);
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
    if (!batchId) {
      if (!defaultCourseId) setCourseId("");
      return;
    }

    const matchedBatch = batches.find((b) => b.id === batchId);
    if (matchedBatch?.courseId) {
      setCourseId(matchedBatch.courseId);
    }
  }, [batchId, batches, defaultCourseId]);

  // Lookup human-readable names for triggers
  const selectedBatchObj = batches.find((b) => b.id === batchId);
  const selectedBatchLabel = selectedBatchObj
    ? cleanDisplayString(selectedBatchObj.batchName || selectedBatchObj.name)
    : "Select Target Batch";

  const selectedCourseObj = courses.find((c) => c.id === courseId);
  const selectedCourseLabel = selectedCourseObj
    ? cleanDisplayString(selectedCourseObj.courseName || selectedCourseObj.name)
    : "Auto-resolved Course";

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFileError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size === 0) {
      setFileError("Invalid or empty file.");
      e.target.value = "";
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setFileError("File size must be 5 MB or less.");
      e.target.value = "";
      return;
    }

    const ext = `.${file.name.split(".").pop()?.toLowerCase()}`;
    const allowed = [".pdf", ".doc", ".docx", ".xls", ".xlsx"];
    if (!allowed.includes(ext)) {
      setFileError("Allowed formats: PDF, Word (.doc, .docx), Excel (.xls, .xlsx).");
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
      toast.error("Assignment title is required.");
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
    if (!dueDate) {
      toast.error("Please set a valid due date.");
      return;
    }
    if (dueDate < todayStr) {
      setSubmitError("Due date cannot be in the past.");
      toast.error("Due date cannot be in the past.");
      return;
    }

    try {
      setSubmitting(true);
      const formData = new FormData();
      formData.append("title", cleanTitle);
      formData.append("batchId", batchId.trim());
      formData.append("courseId", courseId.trim());
      formData.append("dueDate", dueDate.trim());
      if (selectedFile) {
        formData.append("file", selectedFile);
      }

      const res = await createAssignmentApi(formData);
      if (res.success) {
        toast.success(`Assignment "${cleanTitle}" created successfully`);
        onOpenChange(false);
        onSuccess?.();
      } else {
        const msg = res.message || "Failed to create assignment.";
        setSubmitError(msg);
        toast.error(msg);
      }
    } catch (err: unknown) {
      console.error("Error creating assignment:", err);
      const apiErr = err as { response?: { data?: { message?: string } }; message?: string };
      const msg =
        apiErr?.response?.data?.message ||
        apiErr?.message ||
        "Failed to create assignment. Please try again.";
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
            Create New Assignment
          </DialogTitle>
          <DialogDescription className="text-xs text-[#8C7A70]">
            Deploy coursework tasks to your enrolled cohorts with optional reference files.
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
              Assignment Title <span className="text-[#DE896A]">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Week 3 System Architecture Case Study"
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

          {/* Due Date */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#233047]">
              Submission Deadline <span className="text-[#DE896A]">*</span>
            </label>
            <div className="relative">
              <input
                type="date"
                min={todayStr}
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#F0EAE6] bg-white px-3.5 text-xs font-medium text-[#233047] focus:border-[#DE896A] focus:outline-none focus:ring-2 focus:ring-[#DE896A]/20 transition-all"
                required
              />
              <CalendarIcon className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#8C7A70]" />
            </div>
            <p className="text-[11px] text-[#8C7A70]">Due date cannot be set in the past.</p>
          </div>

          {/* Attachment Upload */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#233047]">
              Reference Attachment (Optional)
            </label>
            {selectedFile ? (
              <div className="flex items-center justify-between rounded-xl border border-[#FADCD1] bg-[#FFF6F2] p-3">
                <div className="flex items-center gap-2.5 overflow-hidden">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#DE896A]/10 text-[#DE896A]">
                    <FileText className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[#233047]">
                      {selectedFile.name}
                    </p>
                    <p className="text-[10px] text-[#8C7A70]">
                      {formatBytes(selectedFile.size)}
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
                <Upload className="h-6 w-6 text-[#DE896A] mb-1.5" />
                <span className="text-xs font-semibold text-[#233047]">
                  Upload instructions or starter files
                </span>
                <span className="text-[11px] text-[#8C7A70] mt-0.5">
                  PDF, Word (.doc, .docx) or Excel (.xls, .xlsx) up to 5 MB
                </span>
                <input
                  type="file"
                  onChange={handleFileChange}
                  accept=".pdf,.doc,.docx,.xls,.xlsx"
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
                  Creating...
                </>
              ) : (
                "Create Assignment"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
