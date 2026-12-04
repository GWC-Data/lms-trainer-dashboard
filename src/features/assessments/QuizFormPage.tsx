"use client";

import { useCallback, useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { StatusBadge } from "@/components/data/StatusBadge";
import { FormPageHeader } from "@/components/layouts/FormPageHeader";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Skeleton } from "@/components/ui/Skeleton";
import { apiErrorMessage } from "@/lib/apiErrors";
import { useLeaveGuard } from "@/lib/confirmDiscard";
import { usePublishCrumbTitle } from "@/lib/crumbTitles";
import { mutate, type Envelope } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { apiClient } from "@/services/api/apiClient";
import { useAppSelector } from "@/store/hooks";
import { CreateQuizWizard } from "./CreateQuizWizard";

const LIST_PATH = "/trainer/quizzes";

function Shell({
  title,
  subtitle,
  badge,
  onBack,
  cancelLabel = "Cancel",
  extraActions,
  children,
}: {
  title: string;
  subtitle: string;
  badge?: React.ReactNode;
  onBack: () => void;
  cancelLabel?: string;
  extraActions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex w-full min-w-0 flex-col gap-3">
      <FormPageHeader
        sticky={false}
        backHref={LIST_PATH}
        backLabel="Back to quizzes"
        title={title}
        subtitle={subtitle}
        badge={badge}
        onBack={onBack}
        actions={
          <>
            {extraActions}
            <Button
              type="button"
              variant="outline"
              onClick={onBack}
              className="min-w-[88px] max-sm:flex-1 px-4 text-[#475569] hover:text-[#142B49]"
            >
              {cancelLabel}
            </Button>
          </>
        }
      />
      {children}
    </div>
  );
}

/** Leave the page; asks via the shared SweetAlert2 guard (links, browser back, refresh) when the wizard has unsaved changes. */
function useGuardedLeave() {
  const { dirtyRef, setDirty, leave: guardedLeave, leaveClean } = useLeaveGuard();
  const leave = useCallback(() => guardedLeave(LIST_PATH), [guardedLeave]);
  const leaveSaved = useCallback(() => leaveClean(LIST_PATH), [leaveClean]);
  const leaveDeleted = useCallback(() => leaveClean(LIST_PATH, true), [leaveClean]);
  return { dirtyRef, setDirty, leave, leaveSaved, leaveDeleted };
}

/** Dedicated /trainer/quizzes/create page wrapping the multi-institution quiz wizard. */
export function QuizCreatePage() {
  const { dirtyRef, setDirty, leave, leaveSaved } = useGuardedLeave();
  const permissions = useAppSelector((state) => state.auth.user?.permissions ?? []);
  const canCreate = permissions.includes("assessment:create");

  if (!canCreate) {
    return (
      <Shell
        title="Create quiz"
        subtitle="Configure details, add or import questions, and distribute across batches."
        onBack={leave}
      >
        <div
          role="alert"
          className="flex flex-col items-center gap-3 rounded-[8px] border border-[#E5E7EB] bg-white px-6 py-12 text-center"
        >
          <p className="text-[15px] font-semibold text-[#142B49]">You do not have permission to create quizzes</p>
          <p className="max-w-md text-[13px] text-[#64748B]">
            Contact your administrator if you need access to create or distribute quizzes.
          </p>
          <Button type="button" variant="outline" size="sm" onClick={leave}>
            Back to quizzes
          </Button>
        </div>
      </Shell>
    );
  }

  return (
    <Shell
      title="Create quiz"
      subtitle="Configure quiz details, build the question paper, and distribute across authorized batches."
      onBack={leave}
    >
      <CreateQuizWizard dirtyRef={dirtyRef} onDirtyChange={setDirty} onCancel={leave} onSaved={leaveSaved} />
    </Shell>
  );
}

