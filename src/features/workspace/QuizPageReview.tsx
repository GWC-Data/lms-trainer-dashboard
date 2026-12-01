"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Info,
  Lightbulb,
  MinusCircle,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { StatusBadge, humanize } from "@/components/data/StatusBadge";
import { cn } from "@/lib/utils";
import type { Row } from "./resources";
import styles from "./QuizPageReview.module.css";

export interface QuestionOption {
  id: string;
  optionText: string;
  sequence?: number;
  isCorrect?: boolean;
}

export interface ResolvedItem {
  questionId: string;
  sequence: number;
  questionText: string;
  type: string;
  maxMarks: number;
  isAutoGraded: boolean;
  hasAnswerRow: boolean;
  selectedOptionIds: string[];
  resolvedSelected: QuestionOption[];
  unresolvedSelectedCount: number;
  correctOptions: QuestionOption[];
  allOptions: QuestionOption[];
  answerText: string;
  expectedAnswer: string;
  explanation: string;
  evaluatorRemarks: string;
  awardedMarks: number | null;
  isCorrect: boolean | null;
  answered: boolean;
}

export const TYPE_LABELS: Record<string, string> = {
  MCQ: "Multiple choice",
  MULTI_SELECT: "Multiple select",
  TRUE_FALSE: "True / False",
  SHORT_ANSWER: "Short answer",
  ESSAY: "Essay",
};

interface QuizPageReviewProps {
  detail: Row;
  items: ResolvedItem[];
  questionsFailed: boolean;
  activeIndex: number;
  onSelectQuestion: (index: number) => void;
  obtainedMarks: number | null;
  totalMarks: number;
  percentage: number | null;
  correctCount: number | null;
  resultStatus: string;
  outcomeInconsistent: boolean;
  submissionStatus: string;
  canEvaluate: boolean;
  canEditMarks: boolean;
  hasManualAnswerRows: boolean;
  reevaluating: boolean;
  setReevaluating: (next: boolean) => void;
  marks: Record<string, string>;
  setMarks: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  remarks: Record<string, string>;
  setRemarks: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  saving: boolean;
  saved: boolean;
  error: string;
  onSubmit: (event: FormEvent) => void;
  workspaceRef: React.RefObject<HTMLDivElement>;
  errorBannerRef: React.RefObject<HTMLParagraphElement>;
}

const letterOf = (index: number) => String.fromCharCode(65 + (index % 26));

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  return reduced;
}

/**
 * Subtle circular SVG score ring in the terracotta brand accent.
 * Animates from 0 to `percentage` once on initial load without altering the underlying result.
 */
