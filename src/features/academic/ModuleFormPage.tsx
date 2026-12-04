"use client";

import { useState } from "react";
import { FormPageHeader } from "@/components/layouts/FormPageHeader";
import { Button } from "@/components/ui/Button";
import { useLeaveGuard } from "@/lib/confirmDiscard";
import { useAppSelector } from "@/store/hooks";
import ModuleForm from "./ModuleForm";

const LIST_PATH = "/trainer/content/modules";

function ModuleFormShell({
  subtitle,
  onBack,
  actionsRef,
  children,
}: {
  subtitle: string;
  onBack: () => void;
  actionsRef?: (node: HTMLDivElement | null) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      <FormPageHeader
        backHref={LIST_PATH}
        backLabel="Back to Modules"
        title="Create module"
        subtitle={subtitle}
        plain
        onBack={onBack}
        actionsRef={actionsRef}
      />
      {children}
    </div>
  );
}

/** Dedicated `/trainer/content/modules/create` page with SweetAlert2 discard confirmation. */
export function ModuleCreatePage({
  institutionId,
  courseId,
  batchId,
}: {
  institutionId?: string;
  courseId?: string;
  batchId?: string;
}) {
  const permissions = useAppSelector((state) => state.auth.user?.permissions ?? []);
  const canCreate = permissions.includes("module:create") && permissions.includes("batch:read");
  const [actions, setActions] = useState<HTMLElement | null>(null);
  const { setDirty, leave, leaveClean } = useLeaveGuard();

  if (!canCreate) {
    return (
      <ModuleFormShell subtitle="Create a course module and optionally attach a learning file." onBack={() => void leave(LIST_PATH)}>
        <div
          role="alert"
          className="flex flex-col items-center gap-3 rounded-[8px] border border-[#E5E7EB] bg-white px-6 py-12 text-center"
        >
          <p className="text-[15px] font-semibold text-[#142B49]">You do not have permission to add modules</p>
          <p className="max-w-md text-[13px] text-[#64748B]">
            Contact your administrator if you need access to create course modules.
          </p>
          <Button type="button" variant="outline" size="sm" onClick={() => void leave(LIST_PATH)}>
            Back to modules
          </Button>
        </div>
      </ModuleFormShell>
    );
  }

  return (
    <ModuleFormShell
      subtitle="Add a module to your course and assign it to the batches you teach."
      onBack={() => void leave(LIST_PATH)}
      actionsRef={setActions}
    >
      <ModuleForm
        defaultInstitutionId={institutionId}
        defaultCourseId={courseId}
        defaultBatchId={batchId}
        onCancel={() => void leave(LIST_PATH)}
        onSaved={() => leaveClean(LIST_PATH, true)}
        onDirtyChange={setDirty}
        actionsContainer={actions}
      />
    </ModuleFormShell>
  );
}