/** Dedicated /trainer/quizzes/[quizId]/edit page for editing drafts or inspecting published quizzes. */
export function QuizEditPage({ quizId }: { quizId: string }) {
  const { dirtyRef, setDirty, leave, leaveSaved, leaveDeleted } = useGuardedLeave();
  const authUser = useAppSelector((state) => state.auth.user);
  const currentUserId = String(authUser?.id ?? "");
  const permissions = authUser?.permissions ?? [];
  const canUpdate = permissions.includes("assessment:update");
  const canDelete = permissions.includes("assessment:delete");
  const [quiz, setQuiz] = useState<Row | null>(null);
  const [questions, setQuestions] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; notFound: boolean } | null>(null);
  const [tick, setTick] = useState(0);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  usePublishCrumbTitle(quizId, quiz?.title ? String(quiz.title) : undefined);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    const id = encodeURIComponent(quizId);

    Promise.all([
      apiClient.get<Envelope<Row>>(`/assessments/${id}`, { signal: controller.signal }),
      apiClient.get<Envelope<Row[]>>(`/assessments/${id}/questions`, { signal: controller.signal }),
    ])
      .then(([quizRes, questionsRes]) => {
        if (controller.signal.aborted) return;
        const record = quizRes.data?.data ?? null;
        if (!record || (record.kind && String(record.kind) !== "QUIZ")) {
          setQuiz(null);
          setQuestions([]);
          setError({ message: "This quiz does not exist.", notFound: true });
          return;
        }
        setQuiz(record);
        const list = questionsRes.data?.data;
        setQuestions(Array.isArray(list) ? list : []);
      })
      .catch((cause) => {
        if (controller.signal.aborted) return;
        const status = (cause as { response?: { status?: number } })?.response?.status;
        setQuiz(null);
        setQuestions([]);
        setError({
          message: apiErrorMessage(cause, "The quiz could not be loaded."),
          notFound: status === 404 || status === 400,
        });
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [quizId, tick]);

  const status = String(quiz?.status ?? "DRAFT");
  const isDraft = status === "DRAFT";
  const pageTitle = isDraft && canUpdate ? "Edit quiz" : "View quiz";
  const subtitle = isDraft && canUpdate
    ? "Update configuration, questions, schedule, and publish status for this draft quiz."
    : "Published and closed quizzes are read-only to protect trainee attempts and grading integrity.";

  if (loading) {
    return (
      <Shell title="Edit quiz" subtitle="Loading quiz configuration and question paper..." onBack={leave}>
        <div role="status" aria-label="Loading quiz" className="flex flex-col gap-4">
          <Skeleton className="h-[58px] w-full rounded-[10px]" />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Skeleton className="h-[360px] w-full rounded-[10px]" />
            <Skeleton className="h-[360px] w-full rounded-[10px]" />
          </div>
        </div>
      </Shell>
    );
  }

  if (error || !quiz) {
    return (
      <Shell title="Edit quiz" subtitle="Manage an existing quiz." onBack={leave}>
        <div
          role="alert"
          className="flex flex-col items-center gap-3 rounded-[8px] border border-[#E5E7EB] bg-white px-6 py-12 text-center"
        >
          <p className="text-[15px] font-semibold text-[#142B49]">
            {error?.notFound ? "Quiz not found" : "The quiz could not be loaded"}
          </p>
          <p className="max-w-md text-[13px] text-[#64748B]">
            {error?.notFound
              ? "This quiz does not exist, or it is not part of a batch you are assigned to."
              : error?.message}
          </p>
          <div className="flex items-center gap-2.5">
            {!error?.notFound && (
              <Button type="button" variant="outline" size="sm" onClick={() => setTick((n) => n + 1)}>
                Try again
              </Button>
            )}
            <Button type="button" variant="outline" size="sm" onClick={leave}>
              Back to quizzes
            </Button>
          </div>
        </div>
      </Shell>
    );
  }

  const canDeleteQuiz = Boolean(
    quiz &&
      canDelete &&
      quiz.batchId &&
      String(quiz.createdBy ?? "") === currentUserId &&
      Number(quiz.submissionCount ?? 0) === 0
  );

  const confirmDeleteQuiz = async () => {
    if (!quiz || deleting) return;
    setDeleting(true);
    try {
      await mutate("delete", `/assessments/${encodeURIComponent(quizId)}`);
      toast.success("Quiz deleted.");
      setDeleteOpen(false);
      leaveDeleted();
    } catch (cause) {
      toast.error(apiErrorMessage(cause, "Could not delete quiz."));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Shell
      title={pageTitle}
      subtitle={subtitle}
      badge={<StatusBadge status={status} showDot />}
      onBack={leave}
      cancelLabel={isDraft && canUpdate ? "Cancel" : "Close"}
      extraActions={
        canDeleteQuiz ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => setDeleteOpen(true)}
            className="gap-1.5 border-red-200 px-3.5 text-red-600 hover:border-red-300 hover:bg-red-50 hover:text-red-700"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Delete
          </Button>
        ) : undefined
      }
    >
      <CreateQuizWizard
        key={String(quiz.id ?? quizId)}
        quiz={quiz}
        initialQuestions={questions}
        dirtyRef={dirtyRef}
        onDirtyChange={setDirty}
        onCancel={leave}
        onSaved={leaveSaved}
      />
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={(next) => {
          if (!next) setDeleteOpen(false);
        }}
        title="Delete quiz"
        description={`Delete ${String(quiz.title ?? "quiz")}? This cannot be undone.`}
        confirmLabel="Delete"
        variant="destructive"
        busy={deleting}
        onConfirm={confirmDeleteQuiz}
      />
    </Shell>
  );
}
