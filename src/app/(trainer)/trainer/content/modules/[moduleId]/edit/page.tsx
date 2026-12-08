"use client";

import { useCallback } from "react";
import { useParams } from "next/navigation";
import { FormPageHeader } from "@/components/layouts/FormPageHeader";
import { Button } from "@/components/ui/Button";
import ModuleEditForm from "@/features/academic/ModuleEditForm";
import { useLeaveGuard } from "@/lib/confirmDiscard";

/** Dedicated `/trainer/content/modules/[moduleId]/edit` page with discard confirmation. */
export default function EditModulePage() {
  const moduleId = String(useParams<{ moduleId: string }>().moduleId);
  const detailPath = `/trainer/content/modules/${encodeURIComponent(moduleId)}`;
  const { setDirty, leave, leaveClean } = useLeaveGuard();

  const handleBack = useCallback(() => void leave(detailPath), [leave, detailPath]);
  const handleSaved = useCallback(() => leaveClean(detailPath, true), [leaveClean, detailPath]);

  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      <FormPageHeader
        sticky={false}
        backHref={detailPath}
        backLabel="Back to module"
        title="Edit module"
        subtitle="Update the title, sequence, or description for this batch module."
        onBack={handleBack}
        actions={
          <Button
            type="button"
            variant="outline"
            onClick={handleBack}
            className="min-w-[88px] px-4 text-[#475569] hover:text-[#142B49]"
          >
            Cancel
          </Button>
        }
      />
      <ModuleEditForm
        moduleId={moduleId}
        onCancel={handleBack}
        onSaved={handleSaved}
        onDirtyChange={setDirty}
      />
    </div>
  );
}