function ScoreRing({
  percentage,
  reducedMotion,
}: {
  percentage: number | null;
  reducedMotion: boolean;
}) {
  const target = percentage == null ? null : Math.max(0, Math.min(100, percentage));
  const [animatedValue, setAnimatedValue] = useState<number>(target ?? 0);
  const hasAnimatedRef = useRef(false);

  useEffect(() => {
    if (target == null) {
      setAnimatedValue(0);
      return;
    }

    if (reducedMotion || hasAnimatedRef.current) {
      setAnimatedValue(target);
      hasAnimatedRef.current = true;
      return;
    }

    hasAnimatedRef.current = true;
    setAnimatedValue(0);

    let rafId = 0;
    const duration = 460;
    const start = performance.now();

    const step = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setAnimatedValue(target * eased);
      if (t < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        setAnimatedValue(target);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [target, reducedMotion]);

  const size = 76;
  const strokeWidth = 4.5;
  const center = size / 2;
  const radius = center - strokeWidth;
  const circumference = 2 * Math.PI * radius;
  const progress = target == null ? 0 : Math.max(0, Math.min(100, animatedValue));
  const dashOffset = circumference * (1 - progress / 100);

  const formattedPct =
    target == null
      ? "—"
      : Number.isInteger(target)
      ? `${Math.round(animatedValue)}%`
      : `${animatedValue.toFixed(1)}%`;

  return (
    <div
      className="relative flex h-[76px] w-[76px] shrink-0 items-center justify-center"
      role="img"
      aria-label={percentage == null ? "Score: Pending" : `Score: ${percentage}%`}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden="true"
      >
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke="#F1F5F9"
          strokeWidth={strokeWidth}
        />
        {target != null && (
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke="#DE896A"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
          />
        )}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[20px] font-semibold leading-none tracking-[-0.02em] tabular-nums text-[#142B49]">
          {formattedPct}
        </span>
        <span className="mt-1 text-[11px] font-normal leading-none text-[#64748B]">
          Score
        </span>
      </div>
    </div>
  );
}

type NavState = "correct" | "incorrect" | "pending" | "unanswered" | "neutral";

const NAV_STATE_CLASS: Record<NavState, string> = {
  correct: "border-emerald-200 bg-emerald-50 text-emerald-700 hover:border-emerald-300 hover:bg-emerald-100/70",
  incorrect: "border-red-200 bg-red-50 text-red-700 hover:border-red-300 hover:bg-red-100/70",
  pending: "border-amber-200 bg-amber-50 text-amber-800 hover:border-amber-300 hover:bg-amber-100/70",
  unanswered: "border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:border-[#CBD5E1] hover:bg-[#F1F5F9]",
  neutral: "border-[#E2E8F0] bg-white text-[#142B49] hover:border-[#CBD5E1] hover:bg-[#F8FAFC]",
};

function getNavState(item: ResolvedItem): NavState {
  if (!item.answered) return "unanswered";
  if (!item.isAutoGraded && item.awardedMarks == null) return "pending";
  if (item.isCorrect === true) return "correct";
  if (item.isCorrect === false) return "incorrect";
  return "neutral";
}

function getNavAriaLabel(item: ResolvedItem, state: NavState): string {
  const label =
    state === "pending" ? "pending evaluation" : state === "neutral" ? "answered" : state;
  return `Question ${item.sequence}, ${label}`;
}

export default function QuizPageReview({
  detail,
  items,
  questionsFailed,
  activeIndex,
  onSelectQuestion,
  obtainedMarks,
  totalMarks,
  percentage,
  correctCount,
  resultStatus,
  outcomeInconsistent,
  submissionStatus,
  canEvaluate,
  canEditMarks,
  hasManualAnswerRows,
  reevaluating,
  setReevaluating,
  marks,
  setMarks,
  remarks,
  setRemarks,
  saving,
  saved,
  error,
  onSubmit,
  workspaceRef,
  errorBannerRef,
}: QuizPageReviewProps) {
  const reducedMotion = usePrefersReducedMotion();
  const navTrackRef = useRef<HTMLDivElement>(null);
  const buttonRefs = useRef<Map<number, HTMLButtonElement>>(new Map());

  // Keep the selected question visible inside the horizontal navigator.
  useEffect(() => {
    const track = navTrackRef.current;
    const btn = buttonRefs.current.get(activeIndex);
    if (!track || !btn) return;

    const targetLeft = btn.offsetLeft - track.clientWidth / 2 + btn.offsetWidth / 2;
    const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
    const clampedLeft = Math.max(0, Math.min(maxScroll, targetLeft));

    if (Math.abs(track.scrollLeft - clampedLeft) > 4) {
      track.scrollTo({
        left: clampedLeft,
        behavior: reducedMotion ? "auto" : "smooth",
      });
    }
  }, [activeIndex, items.length, reducedMotion]);

  // Keyboard navigation between questions when not typing in an input.
  useEffect(() => {
    if (items.length <= 1) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "ArrowLeft" && activeIndex > 0) {
        event.preventDefault();
        onSelectQuestion(activeIndex - 1);
      } else if (event.key === "ArrowRight" && activeIndex < items.length - 1) {
        event.preventDefault();
        onSelectQuestion(activeIndex + 1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeIndex, items.length, onSelectQuestion]);

  const clampedIndex = Math.min(activeIndex, Math.max(0, items.length - 1));
  const cur = items[clampedIndex];

  const traineeName =
    [detail.firstName, detail.lastName].filter(Boolean).join(" ") ||
    String(detail.email ?? "Trainee");

  const analysis = useMemo(() => {
    if (!cur) return null;
    const picked = new Set(cur.selectedOptionIds);
    const known = cur.allOptions.some((o) => typeof o.isCorrect === "boolean");
    const selectedChips = cur.allOptions
      .map((o, i) => {
        if (!picked.has(String(o.id))) return null;
        const tone: "correct" | "incorrect" | "neutral" = known
          ? o.isCorrect === true
            ? "correct"
            : "incorrect"
          : cur.isCorrect === true
          ? "correct"
          : cur.isCorrect === false
          ? "incorrect"
          : "neutral";
        return { id: String(o.id), letter: letterOf(i), tone };
      })
      .filter((x): x is { id: string; letter: string; tone: "correct" | "incorrect" | "neutral" } => x !== null);

    const expectedChips = known
      ? cur.allOptions
          .map((o, i) => (o.isCorrect === true ? { id: String(o.id), letter: letterOf(i) } : null))
          .filter((x): x is { id: string; letter: string } => x !== null)
      : [];

    const correctPicked = cur.allOptions.filter(
      (o) => picked.has(String(o.id)) && o.isCorrect === true
    ).length;
    const pendingManual = !cur.isAutoGraded && cur.answered && cur.awardedMarks == null;

    const statusMeta: {
      label: string;
      tone: "success" | "danger" | "pending" | "neutral" | "partial";
      icon: typeof CheckCircle2;
    } = !cur.answered
      ? { label: "Not answered", tone: "neutral", icon: MinusCircle }
      : pendingManual
      ? { label: "Pending evaluation", tone: "pending", icon: HelpCircle }
      : !cur.isAutoGraded && cur.awardedMarks != null
      ? { label: "Evaluated", tone: "success", icon: CheckCircle2 }
      : cur.isCorrect === true
      ? { label: "Correct", tone: "success", icon: CheckCircle2 }
      : cur.isCorrect === false
      ? cur.type === "MULTI_SELECT" && correctPicked > 0
        ? { label: "Partly correct", tone: "partial", icon: AlertTriangle }
        : { label: "Incorrect", tone: "danger", icon: XCircle }
      : { label: "Answered", tone: "neutral", icon: Info };

    return { selectedChips, expectedChips, statusMeta };
  }, [cur]);

  const STATUS_PILL_STYLE = {
    success: "border-emerald-200 bg-emerald-50 text-emerald-700",
    danger: "border-red-200 bg-red-50 text-red-700",
    partial: "border-amber-200 bg-amber-50 text-amber-800",
    pending: "border-amber-200 bg-amber-50 text-amber-800",
    neutral: "border-[#E5E7EB] bg-[#F8FAFC] text-[#475569]",
  } as const;

  const hasActions =
    canEditMarks ||
    (canEvaluate && submissionStatus === "EVALUATED" && hasManualAnswerRows);

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3.5 pb-6">
      {/* 1. Compact Result Summary Header */}
      <header className="rounded-[8px] border border-[#E5E7EB] bg-white">
        <div className="flex flex-col gap-4 px-5 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
              <h1 className="min-w-0 break-words text-[22px] font-semibold leading-[28px] tracking-[-0.015em] text-[#142B49]">
                {String(detail.assessmentTitle ?? "Quiz review")}
              </h1>
              {detail.status != null && (
                <StatusBadge
                  status={detail.status}
                  showDot
                  className="inline-flex h-[22px] w-fit shrink-0 items-center rounded-[6px] px-2 text-[11.5px] font-medium leading-4"
                />
              )}
            </div>

            <dl className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] font-normal leading-[18px] text-[#64748B]">
              <div className="min-w-0">
                <dt className="sr-only">Trainee</dt>
                <dd className="break-words text-[#142B49]">{traineeName}</dd>
              </div>
              {detail.registrationNumber ? (
                <div className="flex flex-wrap items-center gap-1">
                  <span aria-hidden="true" className="mr-1.5 text-[#CBD5E1]">
                    ·
                  </span>
                  <dt>Reg. no.</dt>
                  <dd className="break-all tabular-nums text-[#142B49]">
                    {String(detail.registrationNumber)}
                  </dd>
                </div>
              ) : null}
              <div className="flex items-center gap-1">
                <span aria-hidden="true" className="mr-1.5 text-[#CBD5E1]">
                  ·
                </span>
                <dt>Attempt</dt>
                <dd className="tabular-nums text-[#142B49]">
                  {Number(detail.attemptNumber ?? 1)}
                </dd>
              </div>
            </dl>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-3">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
              <ScoreRing percentage={percentage} reducedMotion={reducedMotion} />

              <dl className="flex flex-wrap items-center gap-y-2.5">
                <div className="min-w-0 sm:border-l sm:border-[#E5E7EB] sm:pl-5">
                  <dt className="text-[12px] font-normal leading-4 text-[#64748B]">
                    Obtained marks
                  </dt>
                  <dd className="mt-1 text-[22px] font-semibold leading-[26px] tabular-nums text-[#142B49]">
                    {obtainedMarks == null ? (
                      <span className="text-[15px] font-medium text-[#64748B]">Pending</span>
                    ) : (
                      `${obtainedMarks} / ${totalMarks}`
                    )}
                  </dd>
                </div>

                {correctCount !== null && (
                  <div className="ml-5 min-w-0 border-l border-[#E5E7EB] pl-5">
                    <dt className="text-[12px] font-normal leading-4 text-[#64748B]">
                      Correct answers
                    </dt>
                    <dd className="mt-1 text-[22px] font-semibold leading-[26px] tabular-nums text-[#142B49]">
                      {correctCount} / {items.length}
                    </dd>
                  </div>
                )}

                <div className="ml-5 min-w-0 border-l border-[#E5E7EB] pl-5">
                  <dt className="text-[12px] font-normal leading-4 text-[#64748B]">Outcome</dt>
                  <dd className="mt-1 flex min-h-[26px] items-center">
                    {resultStatus === "PASS" || resultStatus === "FAIL" ? (
                      <Badge
                        tone={resultStatus === "PASS" ? "green" : "red"}
                        className="inline-flex h-[24px] items-center gap-1.5 rounded-[6px] px-2.5 text-[12px] font-medium leading-4"
                      >
                        {resultStatus === "PASS" ? (
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {resultStatus === "PASS" ? "Passed" : "Not passed"}
                      </Badge>
                    ) : (
                      <span className="text-[14px] font-medium text-[#64748B]">Pending</span>
                    )}
                  </dd>
                </div>
              </dl>
            </div>

            {hasActions && (
              <div className="flex flex-wrap items-center gap-2 border-l border-[#E5E7EB] pl-4 max-sm:border-l-0 max-sm:pl-0">
                {canEditMarks ? (
                  <>
                    {reevaluating && (
                      <Button
                        type="button"
                        variant="outline"
                        disabled={saving}
                        onClick={() => setReevaluating(false)}
                        className="h-9 px-3.5 text-[13px] active:translate-y-[0.5px]"
                      >
                        Cancel
                      </Button>
                    )}
                    <Button
                      type="submit"
                      isLoading={saving}
                      disabled={saving}
                      className="h-9 px-4 text-[13px] active:translate-y-[0.5px]"
                    >
                      Publish evaluation
                    </Button>
                  </>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setReevaluating(true)}
                    className="h-9 px-3.5 text-[13px] active:translate-y-[0.5px]"
                  >
                    Re-evaluate
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>

        {outcomeInconsistent && (
          <p
            role="note"
            className="flex items-center gap-2 border-t border-amber-200/80 bg-amber-50/70 px-5 py-1.5 text-[12px] text-amber-900 sm:px-6"
          >
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
            Reported outcome ({resultStatus === "PASS" ? "Passed" : "Not passed"}) appears
            inconsistent with the recorded score ({percentage ?? "—"}%).
          </p>
        )}
      </header>

      {/* 2. Question Navigator */}
      {items.length > 0 && (
        <nav
          aria-label="Question navigation"
          className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2.5 py-0.5"
        >
          <div
            ref={navTrackRef}
            className="flex min-w-0 max-w-full flex-1 items-center gap-2 overflow-x-auto px-0.5 py-1 [scrollbar-width:thin] [scrollbar-color:#CBD5E1_transparent]"
          >
            {items.map((item, idx) => {
              const state = getNavState(item);
              const active = idx === activeIndex;

              return (
                <button
                  key={item.questionId}
                  ref={(el) => {
                    if (el) buttonRefs.current.set(idx, el);
                    else buttonRefs.current.delete(idx);
                  }}
                  type="button"
                  onClick={() => onSelectQuestion(idx)}
                  aria-label={getNavAriaLabel(item, state)}
                  aria-current={active ? "step" : undefined}
                  className={cn(
                    "flex h-10 min-w-[40px] shrink-0 cursor-pointer items-center justify-center rounded-[7px] border px-2.5 text-[14px] font-medium leading-none tabular-nums transition-[background-color,border-color,box-shadow,color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] focus-visible:ring-offset-1 active:translate-y-[0.5px] motion-reduce:transition-none",
                    NAV_STATE_CLASS[state],
                    active &&
                      "border-[#DE896A] font-semibold ring-2 ring-[#DE896A] ring-offset-1 ring-offset-[#FDF1EE]"
                  )}
                >
                  {item.sequence}
                </button>
              );
            })}
          </div>

          <ul
            aria-label="Status legend"
            className="flex shrink-0 flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[12px] font-normal text-[#64748B]"
          >
            <li className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-[3px] border border-emerald-300 bg-emerald-50"
                aria-hidden="true"
              />
              Correct
            </li>
            <li className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-[3px] border border-red-300 bg-red-50"
                aria-hidden="true"
              />
              Incorrect
            </li>
            <li className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-[3px] border border-amber-300 bg-amber-50"
                aria-hidden="true"
              />
              Pending
            </li>
            <li className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-[3px] border border-[#CBD5E1] bg-[#F8FAFC]"
                aria-hidden="true"
              />
              Unanswered
            </li>
          </ul>
        </nav>
      )}

      {questionsFailed && (
        <p className="rounded-[8px] border border-amber-200 bg-amber-50 px-4 py-2 text-[12.5px] text-amber-800">
          Question option definitions could not be loaded cleanly. Choice labels may be unavailable.
        </p>
      )}

      {/* 3. Unified Assessment Review Workspace */}
      {!cur ? (
        <p className="rounded-[8px] border border-[#E5E7EB] bg-white px-5 py-12 text-center text-[13px] text-[#64748B]">
          This submission has no questions to review.
        </p>
      ) : (
        <section
          ref={workspaceRef}
          aria-label={`Question ${clampedIndex + 1} review`}
          className="scroll-mt-4 overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white"
        >
          <div key={`${cur.questionId}-${clampedIndex}`} className={styles.questionFade}>
            {/* Full-width Question Header */}
            <div className="border-b border-[#E5E7EB] px-5 py-5 sm:px-6">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px] font-normal leading-4 text-[#64748B]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium tabular-nums text-[#142B49]">
                    Question {clampedIndex + 1} of {items.length}
                  </span>
                  <span aria-hidden="true" className="text-[#CBD5E1]">
                    ·
                  </span>
                  <span>{TYPE_LABELS[cur.type] ?? humanize(cur.type)}</span>
                </div>
                <span className="tabular-nums">
                  <span className="font-medium text-[#142B49]">
                    {cur.awardedMarks == null ? "—" : cur.awardedMarks}
                  </span>{" "}
                  / {cur.maxMarks} {cur.maxMarks === 1 ? "mark" : "marks"}
                </span>
              </div>

              <p className="mt-2.5 max-w-[78ch] whitespace-pre-wrap break-words text-[16px] font-medium leading-[1.6] text-[#142B49]">
                {cur.questionText}
              </p>
            </div>

            {/* 60:40 Two-Column Split: Answer Options (Left) | Answer Insights (Right) */}
            <div className="grid grid-cols-1 divide-y divide-[#E5E7EB] lg:grid-cols-[minmax(0,3fr)_minmax(280px,2fr)] lg:divide-x lg:divide-y-0">
              {/* Left: Answer Options / Text Response */}
              <div className="min-w-0 bg-white p-5 sm:p-6">
                {cur.isAutoGraded && cur.allOptions.length > 0 ? (
                  <RefinedOptionList item={cur} />
                ) : cur.isAutoGraded ? (
                  <AutoGradedFallback item={cur} />
                ) : (
                  <ManualAnswerView item={cur} />
                )}

                {/* Manual Evaluation Controls */}
                {!cur.isAutoGraded &&
                  cur.hasAnswerRow &&
                  (canEditMarks ? (
                    <div className="mt-6 grid grid-cols-1 gap-4 border-t border-[#F1F5F9] pt-5 sm:grid-cols-[160px_1fr]">
                      <div>
                        <label
                          htmlFor={`marks-${cur.questionId}`}
                          className="mb-1.5 block text-[13px] font-medium text-[#142B49]"
                        >
                          Awarded marks
                        </label>
                        <Input
                          id={`marks-${cur.questionId}`}
                          type="number"
                          min="0"
                          max={cur.maxMarks}
                          step="0.25"
                          required
                          value={marks[cur.questionId] ?? ""}
                          onChange={(event) =>
                            setMarks((prev) => ({
                              ...prev,
                              [cur.questionId]: event.target.value,
                            }))
                          }
                          className="h-9 tabular-nums"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`remarks-${cur.questionId}`}
                          className="mb-1.5 block text-[13px] font-medium text-[#142B49]"
                        >
                          Evaluator remarks{" "}
                          <span className="font-normal text-[#64748B]">(optional)</span>
                        </label>
                        <Input
                          id={`remarks-${cur.questionId}`}
                          maxLength={2000}
                          placeholder="Add concise feedback for this response"
                          value={remarks[cur.questionId] ?? ""}
                          onChange={(event) =>
                            setRemarks((prev) => ({
                              ...prev,
                              [cur.questionId]: event.target.value,
                            }))
                          }
                          className="h-9"
                        />
                      </div>
                    </div>
                  ) : (
                    cur.evaluatorRemarks && (
                      <div className="mt-6 border-t border-[#F1F5F9] pt-4">
                        <h3 className="text-[13px] font-semibold text-[#142B49]">
                          Evaluator remarks
                        </h3>
                        <p className="mt-1.5 whitespace-pre-wrap break-words text-[13.5px] leading-[1.6] text-[#475569]">
                          {cur.evaluatorRemarks}
                        </p>
                      </div>
                    )
                  ))}
              </div>

              {/* Right: Answer Insights & Editorial Explanation */}
              <aside aria-label="Answer insights" className="min-w-0 bg-white p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-[15px] font-semibold text-[#142B49]">Answer insights</h2>
                  {analysis && (
                    <span
                      className={cn(
                        "inline-flex h-6 items-center gap-1.5 rounded-[6px] border px-2 text-[12px] font-medium",
                        STATUS_PILL_STYLE[analysis.statusMeta.tone]
                      )}
                    >
                      <analysis.statusMeta.icon className="h-3.5 w-3.5" aria-hidden="true" />
                      {analysis.statusMeta.label}
                    </span>
                  )}
                </div>

                <dl className="mt-4 space-y-2.5 text-[13px]">
                  {cur.isAutoGraded && cur.allOptions.length > 0 && analysis && (
                    <div className="flex items-center justify-between gap-3">
                      <dt className="font-normal text-[#64748B]">Selected</dt>
                      <dd className="flex flex-wrap items-center justify-end gap-1.5">
                        {analysis.selectedChips.length > 0 ? (
                          analysis.selectedChips.map((chip) => (
                            <span
                              key={chip.id}
                              className={cn(
                                "inline-flex h-6 min-w-[24px] items-center justify-center rounded-[5px] border px-1.5 text-[12px] font-medium tabular-nums",
                                chip.tone === "correct"
                                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                  : chip.tone === "incorrect"
                                  ? "border-red-200 bg-red-50 text-red-700"
                                  : "border-[#E5E7EB] bg-[#F8FAFC] text-[#142B49]"
                              )}
                            >
                              {chip.letter}
                            </span>
                          ))
                        ) : (
                          <span className="text-[12.5px] text-[#64748B]">None</span>
                        )}
                      </dd>
                    </div>
                  )}

                  {cur.isAutoGraded &&
                    cur.allOptions.length > 0 &&
                    analysis &&
                    cur.isCorrect !== true &&
                    analysis.expectedChips.length > 0 && (
                      <div className="flex items-center justify-between gap-3">
                        <dt className="font-normal text-[#64748B]">
                          Correct {analysis.expectedChips.length > 1 ? "options" : "option"}
                        </dt>
                        <dd className="flex flex-wrap items-center justify-end gap-1.5">
                          {analysis.expectedChips.map((chip) => (
                            <span
                              key={chip.id}
                              className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-[5px] border border-emerald-200 bg-emerald-50 px-1.5 text-[12px] font-medium tabular-nums text-emerald-700"
                            >
                              {chip.letter}
                            </span>
                          ))}
                        </dd>
                      </div>
                    )}

                  <div className="flex items-center justify-between gap-3">
                    <dt className="font-normal text-[#64748B]">Awarded marks</dt>
                    <dd className="font-medium tabular-nums text-[#142B49]">
                      {cur.awardedMarks == null ? "—" : cur.awardedMarks} / {cur.maxMarks}
                    </dd>
                  </div>
                </dl>

                {/* Answer Explanation below a single subtle divider */}
                <div className="mt-4 border-t border-[#F1F5F9] pt-4">
                  <h3 className="flex items-center gap-2 text-[15px] font-semibold text-[#142B49]">
                    <Lightbulb className="h-4 w-4 shrink-0 text-[#DE896A]" aria-hidden="true" />
                    Answer explanation
                  </h3>
                  {cur.explanation ? (
                    <div className="mt-2 whitespace-pre-wrap break-words text-[13.5px] font-normal leading-[1.7] text-[#475569]">
                      {cur.explanation}
                    </div>
                  ) : (
                    <p className="mt-2 text-[13px] font-normal leading-[1.6] text-[#64748B]">
                      No explanation was provided for this question.
                    </p>
                  )}
                </div>
              </aside>
            </div>
          </div>

          {/* Integrated Bottom Navigation */}
          <div className="flex items-center justify-between gap-3 border-t border-[#E5E7EB] bg-[#FCFCFD] px-5 py-2.5 sm:px-6">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onSelectQuestion(activeIndex - 1)}
              disabled={activeIndex <= 0}
              className="h-9 px-3.5 text-[13px] transition-[background-color,border-color,color,transform] duration-150 active:translate-y-[0.5px]"
            >
              <ChevronLeft className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
              Previous
            </Button>

            <span className="text-[13px] font-medium tabular-nums text-[#64748B]">
              Question {clampedIndex + 1} of {items.length}
            </span>

            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={() => onSelectQuestion(activeIndex + 1)}
              disabled={activeIndex >= items.length - 1}
              className="h-9 px-3.5 text-[13px] transition-[background-color,color,transform] duration-150 active:translate-y-[0.5px]"
            >
              Next question
              <ChevronRight className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </div>
        </section>
      )}

      {error && (
        <p
          ref={errorBannerRef}
          role="alert"
          className="rounded-[8px] border border-destructive/30 bg-destructive/5 px-4 py-2.5 text-[13px] text-destructive"
        >
          {error}
        </p>
      )}
      {saved && (
        <p
          role="status"
          className="rounded-[8px] border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[13px] font-medium text-emerald-700"
        >
          Evaluation published successfully.
        </p>
      )}
    </form>
  );
}

/**
 * Lightweight, restrained answer options list.
 * Preserves consistent option letters and white surfaces, communicating evaluation state via one subtle label.
 */
function RefinedOptionList({ item }: { item: ResolvedItem }) {
  const selected = new Set(item.selectedOptionIds);
  const known = item.allOptions.some((o) => typeof o.isCorrect === "boolean");
  const isMulti = item.type === "MULTI_SELECT";
  const matched = item.allOptions.filter((o) => selected.has(String(o.id))).length;

  return (
    <div>
      <h2 className="text-[15px] font-semibold text-[#142B49]">
        {isMulti ? "Options (select all that apply)" : "Options"}
      </h2>

      {!item.answered && (
        <p className="mt-2.5 flex items-center gap-2 rounded-[8px] border border-[#E5E7EB] bg-[#F8FAFC] px-3.5 py-2.5 text-[13px] text-[#64748B]">
          <MinusCircle className="h-4 w-4 shrink-0 text-[#94A3B8]" aria-hidden="true" />
          The trainee did not submit an answer.
        </p>
      )}

      {item.answered && matched === 0 && (
        <p className="mt-2 text-[12.5px] text-[#64748B]">
          The submitted selection no longer matches the current options.
        </p>
      )}

      <ul className="mt-3 space-y-2.5">
        {item.allOptions.map((opt, index) => {
          const picked = selected.has(String(opt.id));
          const right = known ? opt.isCorrect === true : picked && item.isCorrect === true;
          const wrong = picked && (known ? opt.isCorrect !== true : item.isCorrect === false);
          const state =
            picked && right
              ? "correct"
              : wrong
              ? "wrong"
              : picked
              ? "picked"
              : known && right
              ? "missed"
              : "plain";

          const containerClass =
            state === "correct"
              ? "border-emerald-300 bg-emerald-50/70"
              : state === "missed"
              ? "border-emerald-200 bg-emerald-50/35"
              : state === "wrong"
              ? "border-red-300 bg-red-50/65"
              : state === "picked"
              ? "border-[#CBD5E1] bg-[#F8FAFC]"
              : "border-[#E5E7EB] bg-white";

          const letterClass =
            state === "correct"
              ? "border-emerald-300 bg-emerald-100 text-emerald-800"
              : state === "missed"
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : state === "wrong"
              ? "border-red-300 bg-red-100 text-red-800"
              : state === "picked"
              ? "border-[#CBD5E1] bg-[#E2E8F0] text-[#142B49]"
              : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]";

          return (
            <li
              key={opt.id ? String(opt.id) : `opt-${index}`}
              className={cn(
                styles.optionCard,
                "flex items-start gap-3 rounded-[8px] border px-3.5 py-3",
                containerClass
              )}
            >
              <span
                className={cn(
                  "mt-px flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-[6px] border text-[12px] font-medium tabular-nums",
                  letterClass
                )}
                aria-hidden="true"
              >
                {letterOf(index)}
              </span>

              <div className="min-w-0 flex-1">
                <p className="whitespace-pre-wrap break-words text-[14px] font-normal leading-[1.55] text-[#142B49]">
                  {opt.optionText}
                </p>

                {state === "correct" && (
                  <p className="mt-1.5 inline-flex items-center gap-1.5 text-[12px] font-medium text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                    Correct · Selected
                  </p>
                )}

                {state === "missed" && (
                  <p className="mt-1.5 inline-flex items-center gap-1.5 text-[12px] font-medium text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                    Correct answer
                  </p>
                )}

                {state === "wrong" && (
                  <p className="mt-1.5 inline-flex items-center gap-1.5 text-[12px] font-medium text-red-700">
                    <XCircle className="h-3.5 w-3.5 shrink-0 text-red-600" aria-hidden="true" />
                    Incorrect · Selected
                  </p>
                )}

                {state === "picked" && (
                  <p className="mt-1.5 inline-flex items-center gap-1.5 text-[12px] font-medium text-[#475569]">
                    Selected
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function AutoGradedFallback({ item }: { item: ResolvedItem }) {
  return (
    <div className="space-y-3">
      <h2 className="text-[14px] font-semibold text-[#142B49]">Submitted answer</h2>
      {!item.answered ? (
        <div className="flex items-start gap-2.5 rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3.5 py-3 text-[13.5px] text-[#64748B]">
          <MinusCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#94A3B8]" aria-hidden="true" />
          <span>No answer was submitted.</span>
        </div>
      ) : item.resolvedSelected.length > 0 ? (
        <ul className="divide-y divide-[#F1F5F9]">
          {item.resolvedSelected.map((opt, idx) => (
            <li
              key={opt.id ? String(opt.id) : `sel-${idx}`}
              className="flex items-start gap-2.5 py-3 text-[14px] font-normal leading-[1.6] text-[#142B49] first:pt-1"
            >
              {item.isCorrect === false ? (
                <XCircle className="mt-[3px] h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
              ) : (
                <CheckCircle2
                  className={cn(
                    "mt-[3px] h-4 w-4 shrink-0",
                    item.isCorrect === true ? "text-emerald-600" : "text-[#64748B]"
                  )}
                  aria-hidden="true"
                />
              )}
              <span className="min-w-0 flex-1 whitespace-pre-wrap break-words">
                {opt.optionText}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex items-start gap-2.5 rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3.5 py-3 text-[13.5px] italic text-[#64748B]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#94A3B8]" aria-hidden="true" />
          <span>The submitted selection could not be matched to the current options.</span>
        </div>
      )}
    </div>
  );
}

function ManualAnswerView({ item }: { item: ResolvedItem }) {
  const awaiting = item.answered && item.awardedMarks == null;
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-[14px] font-semibold text-[#142B49]">Submitted answer</h2>
        {item.answerText ? (
          <div className="mt-2.5 rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-4 py-3 text-[14px] font-normal leading-[1.6] text-[#142B49]">
            <p className="whitespace-pre-wrap break-words">{item.answerText}</p>
            {awaiting && (
              <p className="mt-2 inline-flex items-center gap-1.5 text-[12px] font-medium text-amber-800">
                <HelpCircle className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                Awaiting evaluation
              </p>
            )}
          </div>
        ) : (
          <div className="mt-2.5 flex items-center gap-2 rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3.5 py-2.5 text-[13px] text-[#64748B]">
            <MinusCircle className="h-4 w-4 shrink-0 text-[#94A3B8]" aria-hidden="true" />
            No answer was submitted.
          </div>
        )}
      </div>

      {item.expectedAnswer && (
        <div>
          <h3 className="text-[14px] font-semibold text-[#142B49]">Reference answer</h3>
          <div className="mt-2 rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-4 py-3 text-[14px] font-normal leading-[1.6] text-[#142B49]">
            <p className="whitespace-pre-wrap break-words">{item.expectedAnswer}</p>
          </div>
        </div>
      )}
    </div>
  );
}
