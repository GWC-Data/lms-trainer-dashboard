"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Info,
  Lightbulb,
  MinusCircle,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { deduplicatedGet } from "@/services/api/apiClient";
import { getApiErrorMessage } from "./errors";
import { mutate, type Envelope } from "./api";
import type { Row } from "./resources";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Skeleton } from "@/components/ui/Skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { humanize } from "@/components/data/StatusBadge";
import { usePublishCrumbTitle, usePublishCrumbTrail } from "@/lib/crumbTitles";
import { cn } from "@/lib/utils";
import QuizPageReview, {
  TYPE_LABELS,
  type QuestionOption,
  type ResolvedItem,
} from "./QuizPageReview";
import styles from "./SubmissionReview.module.css";

const AUTO_GRADED_TYPES = new Set(["MCQ", "MULTI_SELECT", "TRUE_FALSE"]);

interface QuestionItem {
  id: string;
  questionText: string;
  type: string;
  marks: number | string;
  sequence: number;
  explanation?: string | null;
  expectedAnswer?: string | null;
  options?: QuestionOption[] | null;
}

const numOrNull = (val: unknown): number | null => {
  if (val == null || val === "") return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
};

export default function SubmissionReview({
  id,
  canEvaluate,
  onSaved,
  onClose,
  embedded = false,
  layout = "modal",
  onLoaded,
}: {
  /** Called once the attempt is loaded, with the quiz it belongs to. */
  onLoaded?: (info: { assessmentId: string; title: string }) => void;
  id: string;
  canEvaluate: boolean;
  onSaved: () => void;
  onClose?: () => void;
  embedded?: boolean;
  /** "page" renders the dedicated full-page review (same data and save logic as the modal). */
  layout?: "modal" | "page";
}) {
  const [detail, setDetail] = useState<Row | null>(null);
  const [questions, setQuestions] = useState<QuestionItem[] | null>(null);
  const [questionsFailed, setQuestionsFailed] = useState(false);

  const [marks, setMarks] = useState<Record<string, string>>({});
  const [remarks, setRemarks] = useState<Record<string, string>>({});
  const [reevaluating, setReevaluating] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  const scrollBodyRef = useRef<HTMLDivElement>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const errorBannerRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    let cancelled = false;
    setError("");
    setSaved(false);
    setReevaluating(false);
    setActiveIndex(0);

    deduplicatedGet<Envelope<Row>>(`/assessment-submissions/${encodeURIComponent(id)}`)
      .then(async (envelope) => {
        if (cancelled) return;
        const data = envelope.data;
        setDetail(data);

        const rawAnswers = Array.isArray(data.answers) ? (data.answers as Row[]) : [];
        setMarks(
          Object.fromEntries(
            rawAnswers.map((a) => [
              String(a.questionId),
              a.awardedMarks == null ? "" : String(Number(a.awardedMarks)),
            ])
          )
        );
        setRemarks(
          Object.fromEntries(
            rawAnswers.map((a) => [
              String(a.questionId),
              a.evaluatorRemarks == null ? "" : String(a.evaluatorRemarks),
            ])
          )
        );

        const assessmentId = data.assessmentId ? String(data.assessmentId) : "";
        if (!assessmentId) {
          setQuestions([]);
          return;
        }

        try {
          const qRes = await deduplicatedGet<Envelope<QuestionItem[]>>(
            `/assessments/${encodeURIComponent(assessmentId)}/questions`
          );
          if (!cancelled) {
            setQuestions(Array.isArray(qRes.data) ? qRes.data : []);
            setQuestionsFailed(false);
          }
        } catch {
          if (!cancelled) {
            setQuestions([]);
            setQuestionsFailed(true);
          }
        }
      })
      .catch((cause) => {
        if (!cancelled) setError(getApiErrorMessage(cause));
      });

    return () => {
      cancelled = true;
    };
  }, [id, reloadNonce]);

  // Breadcrumb title for the dedicated page (the last crumb would otherwise read "Details").
  usePublishCrumbTitle(
    layout === "page" ? id : undefined,
    detail?.assessmentTitle ? String(detail.assessmentTitle) : undefined
  );
  // Quizzes > <quiz> > <trainee> for the dedicated page (the quiz crumb links to its detail page).
  const quizIdForTrail = detail?.assessmentId ? String(detail.assessmentId) : "";
  const traineeLabel = [detail?.firstName, detail?.lastName].filter(Boolean).join(" ") || "Attempt";
  usePublishCrumbTrail(
    layout === "page" && typeof window !== "undefined" ? window.location.pathname : undefined,
    quizIdForTrail && detail?.assessmentTitle
      ? [
          { label: "Quizzes", href: "/trainer/quizzes" },
          { label: String(detail.assessmentTitle), href: `/trainer/quizzes/${encodeURIComponent(quizIdForTrail)}` },
          { label: traineeLabel },
        ]
      : undefined
  );
  useEffect(() => {
    if (quizIdForTrail) onLoaded?.({ assessmentId: quizIdForTrail, title: String(detail?.assessmentTitle ?? "") });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quizIdForTrail]);

  const items = useMemo<ResolvedItem[]>(() => {
    if (!detail) return [];
    const answers = Array.isArray(detail.answers) ? (detail.answers as Row[]) : [];
    const answerByQ = new Map(answers.map((a) => [String(a.questionId), a]));

    const buildItem = (
      q: QuestionItem | undefined,
      ans: Row | undefined,
      fallbackIdx: number
    ): ResolvedItem => {
      const questionId = String(q?.id ?? ans?.questionId ?? fallbackIdx);
      const type = String(q?.type ?? ans?.type ?? "MCQ").toUpperCase();
      const isAutoGraded = AUTO_GRADED_TYPES.has(type);
      const rawOptions = Array.isArray(q?.options) ? [...q.options] : [];
      const allOptions = rawOptions.sort((a, b) => Number(a.sequence ?? 0) - Number(b.sequence ?? 0));

      const selectedOptionIds = Array.isArray(ans?.selectedOptionIds)
        ? (ans.selectedOptionIds as unknown[]).map(String)
        : [];
      const selectedSet = new Set(selectedOptionIds);
      let resolvedSelected = allOptions.filter((opt) => selectedSet.has(String(opt.id)));

      if (resolvedSelected.length === 0 && Array.isArray(ans?.selectedOptions)) {
        resolvedSelected = (ans.selectedOptions as QuestionOption[]).filter(
          (opt) => opt && opt.optionText != null
        );
      }

      const optionIdSet = new Set(allOptions.map((opt) => String(opt.id)));
      const unresolvedSelectedCount =
        resolvedSelected.length > 0
          ? 0
          : selectedOptionIds.filter((oid) => !optionIdSet.has(oid)).length;
      const correctOptions = allOptions.filter((opt) => opt.isCorrect === true);

      const answerText = ans?.answerText == null ? "" : String(ans.answerText).trim();
      const answered = isAutoGraded ? selectedOptionIds.length > 0 : answerText.length > 0;

      return {
        questionId,
        sequence: Number(q?.sequence ?? ans?.sequence ?? fallbackIdx + 1),
        questionText: String(q?.questionText ?? ans?.questionText ?? ""),
        type,
        maxMarks: Number(q?.marks ?? ans?.marks ?? 0),
        isAutoGraded,
        hasAnswerRow: Boolean(ans),
        selectedOptionIds,
        resolvedSelected,
        unresolvedSelectedCount,
        correctOptions,
        allOptions,
        answerText,
        expectedAnswer: q?.expectedAnswer ? String(q.expectedAnswer) : "",
        explanation: q?.explanation ? String(q.explanation) : "",
        evaluatorRemarks: ans?.evaluatorRemarks ? String(ans.evaluatorRemarks) : "",
        awardedMarks: numOrNull(ans?.awardedMarks),
        isCorrect: typeof ans?.isCorrect === "boolean" ? ans.isCorrect : null,
        answered,
      };
    };

    if (questions && questions.length > 0) {
      const sorted = [...questions].sort((a, b) => Number(a.sequence) - Number(b.sequence));
      return sorted.map((q, idx) => buildItem(q, answerByQ.get(String(q.id)), idx));
    }

    return answers.map((ans, idx) => buildItem(undefined, ans, idx));
  }, [detail, questions]);

  // One question at a time in the modal; embedded mode keeps the full list.
  const singleMode = !embedded && items.length > 1;

  useEffect(() => {
    if (!singleMode) return;
    scrollBodyRef.current?.scrollTo({ top: 0 });
  }, [activeIndex, singleMode]);

  // Page layout: when the question changes, bring the workspace heading back into view if scrolled past the topbar.
  useEffect(() => {
    if (layout !== "page") return;
    const el = workspaceRef.current;
    if (el && el.getBoundingClientRect().top < 64) {
      const reduced =
        typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
    }
  }, [activeIndex, layout]);

  const goToQuestion = useCallback(
    (index: number) => {
      const clamped = Math.max(0, Math.min(items.length - 1, index));
      const target = items[clamped];
      if (!target) return;
      setActiveIndex(clamped);
      if (!singleMode) {
        document
          .getElementById(`review-q-${target.questionId}`)
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    },
    [items, singleMode]
  );

  const submissionStatus = String(detail?.status ?? "").toUpperCase();
  const hasManualAnswerRows = items.some((item) => !item.isAutoGraded && item.hasAnswerRow);
  const canEditMarks =
    canEvaluate &&
    hasManualAnswerRows &&
    (submissionStatus === "SUBMITTED" || (submissionStatus === "EVALUATED" && reevaluating));

  const revealError = (message: string) => {
    setError(message);
    window.requestAnimationFrame(() => {
      errorBannerRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!canEditMarks || saving) return;

    const payloadMarks: Array<{ questionId: string; awardedMarks: number; remarks?: string }> = [];
    for (const item of items) {
      if (item.isAutoGraded || !item.hasAnswerRow) continue;
      const raw = (marks[item.questionId] ?? "").trim();
      if (raw === "") continue;
      const parsed = Number(raw);
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > item.maxMarks) {
        revealError(
          `Marks for question ${item.sequence} must be between 0 and ${item.maxMarks}.`
        );
        return;
      }
      const remarkText = (remarks[item.questionId] ?? "").trim();
      payloadMarks.push({
        questionId: item.questionId,
        awardedMarks: parsed,
        ...(remarkText ? { remarks: remarkText } : {}),
      });
    }

    if (payloadMarks.length === 0) {
      revealError("Enter awarded marks for at least one answered manual question.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      await mutate("post", `/assessment-submissions/${encodeURIComponent(id)}/evaluate`, {
        marks: payloadMarks,
        publish: true,
      });
      setSaved(true);
      setReevaluating(false);
      setReloadNonce((n) => n + 1);
      onSaved();
    } catch (cause) {
      revealError(getApiErrorMessage(cause));
    } finally {
      setSaving(false);
    }
  };

  if ((!detail || (layout === "page" && questions === null)) && !error) {
    if (layout === "page") {
      return (
        <div className="flex flex-col gap-3" role="status" aria-label="Loading submission">
          <div className="flex flex-col gap-4 rounded-[8px] border border-[#E5E7EB] bg-white px-5 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-2">
              <Skeleton className="h-7 w-56 rounded-[6px]" />
              <Skeleton className="h-4 w-72 rounded-[6px]" />
            </div>
            <div className="flex items-center gap-5">
              <Skeleton className="h-20 w-20 rounded-full" />
              <Skeleton className="h-11 w-24 rounded-[6px]" />
              <Skeleton className="h-11 w-24 rounded-[6px]" />
            </div>
          </div>
          <div className="flex items-center justify-between gap-4 py-1">
            <div className="flex gap-2">
              {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-10 rounded-[7px]" />
              ))}
            </div>
            <Skeleton className="hidden h-4 w-48 rounded-[6px] sm:block" />
          </div>
          <div className="overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white">
            <div className="border-b border-[#E5E7EB] px-5 py-5 sm:px-6">
              <Skeleton className="h-4 w-40 rounded-[6px]" />
              <Skeleton className="mt-3 h-6 w-3/4 rounded-[6px]" />
            </div>
            <div className="grid grid-cols-1 divide-y divide-[#E5E7EB] lg:grid-cols-[minmax(0,3fr)_minmax(280px,2fr)] lg:divide-x lg:divide-y-0">
              <div className="space-y-3 p-5 sm:p-6">
                <Skeleton className="h-12 w-full rounded-[6px]" />
                <Skeleton className="h-12 w-full rounded-[6px]" />
                <Skeleton className="h-12 w-full rounded-[6px]" />
                <Skeleton className="h-12 w-full rounded-[6px]" />
              </div>
              <div className="space-y-3 bg-white p-5 sm:p-6">
                <Skeleton className="h-6 w-36 rounded-[6px]" />
                <Skeleton className="h-20 w-full rounded-[6px]" />
                <Skeleton className="h-28 w-full rounded-[6px]" />
              </div>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div
        className={cn(
          "flex flex-col",
          !embedded && "min-h-0 flex-1 overflow-hidden"
        )}
        role="status"
        aria-label="Loading submission"
      >
        <div className="shrink-0 border-b border-[#E5E7EB] bg-[#FDF3F0] px-4 py-3 sm:px-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Skeleton className="h-11 w-full rounded-[6px]" />
            <Skeleton className="h-11 w-full rounded-[6px]" />
            <Skeleton className="h-11 w-full rounded-[6px]" />
            <Skeleton className="h-11 w-full rounded-[6px]" />
          </div>
        </div>
        <div className={cn("space-y-3 p-4 sm:p-5", !embedded && "min-h-0 flex-1 overflow-y-auto")}>
          <Skeleton className="h-32 w-full rounded-[8px]" />
          <Skeleton className="h-32 w-full rounded-[8px]" />
        </div>
      </div>
    );
  }

  if (!detail && error) {
    return (
      <div className={cn("flex flex-col", !(embedded || layout === "page") && "min-h-0 flex-1 overflow-hidden")}>
        <div className={cn("p-4 sm:p-5", !(embedded || layout === "page") && "min-h-0 flex-1 overflow-y-auto")}>
          <p
            role="alert"
            className="rounded-[8px] border border-destructive/30 bg-destructive/5 px-3.5 py-2.5 text-[13px] text-destructive"
          >
            {error}
          </p>
        </div>
        {onClose && (
          <div className="flex shrink-0 items-center justify-end border-t border-[#E5E7EB] bg-white px-4 py-3 sm:px-5">
            <Button type="button" variant="outline" size="sm" onClick={onClose} className="h-9">
              {layout === "page" ? "Back to reports" : "Close review"}
            </Button>
          </div>
        )}
      </div>
    );
  }

  const obtainedMarks = numOrNull(detail?.obtainedMarks);
  const totalMarks = numOrNull(detail?.totalMarks) ?? items.reduce((s, q) => s + q.maxMarks, 0);
  const percentage = numOrNull(detail?.percentage);
  const passingMarks = numOrNull(detail?.passingMarks);
  const resultStatus = String(detail?.resultStatus ?? "").toUpperCase();

  const hasReliableCorrectCount =
    items.length > 0 &&
    !questionsFailed &&
    items.every((item) => item.isAutoGraded) &&
    items.some((item) => item.hasAnswerRow && typeof item.isCorrect === "boolean");
  const correctCount = hasReliableCorrectCount
    ? items.filter((item) => item.isCorrect === true).length
    : null;

  const outcomeInconsistent =
    (resultStatus === "PASS" &&
      ((passingMarks !== null && obtainedMarks !== null && obtainedMarks < passingMarks) ||
        (percentage === 0 && totalMarks > 0))) ||
    (resultStatus === "FAIL" &&
      ((passingMarks !== null && obtainedMarks !== null && obtainedMarks >= passingMarks) ||
        (percentage === 100 && totalMarks > 0)));

  const summaryCells: Array<{
    key: string;
    label: string;
    value: React.ReactNode;
  }> = [
    {
      key: "marks",
      label: "Obtained marks",
      value: (
        <span className="text-[18px] font-semibold leading-[24px] text-[#142B49] tabular-nums">
          {obtainedMarks == null ? "Pending" : `${obtainedMarks} / ${totalMarks}`}
        </span>
      ),
    },
    {
      key: "score",
      label: "Score",
      value: (
        <span className="text-[18px] font-semibold leading-[24px] text-[#142B49] tabular-nums">
          {percentage == null ? "—" : `${percentage}%`}
        </span>
      ),
    },
    ...(correctCount !== null
      ? [
          {
            key: "correct",
            label: "Correct answers",
            value: (
              <span className="text-[18px] font-semibold leading-[24px] text-[#142B49] tabular-nums">
                {correctCount} / {items.length}
              </span>
            ),
          },
        ]
      : []),
    {
      key: "outcome",
      label: "Outcome",
      value:
        resultStatus === "PASS" || resultStatus === "FAIL" ? (
          <Badge
            tone={resultStatus === "PASS" ? "green" : "red"}
            className="inline-flex h-[26px] w-fit items-center gap-1.5 rounded-[6px] px-2.5 text-[13px] font-medium leading-4"
          >
            {resultStatus === "PASS" ? (
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {resultStatus === "PASS" ? "Passed" : "Not passed"}
          </Badge>
        ) : (
          <span className="text-[18px] font-semibold leading-[24px] text-[#64748B]">
            Pending
          </span>
        ),
    },
  ];

  // ---------------------------------------------------------------------------
  // Dedicated page layout (Reports -> Quiz -> Review). Same data, items and save logic as the modal.
  // ---------------------------------------------------------------------------
  if (layout === "page" && detail) {
    return (
      <QuizPageReview
        detail={detail}
        items={items}
        questionsFailed={questionsFailed}
        activeIndex={activeIndex}
        onSelectQuestion={goToQuestion}
        obtainedMarks={obtainedMarks}
        totalMarks={totalMarks}
        percentage={percentage}
        correctCount={correctCount}
        resultStatus={resultStatus}
        outcomeInconsistent={outcomeInconsistent}
        submissionStatus={submissionStatus}
        canEvaluate={canEvaluate}
        canEditMarks={canEditMarks}
        hasManualAnswerRows={hasManualAnswerRows}
        reevaluating={reevaluating}
        setReevaluating={setReevaluating}
        marks={marks}
        setMarks={setMarks}
        remarks={remarks}
        setRemarks={setRemarks}
        saving={saving}
        saved={saved}
        error={error}
        onSubmit={save}
        workspaceRef={workspaceRef}
        errorBannerRef={errorBannerRef}
      />
    );
  }

  const showQuestionNav = items.length > 1;
  const currentPosition = Math.min(activeIndex + 1, Math.max(1, items.length));

  return (
    <form
      onSubmit={save}
      className={cn(
        "flex flex-col",
        embedded ? "space-y-4" : "min-h-0 flex-1 overflow-hidden"
      )}
    >
      {/* Fixed review context: compact result summary */}
      <div className={cn("shrink-0", embedded && "space-y-3")}>
        <div className={cn("border-b border-[#E5E7EB] bg-white", embedded && "rounded-[8px] border")}>
          <div
            className={cn(
              "grid grid-cols-2",
              summaryCells.length === 4 ? "sm:grid-cols-4" : "sm:grid-cols-3"
            )}
          >
            {summaryCells.map((cell, idx) => (
              <div
                key={cell.key}
                className={cn(
                  "min-w-0 px-4 py-2.5 sm:px-6",
                  idx >= 2 && "border-t border-[#E5E7EB]/80 sm:border-t-0",
                  idx % 2 === 1 && "border-l border-[#E5E7EB]/80 sm:border-l-0",
                  idx > 0 && "sm:border-l sm:border-[#E5E7EB]/80",
                  summaryCells.length === 3 && idx === 2 && "col-span-2 sm:col-span-1"
                )}
              >
                <p className="text-[12px] font-medium uppercase leading-4 tracking-wide text-[#64748B]">{cell.label}</p>
                <div className="mt-0.5 flex min-h-[26px] items-center">{cell.value}</div>
              </div>
            ))}
          </div>

          {outcomeInconsistent && (
            <div
              role="note"
              className="flex items-center gap-2 border-t border-amber-200 bg-amber-50/90 px-4 py-1.5 text-[12px] text-amber-900 sm:px-5"
            >
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
              <span>
                Reported outcome ({resultStatus === "PASS" ? "Passed" : "Not passed"}) appears
                inconsistent with the recorded score ({percentage ?? "—"}%).
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Workspace: navigator (left on desktop, compact strip on small screens) + one scrolling review area */}
      <div className={cn(embedded ? "space-y-4" : "flex min-h-0 flex-1 flex-col lg:flex-row")}>
        {showQuestionNav && (
          <nav
            aria-label="Question navigation"
            className={cn(
              "shrink-0 border-b border-[#E5E7EB] bg-[#FBFBFC] px-4 py-2.5 lg:w-[212px] lg:overflow-y-auto lg:border-b-0 lg:border-r lg:px-4 lg:py-4 [scrollbar-width:thin] [scrollbar-color:#CBD5E1_transparent]",
              embedded && "rounded-[8px] border lg:w-full lg:border-r"
            )}
          >
            <p className="mb-2 hidden text-[13px] font-semibold text-[#142B49] lg:block">Questions</p>
            <div className="flex gap-1.5 overflow-x-auto pb-1 lg:grid lg:grid-cols-4 lg:gap-2 lg:overflow-visible lg:pb-0">
              {items.map((item, idx) => {
                const isActive = activeIndex === idx;
                const pendingNav = !item.isAutoGraded && item.answered && item.awardedMarks == null;
                const state = !item.answered
                  ? "unanswered"
                  : pendingNav
                  ? "pending"
                  : item.isCorrect === true
                  ? "correct"
                  : item.isCorrect === false
                  ? "incorrect"
                  : "neutral";
                const navTone =
                  state === "correct"
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                    : state === "incorrect"
                    ? "border-red-300 bg-red-50 text-red-800 hover:bg-red-100"
                    : state === "pending"
                    ? "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
                    : "border-[#E5E7EB] bg-white text-[#64748B] hover:bg-[#F1F5F9]";
                const stateLabel =
                  state === "correct"
                    ? "correct"
                    : state === "incorrect"
                    ? "incorrect"
                    : state === "pending"
                    ? "pending evaluation"
                    : state === "unanswered"
                    ? "unanswered"
                    : "answered";

                return (
                  <button
                    key={item.questionId}
                    type="button"
                    onClick={() => goToQuestion(idx)}
                    aria-label={`Question ${item.sequence}, ${stateLabel}`}
                    aria-current={isActive ? "step" : undefined}
                    className={cn(
                      "flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[8px] border text-[13px] font-medium tabular-nums transition-[background-color,box-shadow,color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] motion-reduce:transition-none",
                      navTone,
                      isActive && "border-[#DE896A] font-semibold ring-2 ring-[#DE896A] ring-offset-1 ring-offset-white"
                    )}
                  >
                    {item.sequence}
                  </button>
                );
              })}
            </div>

            <ul
              aria-label="Status legend"
              className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-[#64748B] lg:mt-4 lg:flex-col lg:gap-y-1.5"
            >
              <li className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
                Correct
              </li>
              <li className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-red-500" aria-hidden="true" />
                Incorrect
              </li>
              <li className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-amber-400" aria-hidden="true" />
                Pending evaluation
              </li>
              <li className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full border border-[#CBD5E1] bg-white" aria-hidden="true" />
                Unanswered
              </li>
            </ul>
          </nav>
        )}

      {/* The single vertical scroll region */}
      <div
        ref={scrollBodyRef}
        className={cn(
          "space-y-4",
          !embedded &&
            "min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden bg-white px-4 py-4 sm:px-6 sm:py-5 [scrollbar-width:thin] [scrollbar-color:#CBD5E1_transparent]"
        )}
      >
        {questionsFailed && (
          <p className="rounded-[8px] border border-amber-200 bg-amber-50 px-3.5 py-2 text-[12.5px] text-amber-800">
            Question option definitions could not be loaded cleanly. Choice labels may be
            unavailable.
          </p>
        )}

        <div className="space-y-8">
          {items.map((item, idx) => {
            if (singleMode && idx !== activeIndex) return null;
            const typeLabel = TYPE_LABELS[item.type] ?? humanize(item.type);
            const isMulti = item.type === "MULTI_SELECT";
            const selectedIds = new Set(item.selectedOptionIds);
            const correctIds = new Set(item.correctOptions.map((o) => String(o.id)));
            const pending = !item.isAutoGraded && item.answered && item.awardedMarks == null;

            return (
              <article
                key={item.questionId}
                id={`review-q-${item.questionId}`}
                data-question-id={item.questionId}
                className={cn(styles.questionEnter, "scroll-mt-3")}
              >
                {/* Question header */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <span className="inline-flex h-6 shrink-0 items-center rounded-[6px] bg-[#142B49] px-2 text-[12px] font-semibold text-white tabular-nums">
                      Q{item.sequence}
                    </span>
                    <span className="text-[13px] font-medium text-[#64748B]">{typeLabel}</span>
                    {item.isAutoGraded && item.answered && item.isCorrect === true && (
                      <Badge tone="green" className="inline-flex h-6 items-center gap-1 rounded-[6px] px-2 text-[12px] font-medium leading-4">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Correct
                      </Badge>
                    )}
                    {item.isAutoGraded && item.answered && item.isCorrect === false && (
                      <Badge tone="red" className="inline-flex h-6 items-center gap-1 rounded-[6px] px-2 text-[12px] font-medium leading-4">
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        Incorrect
                      </Badge>
                    )}
                    {!item.answered && (
                      <Badge tone="neutral" className="inline-flex h-6 items-center gap-1 rounded-[6px] px-2 text-[12px] font-medium leading-4">
                        <MinusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        Not answered
                      </Badge>
                    )}
                    {pending && (
                      <Badge tone="amber" className="inline-flex h-6 items-center gap-1 rounded-[6px] px-2 text-[12px] font-medium leading-4">
                        <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        Needs evaluation
                      </Badge>
                    )}
                    {!item.isAutoGraded && item.answered && item.awardedMarks != null && (
                      <Badge tone="green" className="inline-flex h-6 items-center gap-1 rounded-[6px] px-2 text-[12px] font-medium leading-4">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Evaluated
                      </Badge>
                    )}
                  </div>
                  <span className="text-[13px] font-semibold text-[#142B49] tabular-nums">
                    {item.awardedMarks == null ? "—" : item.awardedMarks} / {item.maxMarks}{" "}
                    {item.maxMarks === 1 ? "mark" : "marks"}
                  </span>
                </div>

                {/* Question text */}
                <p className="mt-4 whitespace-pre-wrap break-words text-[15px] font-medium leading-[1.6] text-[#142B49] sm:text-[16px]">
                  {item.questionText}
                </p>

                {/* Answer section */}
                <section className="mt-4 space-y-3" aria-label="Answer review">
                  {item.isAutoGraded && item.allOptions.length > 0 ? (
                    <OptionReview item={item} />
                  ) : item.isAutoGraded ? (
                    <>
                      <h3 className="text-[14px] font-semibold text-[#142B49]">
                        {isMulti ? "Selected options" : "Submitted answer"}
                      </h3>

                      {!item.answered ? (
                        <AnswerRow tone="neutral" icon={MinusCircle} tag="Not answered">
                          <span className="text-[#64748B]">No answer was submitted.</span>
                        </AnswerRow>
                      ) : isMulti && item.allOptions.length > 0 ? (
                        <ul className="space-y-2">
                          {item.allOptions.map((opt) => {
                            const picked = selectedIds.has(String(opt.id));
                            const isRight = correctIds.has(String(opt.id));
                            if (!picked && !isRight) return null;
                            return (
                              <li key={opt.id}>
                                {picked && isRight ? (
                                  <AnswerRow tone="success" icon={CheckCircle2} tag="Selected · Correct">
                                    {opt.optionText}
                                  </AnswerRow>
                                ) : picked ? (
                                  <AnswerRow tone="danger" icon={XCircle} tag="Selected · Incorrect">
                                    {opt.optionText}
                                  </AnswerRow>
                                ) : (
                                  <AnswerRow tone="missed" icon={AlertTriangle} tag="Missed correct option">
                                    {opt.optionText}
                                  </AnswerRow>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      ) : item.resolvedSelected.length > 0 ? (
                        <ul className="space-y-2">
                          {item.resolvedSelected.map((opt) => (
                            <li key={opt.id}>
                              {item.isCorrect === true ? (
                                <AnswerRow tone="success" icon={CheckCircle2} tag="Correct answer">
                                  {opt.optionText}
                                </AnswerRow>
                              ) : item.isCorrect === false ? (
                                <AnswerRow tone="danger" icon={XCircle} tag="Incorrect">
                                  {opt.optionText}
                                </AnswerRow>
                              ) : (
                                <AnswerRow tone="neutral" icon={Info}>
                                  {opt.optionText}
                                </AnswerRow>
                              )}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <AnswerRow tone="neutral" icon={Info}>
                          <span className="italic text-[#64748B]">
                            Selected answer unavailable ({item.unresolvedSelectedCount}{" "}
                            {item.unresolvedSelectedCount === 1 ? "option" : "options"} no longer
                            matched)
                          </span>
                        </AnswerRow>
                      )}

                      {/* Expected answer shown only when it adds information */}
                      {!isMulti && item.isCorrect !== true && item.correctOptions.length > 0 && (
                        <div className="space-y-2 pt-1">
                          <h3 className="text-[14px] font-semibold text-[#142B49]">Correct answer</h3>
                          {item.correctOptions.map((opt) => (
                            <AnswerRow key={opt.id} tone="success" icon={CheckCircle2} tag="Expected">
                              {opt.optionText}
                            </AnswerRow>
                          ))}
                        </div>
                      )}
                      {isMulti && !item.answered && item.correctOptions.length > 0 && (
                        <div className="space-y-2 pt-1">
                          <h3 className="text-[14px] font-semibold text-[#142B49]">Correct answer</h3>
                          {item.correctOptions.map((opt) => (
                            <AnswerRow key={opt.id} tone="success" icon={CheckCircle2} tag="Expected">
                              {opt.optionText}
                            </AnswerRow>
                          ))}
                        </div>
                      )}
                    </>
                  ) : (
                    <>
                      <h3 className="text-[14px] font-semibold text-[#142B49]">Submitted answer</h3>
                      {item.answerText ? (
                        <AnswerRow
                          tone={pending ? "pending" : "neutral"}
                          icon={pending ? HelpCircle : Info}
                          tag={pending ? "Awaiting evaluation" : undefined}
                        >
                          {item.answerText}
                        </AnswerRow>
                      ) : (
                        <AnswerRow tone="neutral" icon={MinusCircle} tag="Not answered">
                          <span className="text-[#64748B]">No answer was submitted.</span>
                        </AnswerRow>
                      )}
                      {item.expectedAnswer && (
                        <div className="space-y-2 pt-1">
                          <h3 className="text-[14px] font-semibold text-[#142B49]">Reference answer</h3>
                          <AnswerRow tone="success" icon={CheckCircle2}>
                            {item.expectedAnswer}
                          </AnswerRow>
                        </div>
                      )}
                    </>
                  )}
                </section>

                {/* Explanation */}
                {item.explanation && (
                  <ExplanationBlock key={item.questionId} text={item.explanation} />
                )}

                {/* Manual Evaluation Controls */}
                {!item.isAutoGraded &&
                  item.hasAnswerRow &&
                  (canEditMarks ? (
                    <div className="mt-6 grid grid-cols-1 gap-4 border-t border-[#E5E7EB] pt-5 sm:grid-cols-[160px_1fr]">
                      <div>
                        <label
                          htmlFor={`marks-${item.questionId}`}
                          className="mb-1.5 block text-[13px] font-medium text-[#142B49]"
                        >
                          Awarded marks
                        </label>
                        <Input
                          id={`marks-${item.questionId}`}
                          type="number"
                          min="0"
                          max={item.maxMarks}
                          step="0.25"
                          required
                          value={marks[item.questionId] ?? ""}
                          onChange={(event) =>
                            setMarks((prev) => ({
                              ...prev,
                              [item.questionId]: event.target.value,
                            }))
                          }
                          className="h-9 tabular-nums"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`remarks-${item.questionId}`}
                          className="mb-1.5 block text-[13px] font-medium text-[#142B49]"
                        >
                          Evaluator remarks{" "}
                          <span className="font-normal text-[#64748B]">(optional)</span>
                        </label>
                        <Input
                          id={`remarks-${item.questionId}`}
                          maxLength={2000}
                          placeholder="Add concise feedback for this response"
                          value={remarks[item.questionId] ?? ""}
                          onChange={(event) =>
                            setRemarks((prev) => ({
                              ...prev,
                              [item.questionId]: event.target.value,
                            }))
                          }
                          className="h-9"
                        />
                      </div>
                    </div>
                  ) : (
                    item.evaluatorRemarks && (
                      <p className="mt-6 border-t border-[#E5E7EB] pt-4 text-[13px] leading-[1.6] text-[#475569]">
                        <span className="font-medium text-[#142B49]">Evaluator remarks: </span>
                        <span className="whitespace-pre-wrap break-words">
                          {item.evaluatorRemarks}
                        </span>
                      </p>
                    )
                  ))}
              </article>
            );
          })}
        </div>

        {error && (
          <p
            ref={errorBannerRef}
            role="alert"
            className="rounded-[8px] border border-destructive/30 bg-destructive/5 px-3.5 py-2.5 text-[13px] text-destructive"
          >
            {error}
          </p>
        )}

        {saved && (
          <p
            role="status"
            className="rounded-[8px] border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-[13px] font-medium text-emerald-700"
          >
            Evaluation published successfully.
          </p>
        )}
      </div>
      </div>

      {/* Pinned Footer Outside the Scrollable Region */}
      {(!embedded || canEditMarks || (canEvaluate && submissionStatus === "EVALUATED" && hasManualAnswerRows)) && (
        <div
          className={cn(
            "flex shrink-0 flex-col gap-3 border-t border-[#E5E7EB] bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-4",
            embedded && "rounded-[8px] border"
          )}
        >
          {showQuestionNav && !embedded ? (
            <div className="flex items-center justify-between gap-2 sm:justify-start">
              <div className="flex items-center gap-1.5">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => goToQuestion(activeIndex - 1)}
                      disabled={activeIndex <= 0}
                      aria-label="Previous question"
                      className="h-9 px-3 text-[13px]"
                    >
                      <ChevronLeft className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                      Previous
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Previous question</TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => goToQuestion(activeIndex + 1)}
                      disabled={activeIndex >= items.length - 1}
                      aria-label="Next question"
                      className="h-9 px-3 text-[13px]"
                    >
                      Next question
                      <ChevronRight className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Next question</TooltipContent>
                </Tooltip>
              </div>

              <span className="text-[13px] font-medium text-[#64748B] tabular-nums sm:ml-2">
                Question {currentPosition} of {items.length}
              </span>
            </div>
          ) : (
            <span className="hidden sm:block" />
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 sm:ml-auto">
            {canEditMarks ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  disabled={saving}
                  onClick={() => {
                    if (reevaluating) {
                      setReevaluating(false);
                    } else {
                      onClose?.();
                    }
                  }}
                  className="h-9 px-3.5 text-[13px] max-sm:flex-1"
                >
                  {reevaluating ? "Cancel" : "Close review"}
                </Button>
                <Button
                  type="submit"
                  isLoading={saving}
                  disabled={saving}
                  className="h-9 px-4 text-[13px] max-sm:flex-1"
                >
                  Publish evaluation
                </Button>
              </>
            ) : (
              <>
                {canEvaluate && submissionStatus === "EVALUATED" && hasManualAnswerRows && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setReevaluating(true)}
                    className="h-9 px-3.5 text-[13px] max-sm:flex-1"
                  >
                    Re-evaluate
                  </Button>
                )}
                {!embedded && onClose && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={onClose}
                    className="h-9 px-3.5 text-[13px] max-sm:flex-1"
                  >
                    Close review
                  </Button>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </form>
  );
}

type AnswerTone = "success" | "danger" | "missed" | "pending" | "neutral";

const ANSWER_TONES: Record<AnswerTone, { box: string; icon: string; tag: string }> = {
  success: {
    box: "border-emerald-200 bg-emerald-50/60",
    icon: "text-emerald-600",
    tag: "bg-emerald-100 text-emerald-800",
  },
  danger: {
    box: "border-red-200 bg-red-50/60",
    icon: "text-red-600",
    tag: "bg-red-100 text-red-800",
  },
  missed: {
    box: "border-dashed border-emerald-300 bg-white",
    icon: "text-emerald-600",
    tag: "bg-emerald-50 text-emerald-800",
  },
  pending: {
    box: "border-amber-200 bg-amber-50/60",
    icon: "text-amber-600",
    tag: "bg-amber-100 text-amber-800",
  },
  neutral: {
    box: "border-[#E5E7EB] bg-[#F8FAFC]",
    icon: "text-[#94A3B8]",
    tag: "bg-[#E5E7EB] text-[#475569]",
  },
};

/** One answer row: icon + text + a text tag so correctness never relies on colour alone. */
function AnswerRow({
  tone,
  icon: Icon,
  tag,
  children,
}: {
  tone: AnswerTone;
  icon: LucideIcon;
  tag?: string;
  children: React.ReactNode;
}) {
  const t = ANSWER_TONES[tone];
  return (
    <div
      className={cn(
        "flex flex-wrap items-start gap-3 rounded-[8px] border px-4 py-3 text-[14px] leading-[1.6] text-[#142B49]",
        t.box
      )}
    >
      <Icon className={cn("mt-[3px] h-4 w-4 shrink-0", t.icon)} aria-hidden="true" />
      <div className="min-w-0 flex-1 whitespace-pre-wrap break-words">{children}</div>
      {tag && (
        <span
          className={cn(
            "inline-flex h-6 shrink-0 items-center rounded-[6px] px-2 text-[12px] font-medium",
            t.tag
          )}
        >
          {tag}
        </span>
      )}
    </div>
  );
}

const EXPLANATION_COLLAPSE_CHARS = 420;

function ExplanationBlock({ text }: { text: string }) {
  const long = text.length > EXPLANATION_COLLAPSE_CHARS || text.split("\n").length > 6;
  const [expanded, setExpanded] = useState(false);
  const collapsed = long && !expanded;

  return (
    <section className="mt-4 rounded-[8px] bg-[#F6F7F9] px-4 py-3" aria-label="Answer explanation">
      <h3 className="flex items-center gap-2 text-[13px] font-semibold text-[#142B49]">
        <Lightbulb className="h-4 w-4 text-[#DE896A]" aria-hidden="true" />
        Answer explanation
      </h3>
      <p
        className={cn(
          "mt-1.5 whitespace-pre-wrap break-words text-[13.5px] leading-[1.6] text-[#475569]",
          collapsed && "line-clamp-4"
        )}
      >
        {text}
      </p>
      {long && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="mt-1.5 inline-flex cursor-pointer items-center gap-1 rounded-[6px] text-[13px] font-medium text-[#B85C3E] hover:text-[#8C4438] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
        >
          {expanded ? "Show less" : "Show full explanation"}
          <ChevronDown
            className={cn("h-3.5 w-3.5 transition-transform duration-150", expanded && "rotate-180")}
            aria-hidden="true"
          />
        </button>
      )}
    </section>
  );
}

/**
 * Unified option review for MCQ / multiple-select / true-false. Options come from the questions API in their stored
 * order. Colours are derived only from data the API returned (isCorrect flags and the trainee's selected ids).
 */
function OptionReview({ item }: { item: ResolvedItem }) {
  const selected = new Set(item.selectedOptionIds);
  const known = item.allOptions.some((o) => typeof o.isCorrect === "boolean");
  const isMulti = item.type === "MULTI_SELECT";
  const matchedPicked = item.allOptions.filter((o) => selected.has(String(o.id)));

  const correctPicked = known ? matchedPicked.filter((o) => o.isCorrect === true).length : 0;
  const wrongPicked = known ? matchedPicked.filter((o) => o.isCorrect !== true).length : 0;
  const totalCorrect = known ? item.allOptions.filter((o) => o.isCorrect === true).length : 0;
  const partial = isMulti && known && item.answered && correctPicked > 0 && (wrongPicked > 0 || correctPicked < totalCorrect);

  return (
    <>
      <h3 className="text-[13px] font-semibold text-[#142B49]">{isMulti ? "Options (select all that apply)" : "Options"}</h3>

      {!item.answered && (
        <AnswerRow tone="neutral" icon={MinusCircle} tag="Not answered">
          <span className="text-[#64748B]">The trainee did not submit an answer.</span>
        </AnswerRow>
      )}
      {item.answered && matchedPicked.length === 0 && (
        <p className="text-[12px] text-[#64748B]">The submitted selection no longer matches the current options.</p>
      )}
      {partial && (
        <p className="text-[12px] font-medium text-amber-800">
          Partly correct: {correctPicked} of {totalCorrect} correct options selected
          {wrongPicked > 0 ? `, ${wrongPicked} incorrect` : ""}.
        </p>
      )}

      <ul className="space-y-2">
        {item.allOptions.map((opt, index) => {
          const picked = selected.has(String(opt.id));
          const right = known ? opt.isCorrect === true : picked && item.isCorrect === true;
          const wrong = picked && (known ? opt.isCorrect !== true : item.isCorrect === false);
          let tone: AnswerTone = "neutral";
          let tag: string | undefined;
          if (picked && right) {
            tone = "success";
            tag = "Correct answer";
          } else if (wrong) {
            tone = "danger";
            tag = "Trainee's answer";
          } else if (picked) {
            tag = "Trainee's answer";
          } else if (known && right) {
            tone = "missed";
            tag = "Correct option";
          }
          const t = ANSWER_TONES[tone];
          const letter = String.fromCharCode(65 + (index % 26));
          return (
            <li
              key={opt.id}
              className={cn(
                "flex items-start gap-3 rounded-[8px] border px-3 py-2.5 text-[14px] leading-[1.55] text-[#142B49]",
                t.box
              )}
            >
              {tone === "success" || tone === "missed" ? (
                <CheckCircle2 className={cn("mt-[2px] h-4 w-4 shrink-0", t.icon)} aria-hidden="true" />
              ) : tone === "danger" ? (
                <XCircle className={cn("mt-[2px] h-4 w-4 shrink-0", t.icon)} aria-hidden="true" />
              ) : (
                <span
                  className="mt-[1px] flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border border-[#CBD5E1] text-[10.5px] font-semibold text-[#64748B]"
                  aria-hidden="true"
                >
                  {letter}
                </span>
              )}
              <span className="min-w-0 flex-1 whitespace-pre-wrap break-words">{opt.optionText}</span>
              {tag && (
                <span className={cn("inline-flex h-6 shrink-0 items-center rounded-[6px] px-2 text-[12px] font-medium", t.tag)}>
                  {tag}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
