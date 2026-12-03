"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { StatusBadge } from "@/components/data/StatusBadge";
import { PageHeader } from "@/components/layouts/PageHeader";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { apiErrorMessage } from "@/lib/apiErrors";
import { confirmDiscardChanges, useSweetLinkGuard } from "@/lib/confirmDiscard";
import { usePublishCrumbTitle } from "@/lib/crumbTitles";
import { getAssignment, type AssignmentRecord } from "@/services/api/assignmentsApi";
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
    <div className="flex w-full min-w-0 flex-col gap-3.5">
      <Link
        href={LIST_PATH}
        onClick={(event) => {
          event.preventDefault();
          onBack();
        }}
        className="group inline-flex w-fit items-center gap-1.5 rounded-[6px] text-[13px] font-medium text-[#8C4438] transition-colors duration-150 hover:text-[#3F1C16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
      >
        <ArrowLeft
          className="h-4 w-4 transition-transform duration-150 group-hover:-translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:transform-none"
          aria-hidden="true"
        />
        {backLabel}
      </Link>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-2.5">
            <span className="min-w-0 break-words">{title}</span>
            {badge}
          </span>
        }
        subtitle={subtitle}
        action={<div ref={actionsRef} className="flex w-full shrink-0 flex-wrap items-center gap-2.5 sm:w-auto sm:flex-nowrap" />}
      />
      {children}
    </div>
  );
}

function useFormNavigation() {
  const router = useRouter();
  const dirtyRef = useRef(false);
  const leavingRef = useRef(false);

  const onDirtyChange = useCallback((dirty: boolean) => {
    dirtyRef.current = dirty;
  }, []);

  useSweetLinkGuard(dirtyRef);

  const leave = useCallback(async () => {
    if (leavingRef.current) return;
    if (dirtyRef.current) {
      leavingRef.current = true;
      try {
        const confirmed = await confirmDiscardChanges();
        if (!confirmed) return;
      } finally {
        leavingRef.current = false;
      }
    }
    dirtyRef.current = false;
    router.push(LIST_PATH);
  }, [router]);

  const done = useCallback(
    (result: { single?: AssignmentRecord; distributed?: boolean }) => {
      dirtyRef.current = false;
      if (!result.distributed && result.single?.id) {
        router.push(detailPath(result.single.id));
      } else {
        router.push(LIST_PATH);
      }
    },
    [router]
  );

  return { onDirtyChange, leave, done };
}

/** /trainer/assignments/create */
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

/** /trainer/assignments/[assignmentId]/edit */
export function AssignmentEditPage({ assignmentId }: { assignmentId: string }) {
  const { onDirtyChange, leave, done } = useFormNavigation();
  const [assignment, setAssignment] = useState<AssignmentRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; notFound: boolean } | null>(null);
  const [tick, setTick] = useState(0);
  const [actions, setActions] = useState<HTMLElement | null>(null);

  usePublishCrumbTitle(assignmentId, assignment?.title);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    getAssignment(assignmentId, controller.signal)
      .then((record) => !controller.signal.aborted && setAssignment(record))
      .catch((cause) => {
        if (controller.signal.aborted) return;
        const status = (cause as { response?: { status?: number } })?.response?.status;
        setAssignment(null);
        setError({
          message: apiErrorMessage(cause, "The assignment could not be loaded."),
          notFound: status === 404 || status === 400,
        });
      })
      .finally(() => !controller.signal.aborted && setLoading(false));
    return () => controller.abort();
  }, [assignmentId, tick]);

  const subtitle = "Update details, maximum marks, schedule or attachment.";

  if (loading) {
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

  if (error || !assignment) {
    return (
      <Shell title="Edit assignment" subtitle={subtitle} backLabel="Back to assignments" onBack={() => void leave()}>
        <div
          role="alert"
          className="flex flex-col items-center gap-3 rounded-[8px] border border-[#E5E7EB] bg-white px-6 py-12 text-center"
        >
          <p className="text-[15px] font-semibold text-[#142B49]">
            {error?.notFound ? "Assignment not found" : "The assignment could not be loaded"}
          </p>
          <p className="max-w-md text-[13px] text-[#64748B]">
            {error?.notFound
              ? "This assignment does not exist, or it is not part of a batch you are assigned to."
              : error?.message}
          </p>
          {!error?.notFound && (
            <Button type="button" variant="outline" size="sm" onClick={() => setTick((n) => n + 1)}>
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
        onCancel={() => void leave()}
        onSaved={done}
        onDirtyChange={onDirtyChange}
        actionsContainer={actions}
      />
    </Shell>
  );
}
