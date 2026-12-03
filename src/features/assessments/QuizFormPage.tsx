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
import type { Envelope } from "@/features/workspace/api";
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
  children,
}: {
  title: string;
  subtitle: string;
  badge?: React.ReactNode;
  onBack: () => void;
  cancelLabel?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-2.5">
            <Link
              href={LIST_PATH}
              aria-label="Back to quizzes"
              title="Back to quizzes"
              onClick={(event) => {
                event.preventDefault();
                onBack();
              }}
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] text-[#64748B] transition-colors duration-150 hover:bg-white hover:text-[#142B49] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </Link>
            <span className="min-w-0 break-words">{title}</span>
            {badge}
          </span>
        }
        subtitle={subtitle}
        action={
          <Button
            type="button"
            variant="outline"
            onClick={onBack}
            className="h-9 shrink-0 self-start rounded-[6px] px-3.5 text-[13px] font-medium text-[#64748B] hover:text-[#142B49] sm:self-center"
          >
            {cancelLabel}
          </Button>
        }
      />
      {children}
    </div>
  );
}

/** Leave the page; asks via SweetAlert2 when the wizard reports unsaved changes. */
function useGuardedLeave() {
  const router = useRouter();
  const dirtyRef = useRef(false);
  useSweetLinkGuard(dirtyRef);
  const leave = useCallback(async () => {
    if (dirtyRef.current && !(await confirmDiscardChanges())) return;
    dirtyRef.current = false;
    router.push(LIST_PATH);
  }, [router]);
  const leaveSaved = useCallback(() => {
    dirtyRef.current = false;
    router.push(LIST_PATH);
  }, [router]);
  return { dirtyRef, leave, leaveSaved };
}

/** Dedicated /trainer/quizzes/create page wrapping the multi-institution quiz wizard. */
export function QuizCreatePage() {
  const { dirtyRef, leave, leaveSaved } = useGuardedLeave();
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
      <CreateQuizWizard dirtyRef={dirtyRef} onCancel={leave} onSaved={leaveSaved} />
    </Shell>
  );
}

/** Dedicated /trainer/quizzes/[quizId]/edit page for editing drafts or inspecting published quizzes. */
export function QuizEditPage({ quizId }: { quizId: string }) {
  const { dirtyRef, leave, leaveSaved } = useGuardedLeave();
  const permissions = useAppSelector((state) => state.auth.user?.permissions ?? []);
  const canUpdate = permissions.includes("assessment:update");
  const [quiz, setQuiz] = useState<Row | null>(null);
  const [questions, setQuestions] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; notFound: boolean } | null>(null);
  const [tick, setTick] = useState(0);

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

  return (
    <Shell
      title={pageTitle}
      subtitle={subtitle}
      badge={<StatusBadge status={status} showDot />}
      onBack={leave}
      cancelLabel={isDraft && canUpdate ? "Cancel" : "Close"}
    >
      <CreateQuizWizard
        key={String(quiz.id ?? quizId)}
        quiz={quiz}
        initialQuestions={questions}
        dirtyRef={dirtyRef}
        onCancel={leave}
        onSaved={leaveSaved}
      />
    </Shell>
  );
}
