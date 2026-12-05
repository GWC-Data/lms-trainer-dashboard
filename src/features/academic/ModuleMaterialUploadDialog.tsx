"use client";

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
}

/**
 * Module-scoped wrapper around the shared MaterialForm dialog.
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
}: ModuleMaterialUploadDialogProps) {
  return (
    <MaterialForm
      row={null}
      open={open}
      onClose={onClose}
      onCreated={onCreated}
      lockedContext={{
        courseId,
        courseName,
        courseModuleId: moduleId,
        moduleTitle,
        moduleSequence,
      }}
    />
  );
}
