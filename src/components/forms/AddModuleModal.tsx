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
import {
  getTrainerFiltersApi,
  createModuleApi,
} from "@/services/api/trainerCoursesApi";
import type { BatchFilterItem } from "@/services/types/trainerCourses.types";
import { cleanDisplayString } from "@/lib/utils";

interface AddModuleModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultBatchId?: string;
  defaultCourseId?: string;
  onSuccess?: () => void;
}

export default function AddModuleModal({
  open,
  onOpenChange,
  defaultBatchId,
  defaultCourseId,
  onSuccess,
}: AddModuleModalProps) {
  const [batches, setBatches] = useState<BatchFilterItem[]>([]);
  const [loadingBatches, setLoadingBatches] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [durationHours, setDurationHours] = useState("");
  const [orderIndex, setOrderIndex] = useState("");
  const [batchId, setBatchId] = useState(defaultBatchId || "");

  const selectedBatch = batches.find((b) => b.id === batchId);
  const derivedCourseId = defaultCourseId || selectedBatch?.courseId || "";
  const derivedCourseName = cleanDisplayString(selectedBatch?.courseName);

  useEffect(() => {
    if (!open) {
      setSubmitError(null);
      return;
    }

    let isMounted = true;
    const fetchBatches = async () => {
      try {
        setLoadingBatches(true);
        const data = await getTrainerFiltersApi();
        if (isMounted) {
          const rawBatches = data?.batches || [];
          const filteredBatches = defaultCourseId
            ? rawBatches.filter((b) => b.courseId === defaultCourseId)
            : rawBatches;
          setBatches(filteredBatches.length > 0 ? filteredBatches : rawBatches);
          const initialBatchId =
            defaultBatchId ||
            (filteredBatches.length === 1 ? filteredBatches[0].id : "");
          setBatchId(initialBatchId);
          setTitle("");
          setDescription("");
          setDurationHours("");
          setOrderIndex("");
        }
      } catch (err) {
        console.error("Failed to load batches for module modal:", err);
      } finally {
        if (isMounted) setLoadingBatches(false);
      }
    };

    fetchBatches();
    return () => {
      isMounted = false;
    };
  }, [open, defaultBatchId, defaultCourseId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setSubmitError("Module title is required.");
      return;
    }

    if (!batchId && !derivedCourseId) {
      setSubmitError("Please select a batch or course.");
      return;
    }

    setSubmitting(true);
    try {
      const parsedDuration = durationHours.trim() ? parseFloat(durationHours.trim()) : undefined;
      const parsedOrder = orderIndex.trim() ? parseInt(orderIndex.trim(), 10) : undefined;

      const response = await createModuleApi({
        title: cleanTitle,
        batchId: batchId || undefined,
        courseId: derivedCourseId || undefined,
        moduleDescription: description.trim() || undefined,
        durationHours: isNaN(parsedDuration as number) ? undefined : parsedDuration,
        orderIndex: isNaN(parsedOrder as number) ? undefined : parsedOrder,
      });

      if (response.success) {
        toast.success(response.message || "Module created successfully.");
        onSuccess?.();
        onOpenChange(false);
      } else {
        setSubmitError(response.message || "Failed to create module.");
        toast.error(response.message || "Failed to create module.");
      }
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        "Failed to create module. Please try again.";
      setSubmitError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add Curriculum Module</DialogTitle>
          <DialogDescription>
            Create a new module for your assigned instructional curriculum.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          {submitError && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-600">
              {submitError}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#233047]">
              Module Title <span className="text-red-500">*</span>
            </label>
            <Input
              type="text"
              placeholder="e.g. Introduction to Cloud Architecture"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="rounded-xl border-[#F0EAE6] text-xs font-medium focus:border-[#DE896A]"
              disabled={submitting}
              required
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#233047]">
              Module Description
            </label>
            <textarea
              placeholder="Brief overview of module syllabus and objectives..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              className="w-full rounded-xl border border-[#F0EAE6] bg-white p-2.5 text-xs font-medium text-[#233047] placeholder:text-[#8C7A70] focus:border-[#DE896A] focus:outline-hidden focus:ring-2 focus:ring-[#DE896A]/20"
              disabled={submitting}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#233047]">
                Order Index
              </label>
              <Input
                type="number"
                min="1"
                placeholder="e.g. 1"
                value={orderIndex}
                onChange={(e) => setOrderIndex(e.target.value)}
                className="h-10 rounded-xl border-[#F0EAE6] text-xs font-medium focus:border-[#DE896A]"
                disabled={submitting}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#233047]">
                Duration (Hours)
              </label>
              <Input
                type="number"
                step="0.5"
                min="0"
                placeholder="e.g. 3.0"
                value={durationHours}
                onChange={(e) => setDurationHours(e.target.value)}
                className="h-10 rounded-xl border-[#F0EAE6] text-xs font-medium focus:border-[#DE896A]"
                disabled={submitting}
              />
            </div>
          </div>

          {batches.length > 0 && (
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#233047]">
                Assigned Batch {defaultCourseId ? "(Optional)" : <span className="text-red-500">*</span>}
              </label>
              <Select
                value={batchId}
                onValueChange={setBatchId}
                disabled={loadingBatches || submitting}
              >
                <SelectTrigger className="rounded-xl border-[#F0EAE6] text-xs">
                  <SelectValue
                    placeholder={
                      loadingBatches
                        ? "Loading batches..."
                        : defaultCourseId
                        ? "Select a batch (optional)"
                        : "Select batch"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {defaultCourseId && (
                    <SelectItem value="none">No batch (Course-wide)</SelectItem>
                  )}
                  {batches.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {cleanDisplayString(b.batchName || b.name)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {derivedCourseName && (
                <p className="text-[11px] text-[#8C7A70]">
                  Associated Course: <span className="font-semibold text-[#233047]">{derivedCourseName}</span>
                </p>
              )}
            </div>
          )}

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
              Create Module
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
