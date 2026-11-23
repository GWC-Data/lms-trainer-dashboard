"use client";

import React, { useState } from "react";
import { toast } from "sonner";
import { AlertTriangle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import { deleteModuleApi } from "@/services/api/trainerCoursesApi";
import type { BackendModuleItem } from "@/services/types/trainerCourses.types";
import { cleanDisplayString } from "@/lib/utils";

interface DeleteModuleModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  module: BackendModuleItem | null;
  onSuccess?: () => void;
}

export default function DeleteModuleModal({
  open,
  onOpenChange,
  module,
  onSuccess,
}: DeleteModuleModalProps) {
  const [deleting, setDeleting] = useState(false);

  const handleDelete = async () => {
    if (!module) return;

    setDeleting(true);
    try {
      const response = await deleteModuleApi(module.id);
      if (response.success) {
        toast.success(response.message || "Module deleted successfully.");
        onSuccess?.();
        onOpenChange(false);
      } else {
        toast.error(response.message || "Failed to delete module.");
      }
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        "Failed to delete module. Please check your permissions.";
      toast.error(msg);
    } finally {
      setDeleting(false);
    }
  };

  const moduleTitle = module
    ? cleanDisplayString(module.moduleName || module.title || "this module")
    : "this module";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="text-base text-[#233047]">
                Delete Curriculum Module
              </DialogTitle>
              <DialogDescription className="text-xs text-[#8C7A70]">
                This action is permanent and cannot be undone.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="py-3">
          <p className="text-xs text-[#233047] leading-relaxed">
            Are you sure you want to delete{" "}
            <span className="font-semibold text-red-600">&ldquo;{moduleTitle}&rdquo;</span>?
            All lessons and materials attached to this module will be affected.
          </p>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="rounded-xl border-[#F0DED4] text-xs text-[#8C7A70] hover:bg-[#FAF7F5]"
            disabled={deleting}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            onClick={handleDelete}
            disabled={deleting}
            className="rounded-xl text-xs font-semibold"
          >
            {deleting ? "Deleting..." : "Delete Module"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
