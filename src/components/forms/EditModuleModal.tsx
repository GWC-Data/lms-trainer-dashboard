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
import { updateModuleApi } from "@/services/api/trainerCoursesApi";
import type { BackendModuleItem } from "@/services/types/trainerCourses.types";
import { cleanDisplayString } from "@/lib/utils";

interface EditModuleModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  module: BackendModuleItem | null;
  onSuccess?: () => void;
}

export default function EditModuleModal({
  open,
  onOpenChange,
  module,
  onSuccess,
}: EditModuleModalProps) {
  const [moduleName, setModuleName] = useState("");
  const [moduleDescription, setModuleDescription] = useState("");
  const [durationHours, setDurationHours] = useState<string>("");
  const [orderIndex, setOrderIndex] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (open && module) {
      setModuleName(cleanDisplayString(module.moduleName || module.title || ""));
      setModuleDescription(module.moduleDescription || "");
      setDurationHours(
        module.durationHours !== undefined && module.durationHours !== null
          ? String(module.durationHours)
          : ""
      );
      setOrderIndex(
        module.orderIndex !== undefined && module.orderIndex !== null
          ? String(module.orderIndex)
          : ""
      );
      setSubmitError(null);
    }
  }, [open, module]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!module) return;

    setSubmitError(null);
    const cleanTitle = moduleName.trim();
    if (!cleanTitle) {
      setSubmitError("Module title is required.");
      return;
    }

    setSubmitting(true);
    try {
      const parsedDuration = durationHours.trim() ? parseFloat(durationHours.trim()) : undefined;
      const parsedOrder = orderIndex.trim() ? parseInt(orderIndex.trim(), 10) : undefined;

      const response = await updateModuleApi(module.id, {
        moduleName: cleanTitle,
        moduleDescription: moduleDescription.trim(),
        durationHours: isNaN(parsedDuration as number) ? undefined : parsedDuration,
        orderIndex: isNaN(parsedOrder as number) ? undefined : parsedOrder,
      });

      if (response.success) {
        toast.success(response.message || "Module updated successfully.");
        onSuccess?.();
        onOpenChange(false);
      } else {
        setSubmitError(response.message || "Failed to update module.");
        toast.error(response.message || "Failed to update module.");
      }
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        "Failed to update module. Please try again.";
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
          <DialogTitle>Edit Curriculum Module</DialogTitle>
          <DialogDescription>
            Update module details, order position, and duration for this course.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          {submitError && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              {submitError}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#233047]">
              Module Title <span className="text-red-500">*</span>
            </label>
            <Input
              type="text"
              placeholder="e.g. Core System Architecture"
              value={moduleName}
              onChange={(e) => setModuleName(e.target.value)}
              className="h-10 rounded-xl border-[#F0DED4] bg-white text-xs font-medium focus:ring-[#DE896A]/20"
              required
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#233047]">
              Module Description
            </label>
            <textarea
              placeholder="Brief description of the topics covered in this module..."
              value={moduleDescription}
              onChange={(e) => setModuleDescription(e.target.value)}
              rows={3}
              className="w-full rounded-xl border border-[#F0DED4] bg-white p-3 text-xs font-medium text-[#233047] placeholder:text-[#8C7A70] focus:border-[#DE896A] focus:outline-hidden focus:ring-2 focus:ring-[#DE896A]/20"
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
                className="h-10 rounded-xl border-[#F0DED4] bg-white text-xs font-medium focus:ring-[#DE896A]/20"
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
                placeholder="e.g. 4.5"
                value={durationHours}
                onChange={(e) => setDurationHours(e.target.value)}
                className="h-10 rounded-xl border-[#F0DED4] bg-white text-xs font-medium focus:ring-[#DE896A]/20"
              />
            </div>
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="rounded-xl border-[#F0DED4] text-xs text-[#8C7A70] hover:bg-[#FAF7F5]"
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={submitting}
              className="rounded-xl bg-[#DE896A] text-xs font-semibold text-white hover:bg-[#C87556]"
            >
              {submitting ? "Saving..." : "Save Changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
