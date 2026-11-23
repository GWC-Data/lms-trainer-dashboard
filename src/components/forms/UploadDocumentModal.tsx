"use client";

import React, { useState, useEffect } from "react";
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
import { Input } from "@/components/ui/Input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/Select";
import FileDropzone from "@/components/ui/FileDropzone";
import {
  getTrainerFiltersApi,
  getModulesApi,
  uploadDocumentApi,
} from "@/services/api/trainerCoursesApi";
import type {
  CourseFilterItem,
  BatchFilterItem,
  BackendModuleItem,
} from "@/services/types/trainerCourses.types";
import { cleanDisplayString } from "@/lib/utils";

interface UploadDocumentModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultBatchId?: string;
  defaultCourseId?: string;
  defaultModuleId?: string;
  onSuccess?: () => void;
}

export default function UploadDocumentModal({
  open,
  onOpenChange,
  defaultBatchId,
  defaultCourseId,
  defaultModuleId,
  onSuccess,
}: UploadDocumentModalProps) {
  const [courses, setCourses] = useState<CourseFilterItem[]>([]);
  const [batches, setBatches] = useState<BatchFilterItem[]>([]);
  const [modules, setModules] = useState<BackendModuleItem[]>([]);

  const [loadingRef, setLoadingRef] = useState(false);
  const [loadingModules, setLoadingModules] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string>("");
  const [courseId, setCourseId] = useState(defaultCourseId || "");
  const [batchId, setBatchId] = useState(defaultBatchId || "");
  const [moduleId, setModuleId] = useState(defaultModuleId || "");

  useEffect(() => {
    if (!open) {
      setSubmitError(null);
      setFile(null);
      setFileError("");
      return;
    }

    let isMounted = true;
    const fetchReference = async () => {
      try {
        setLoadingRef(true);
        const data = await getTrainerFiltersApi();
        if (isMounted) {
          setCourses(data?.courses || []);
          setBatches(data?.batches || []);

          const initialCourseId = defaultCourseId || data?.courses?.[0]?.id || "";
          setCourseId(initialCourseId);

          const matchingBatches = (data?.batches || []).filter(
            (b) => !initialCourseId || b.courseId === initialCourseId
          );
          const initialBatchId = defaultBatchId || matchingBatches[0]?.id || "";
          setBatchId(initialBatchId);
          setTitle("");
        }
      } catch (err) {
        console.error("Failed to load reference data for upload modal:", err);
      } finally {
        if (isMounted) setLoadingRef(false);
      }
    };

    fetchReference();
    return () => {
      isMounted = false;
    };
  }, [open, defaultBatchId, defaultCourseId]);

  // Load modules whenever courseId or batchId changes
  useEffect(() => {
    if (!open || !courseId) return;

    let isMounted = true;
    const fetchModulesForCourse = async () => {
      try {
        setLoadingModules(true);
        const res = await getModulesApi({
          courseId,
          batchId: batchId || undefined,
        });
        if (isMounted) {
          const list = res?.modules || [];
          setModules(list);
          if (defaultModuleId && list.some((m) => m.id === defaultModuleId)) {
            setModuleId(defaultModuleId);
          } else if (list.length > 0) {
            setModuleId(list[0].id);
          } else {
            setModuleId("");
          }
        }
      } catch (err) {
        console.error("Failed to load modules for upload modal:", err);
      } finally {
        if (isMounted) setLoadingModules(false);
      }
    };

    fetchModulesForCourse();
    return () => {
      isMounted = false;
    };
  }, [open, courseId, batchId, defaultModuleId]);

  const handleCourseChange = (newCourseId: string) => {
    setCourseId(newCourseId);
    const matchingBatches = batches.filter((b) => b.courseId === newCourseId);
    setBatchId(matchingBatches[0]?.id || "");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setSubmitError("Material title is required.");
      return;
    }

    if (!file) {
      setSubmitError("Please choose a file to upload.");
      return;
    }

    if (!courseId) {
      setSubmitError("Please select a target course.");
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("title", cleanTitle);
      formData.append("courseId", courseId);
      if (batchId) formData.append("batchId", batchId);
      if (moduleId) formData.append("moduleId", moduleId);

      const response = await uploadDocumentApi(formData);
      if (response.success) {
        toast.success(response.message || "Material uploaded successfully.");
        onSuccess?.();
        onOpenChange(false);
      } else {
        setSubmitError(response.message || "Failed to upload material.");
        toast.error(response.message || "Failed to upload material.");
      }
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        "Failed to upload material. Please try again.";
      setSubmitError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Upload Learning Material</DialogTitle>
          <DialogDescription>
            Attach reference documents, presentations, or guides for learners.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          {submitError && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-600">
              {submitError}
            </div>
          )}

          {/* File Dropzone */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#233047]">
              Document File <span className="text-red-500">*</span>
            </label>
            <FileDropzone
              file={file}
              onFileSelected={(f) => {
                setFile(f);
                if (!title) {
                  // Pre-fill title without extension
                  const nameWithoutExt = f.name.replace(/\.[^/.]+$/, "");
                  setTitle(nameWithoutExt);
                }
              }}
              error={fileError}
              onError={setFileError}
            />
          </div>

          {/* Title */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#233047]">
              Material Title <span className="text-red-500">*</span>
            </label>
            <Input
              type="text"
              placeholder="e.g. Chapter 1 Architecture Diagrams"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="rounded-xl border-[#F0EAE6] text-xs font-medium focus:border-[#DE896A]"
              disabled={submitting}
              required
            />
          </div>

          {/* Course & Batch Selection */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#233047]">
                Course <span className="text-red-500">*</span>
              </label>
              <Select
                value={courseId}
                onValueChange={handleCourseChange}
                disabled={loadingRef || submitting}
              >
                <SelectTrigger className="rounded-xl border-[#F0EAE6] text-xs">
                  <SelectValue
                    placeholder={loadingRef ? "Loading..." : "Select course"}
                  />
                </SelectTrigger>
                <SelectContent>
                  {courses.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {cleanDisplayString(c.courseName || c.name)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#233047]">
                Batch (Optional)
              </label>
              <Select
                value={batchId}
                onValueChange={setBatchId}
                disabled={loadingRef || submitting}
              >
                <SelectTrigger className="rounded-xl border-[#F0EAE6] text-xs">
                  <SelectValue placeholder="All Batches" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="">All Batches</SelectItem>
                  {batches
                    .filter((b) => !courseId || b.courseId === courseId)
                    .map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {cleanDisplayString(b.batchName || b.name)}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Module Selection */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#233047]">
              Curriculum Module (Optional)
            </label>
            <Select
              value={moduleId}
              onValueChange={setModuleId}
              disabled={loadingModules || submitting || modules.length === 0}
            >
              <SelectTrigger className="rounded-xl border-[#F0EAE6] text-xs">
                <SelectValue
                  placeholder={
                    loadingModules
                      ? "Loading modules..."
                      : modules.length === 0
                      ? "No modules available"
                      : "Select module"
                  }
                />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">None / Course-wide</SelectItem>
                {modules.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {cleanDisplayString(m.moduleName || m.title)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <DialogFooter className="mt-6 flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
              className="rounded-xl border-[#F0EAE6] text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              isLoading={submitting}
              className="rounded-xl bg-[#DE896A] text-xs font-semibold text-white hover:bg-[#C87556]"
            >
              Upload Material
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
