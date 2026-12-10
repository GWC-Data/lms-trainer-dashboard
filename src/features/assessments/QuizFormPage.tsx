"use client";

import { useCallback, useState } from "react";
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
import { mutate } from "@/features/workspace/api";
import { usePageView } from "@/hooks/usePageQuery";
import { QUIZZES_PAGE, type QuizPaper } from "@/services/pages/quizzes";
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

function useGuardedLeave() {
  const { dirtyRef, setDirty, leave: guardedLeave, leaveClean } = useLeaveGuard();
  const leave = useCallback(() => guardedLeave(LIST_PATH), [guardedLeave]);
  const leaveSaved = useCallback(() => leaveClean(LIST_PATH), [leaveClean]);
  const leaveDeleted = useCallback(() => leaveClean(LIST_PATH, true), [leaveClean]);
  return { dirtyRef, setDirty, leave, leaveSaved, leaveDeleted };
}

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

export function QuizEditPage({ quizId }: { quizId: string }) {
  const { dirtyRef, setDirty, leave, leaveSaved, leaveDeleted } = useGuardedLeave();
  const permissions = useAppSelector((state) => state.auth.user?.permissions ?? []);
  const canUpdate = permissions.includes("assessment:update");
  const canDelete = permissions.includes("assessment:delete");
  const view = usePageView<QuizPaper>(QUIZZES_PAGE, { view: "paper", id: quizId });
  const quiz = view.data?.quiz ?? null;
  const questions = view.data?.questions ?? [];
  const notFound = view.errorStatus === 404 || view.errorStatus === 400;
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  usePublishCrumbTitle(quizId, quiz?.title);

  const status = String(quiz?.status ?? "DRAFT");
  const isDraft = status === "DRAFT";
  const pageTitle = isDraft && canUpdate ? "Edit quiz" : "View quiz";
  const subtitle = isDraft && canUpdate
    ? "Update configuration, questions, schedule, and publish status for this draft quiz."
    : "Published and closed quizzes are read-only to protect trainee attempts and grading integrity.";

  if (!quiz && !view.error) {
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

  if (!quiz) {
    return (
      <Shell title="Edit quiz" subtitle="Manage an existing quiz." onBack={leave}>
        <div
          role="alert"
          className="flex flex-col items-center gap-3 rounded-[8px] border border-[#E5E7EB] bg-white px-6 py-12 text-center"
        >
          <p className="text-[15px] font-semibold text-[#142B49]">
            {notFound ? "Quiz not found" : "The quiz could not be loaded"}
          </p>
          <p className="max-w-md text-[13px] text-[#64748B]">
            {notFound ? "This quiz does not exist, or it is not part of a batch you are assigned to." : view.error}
          </p>
          <div className="flex items-center gap-2.5">
            {!notFound && (
              <Button type="button" variant="outline" size="sm" onClick={() => view.reload()}>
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

  const canDeleteQuiz = canDelete && quiz.deletable;

  const confirmDeleteQuiz = async () => {
    if (deleting) return;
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
        key={quiz.id}
        quiz={quiz}
        initialQuestions={questions}
        batchOptions={view.data?.batches}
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
        description={`Delete ${quiz.title || "quiz"}? This cannot be undone.`}
        confirmLabel="Delete"
        variant="destructive"
        busy={deleting}
        onConfirm={confirmDeleteQuiz}
      />
    </Shell>
  );
}
