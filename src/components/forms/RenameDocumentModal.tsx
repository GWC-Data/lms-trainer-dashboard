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
import { Input } from "@/components/ui/Input";
import { updateDocumentApi } from "@/services/api/trainerCoursesApi";
import type { BackendDocumentItem } from "@/services/types/trainerCourses.types";

interface RenameDocumentModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  document: BackendDocumentItem | null;
  onSuccess?: () => void;
}

export default function RenameDocumentModal({
  open,
  onOpenChange,
  document,
  onSuccess,
}: RenameDocumentModalProps) {
  const [title, setTitle] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTitle(document?.title || "");
      setError(null);
    }
  }, [open, document]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!document) return;

    const trimmed = title.trim();
    if (!trimmed) {
      setError("Title is required.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const response = await updateDocumentApi(document.id, trimmed);
      if (response.success) {
        toast.success("Material updated successfully.");
        onSuccess?.();
        onOpenChange(false);
      } else {
        setError(response.message || "Failed to update material.");
        toast.error(response.message || "Failed to update material.");
      }
    } catch (err: any) {
      const msg = err?.response?.data?.message || "Failed to update material.";
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit Material Title</DialogTitle>
          <DialogDescription>Update this learning material&apos;s display title.</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-600">
              {error}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#233047]">
              Material Title <span className="text-red-500">*</span>
            </label>
            <Input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="rounded-xl border-[#F0EAE6] text-xs font-medium focus:border-[#DE896A]"
              disabled={submitting}
              required
            />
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
              Save Changes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
