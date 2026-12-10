"use client";

import { useCallback, useState } from "react";
import { StatusBadge } from "@/components/data/StatusBadge";
import { FormPageHeader } from "@/components/layouts/FormPageHeader";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { usePageView } from "@/hooks/usePageQuery";
import { useLeaveGuard } from "@/lib/confirmDiscard";
import { usePublishCrumbTitle } from "@/lib/crumbTitles";
import { ASSIGNMENTS_PAGE, type AssignmentFormData } from "@/services/pages/assignments";
import { AssignmentForm } from "./AssignmentForm";

const LIST_PATH = "/trainer/assignments";
const detailPath = (id: string) => `${LIST_PATH}/${encodeURIComponent(id)}`;

function Shell({
  title,
  subtitle,
  badge,
  backLabel,
  onBack,
  children,
  actionsRef,
}: {
  title: string;
  subtitle: string;
  badge?: React.ReactNode;
  backLabel: string;
  onBack: () => void;
  children: React.ReactNode;
  actionsRef?: (node: HTMLDivElement | null) => void;
}) {
  return (
    <div className="flex w-full min-w-0 flex-col gap-3">
      <FormPageHeader
        sticky={false}
        backHref={LIST_PATH}
        backLabel={backLabel}
        title={title}
        subtitle={subtitle}
        badge={badge}
        onBack={onBack}
        actionsRef={actionsRef}
      />
      {children}
    </div>
  );
}

function useFormNavigation() {
  const { setDirty, leave: guardedLeave, leaveClean } = useLeaveGuard();

  const leave = useCallback(() => guardedLeave(LIST_PATH), [guardedLeave]);

  const done = useCallback(
    (result: { single?: { id: string }; distributed?: boolean }) => {
      if (!result.distributed && result.single?.id) leaveClean(detailPath(result.single.id));
      else leaveClean(LIST_PATH);
    },
    [leaveClean]
  );

  return { onDirtyChange: setDirty, leave, done };
}

export function AssignmentCreatePage({ defaultBatchId }: { defaultBatchId?: string }) {
  const { onDirtyChange, leave, done } = useFormNavigation();
  const [actions, setActions] = useState<HTMLElement | null>(null);
  return (
    <Shell
      title="Create assignment"
      subtitle="Create a classroom assignment and distribute it across your authorized batches."
      backLabel="Back to assignments"
      onBack={() => void leave()}
      actionsRef={setActions}
    >
      <AssignmentForm
        defaultBatchId={defaultBatchId}
        onCancel={() => void leave()}
        onSaved={done}
        onDirtyChange={onDirtyChange}
        actionsContainer={actions}
      />
    </Shell>
  );
}

export function AssignmentEditPage({ assignmentId }: { assignmentId: string }) {
  const { onDirtyChange, leave, done } = useFormNavigation();
  const view = usePageView<AssignmentFormData>(ASSIGNMENTS_PAGE, { view: "form", id: assignmentId });
  const assignment = view.data?.assignment;
  const notFound = view.errorStatus === 404 || view.errorStatus === 400;
  const [actions, setActions] = useState<HTMLElement | null>(null);

  usePublishCrumbTitle(assignmentId, assignment?.title);

  const subtitle = "Update details, maximum marks, batches, schedule or attachment.";

  if (!assignment && view.loading) {
    return (
      <Shell title="Edit assignment" subtitle={subtitle} backLabel="Back to assignments" onBack={() => void leave()}>
        <div
          role="status"
          aria-label="Loading assignment"
          className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,11fr)_minmax(0,9fr)] lg:items-start"
        >
          <Skeleton className="h-[380px] w-full rounded-[8px]" />
          <Skeleton className="h-[320px] w-full rounded-[8px]" />
        </div>
      </Shell>
    );
  }

  if (!assignment) {
    return (
      <Shell title="Edit assignment" subtitle={subtitle} backLabel="Back to assignments" onBack={() => void leave()}>
        <div
          role="alert"
          className="flex flex-col items-center gap-3 rounded-[8px] border border-[#E5E7EB] bg-white px-6 py-12 text-center"
        >
          <p className="text-[15px] font-semibold text-[#142B49]">
            {notFound ? "Assignment not found" : "The assignment could not be loaded"}
          </p>
          <p className="max-w-md text-[13px] text-[#64748B]">
            {notFound
              ? "This assignment does not exist, or it is not part of a batch you are assigned to."
              : view.error}
          </p>
          {!notFound && (
            <Button type="button" variant="outline" size="sm" onClick={() => view.reload()}>
              Try again
            </Button>
          )}
        </div>
      </Shell>
    );
  }

  return (
    <Shell
      title="Edit assignment"
      subtitle={subtitle}
      badge={<StatusBadge status={assignment.status} showDot />}
      backLabel="Back to assignments"
      onBack={() => void leave()}
      actionsRef={setActions}
    >
      <AssignmentForm
        key={assignment.id}
        assignment={assignment}
        editBatches={view.data?.batches}
        onCancel={() => void leave()}
        onSaved={done}
        onDirtyChange={onDirtyChange}
        actionsContainer={actions}
      />
    </Shell>
  );
}
