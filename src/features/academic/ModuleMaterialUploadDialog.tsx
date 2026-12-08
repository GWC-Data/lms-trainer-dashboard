"use client";

import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/Dialog";
import MaterialForm from "@/features/materials/MaterialForm";
import type { Row } from "@/features/workspace/resources";

export interface ModuleMaterialUploadDialogProps {
  open: boolean;
  onClose: () => void;
  onCreated: (material: Row) => void;
  moduleId: string;
  moduleTitle: string;
  moduleSequence?: number;
  courseId: string;
  courseName: string;
  /** Pin the material to one batch (a customised copy belongs to a single batch). */
  batchId?: string;
}

/**
 * Module-scoped dialog around the shared page-level MaterialForm.
 * Locks Course and Module to the active module while keeping Institution -> Batch scope validation.
 */
export default function ModuleMaterialUploadDialog({
  open,
  onClose,
  onCreated,
  moduleId,
  moduleTitle,
  moduleSequence,
  courseId,
  courseName,
  batchId,
}: ModuleMaterialUploadDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="flex max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-[880px] flex-col overflow-hidden rounded-[8px] bg-white p-0 sm:w-[calc(100%-2rem)]">
        <DialogHeader className="shrink-0 space-y-0 border-b border-[#E5E7EB] px-5 py-4 pr-12">
          <DialogTitle className="text-[16px] font-semibold leading-6 text-[#142B49]">Add learning material</DialogTitle>
          <DialogDescription className="text-[12px] leading-4 text-[#64748B]">
            Share a resource with your trainees under this module.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="min-h-0 flex-1 overflow-y-auto bg-[#F8FAFC] px-5 py-4">
          {open && (
            <MaterialForm
              onCancel={onClose}
              onSaved={(material) => {
                if (material) onCreated(material);
                onClose();
              }}
              lockedContext={{
                courseId,
                courseName,
                courseModuleId: moduleId,
                moduleTitle,
                moduleSequence,
                batchId,
              }}
            />
          )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
