"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, BarChart3, ClipboardCheck, Eye, ListChecks, Pencil, UserCheck, UserX, Users } from "lucide-react";
import { StatusBadge } from "@/components/data/StatusBadge";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { formatSubmittedAt } from "@/features/projects/format";
import { ReportKpiStrip } from "@/features/reports/ReportKpiStrip";
import { getQuiz } from "./quizDetailApi";
import { parseApiError } from "@/lib/apiErrors";
import { usePublishCrumbTitle } from "@/lib/crumbTitles";
import type { QuizSubmissionSummary } from "@/services/api/assessmentOverviewApi";
import { useAppSelector } from "@/store/hooks";
import { QuizSubmissionsPanel } from "./QuizSubmissionsPanel";

const BACK = "/trainer/quizzes";
const num = (value: unknown): number | null => (value == null || value === "" || !Number.isFinite(Number(value)) ? null : Number(value));
const fmt = (value: unknown, suffix = ""): string => {
  const n = num(value);
  return n === null ? "—" : `${Math.round(n * 100) / 100}${suffix}`;
};

interface Quiz {
  id: string;
  title: string;
  status: string;
  institutionName: string | null;
  courseName: string | null;
  batchName: string | null;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  questionCount: number | null;
  eligibleCount: number | null;
  totalMarks: number | null;
  passingMarks: number | null;
  durationMinutes: number | null;
}

/**
 * /trainer/quizzes/[quizId]: header (title, status, institution · course · batch, Edit), the quiz's settings, KPIs
 * (Eligible, Attempted, Not attempted, Avg score) and this quiz's Submissions table (a row opens the attempt review).
 */
export default function QuizDetailPage({ quizId }: { quizId: string }) {
  const router = useRouter();
  const permissions = useAppSelector((state) => state.auth.user?.permissions ?? []);
  const canUpdate = permissions.includes("assessment:update");
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; notFound: boolean } | null>(null);
  const [tick, setTick] = useState(0);
  const [summary, setSummary] = useState<QuizSubmissionSummary | null>(null);

  usePublishCrumbTitle(quizId, quiz?.title);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    getQuiz(quizId, controller.signal)
      .then((row) => {
        if (controller.signal.aborted) return;
        setQuiz({
          id: String(row.id),
          title: String(row.title ?? "Quiz"),
          status: String(row.status ?? ""),
          institutionName: row.institutionName ? String(row.institutionName) : null,
          courseName: row.courseName ? String(row.courseName) : null,
          batchName: row.batchName ? String(row.batchName) : null,
          scheduledStart: row.scheduledStart ? String(row.scheduledStart) : null,
          scheduledEnd: row.scheduledEnd ? String(row.scheduledEnd) : null,
          questionCount: num(row.questionCount),
          eligibleCount: num(row.eligibleCount),
          totalMarks: num(row.totalMarks),
          passingMarks: num(row.passingMarks),
          durationMinutes: num(row.durationMinutes),
        });
      })
      .catch((cause) => {
        if (controller.signal.aborted) return;
        const status = (cause as { response?: { status?: number } })?.response?.status;
        setQuiz(null);
        setError({ message: parseApiError(cause, "The quiz could not be loaded.").message, notFound: status === 404 || status === 400 });
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [quizId, tick]);

  const backLink = (
    <Link
      href={BACK}
      className="group inline-flex w-fit items-center gap-1.5 rounded-[6px] text-[13px] font-medium text-[#8C4438] transition-colors duration-150 hover:text-[#3F1C16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
    >
      <ArrowLeft className="h-4 w-4 transition-transform duration-150 group-hover:-translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:transform-none" aria-hidden="true" />
      Back to quizzes
    </Link>
  );

  if (loading && !quiz) {
    return (
      <div className="space-y-4" role="status" aria-label="Loading quiz">
        {backLink}
        <Skeleton className="h-9 w-80 rounded-[6px]" />
        <Skeleton className="h-[92px] w-full rounded-[8px]" />
        <Skeleton className="h-[88px] w-full rounded-[8px]" />
        <Skeleton className="h-64 w-full rounded-[8px]" />
      </div>
    );
  }

  if (error || !quiz) {
    return (
      <div className="space-y-4">
        {backLink}
        <div role="alert" className="flex flex-col items-center gap-3 rounded-[8px] border border-[#E5E7EB] bg-white px-6 py-12 text-center">
          <p className="text-[15px] font-semibold text-[#142B49]">{error?.notFound ? "Quiz not found" : "The quiz could not be loaded"}</p>
          <p className="max-w-md text-[13px] text-[#64748B]">
            {error?.notFound ? "This quiz does not exist, or it is not for a batch you are assigned to." : error?.message}
          </p>
          {!error?.notFound && (
            <Button type="button" variant="outline" size="sm" onClick={() => setTick((n) => n + 1)}>
              Try again
            </Button>
          )}
        </div>
      </div>
    );
  }

  const where = [quiz.institutionName, quiz.courseName, quiz.batchName].filter(Boolean).join(" · ");
  const editHref = `/trainer/quizzes/${encodeURIComponent(quiz.id)}/edit`;
  const windowText =
    quiz.scheduledStart && quiz.scheduledEnd
      ? `${formatSubmittedAt(quiz.scheduledStart)} – ${formatSubmittedAt(quiz.scheduledEnd)}`
      : quiz.scheduledStart
        ? `From ${formatSubmittedAt(quiz.scheduledStart)}`
        : quiz.scheduledEnd
          ? `Until ${formatSubmittedAt(quiz.scheduledEnd)}`
          : "Always available";

  const info: Array<{ label: string; value: string }> = [
    { label: "Availability", value: windowText },
    { label: "Questions", value: fmt(quiz.questionCount) },
    { label: "Total marks", value: fmt(quiz.totalMarks) },
    { label: "Passing marks", value: fmt(quiz.passingMarks) },
    { label: "Duration", value: quiz.durationMinutes ? `${quiz.durationMinutes} min` : "No time limit" },
  ];

  const eligible = quiz.eligibleCount;
  const attempted = summary?.trainees ?? null;
  const notAttempted = eligible !== null && attempted !== null ? Math.max(eligible - attempted, 0) : null;

  return (
    <div className="flex min-w-0 flex-col gap-4 pb-4">
      <div className="flex flex-col gap-1.5">
        {backLink}
        <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="min-w-0 break-words text-[20px] font-semibold leading-[26px] tracking-[-0.015em] text-[#142B49] sm:text-[22px] sm:leading-[28px]">{quiz.title}</h1>
              <StatusBadge status={quiz.status} />
            </div>
            {where && <p className="mt-0.5 break-words text-[12.5px] leading-4 text-[#64748B]">{where}</p>}
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {canUpdate && (
              <Button type="button" variant="outline" size="sm" className="h-8 gap-1.5 px-2.5" onClick={() => router.push(editHref)}>
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                Edit
              </Button>
            )}
            <Button type="button" variant="outline" size="sm" className="h-8 gap-1.5 px-2.5" onClick={() => router.push(editHref)}>
              <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
              Manage questions
            </Button>
            <Button type="button" variant="outline" size="sm" className="h-8 gap-1.5 px-2.5" onClick={() => router.push(editHref)}>
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              View quiz
            </Button>
          </div>
        </header>
      </div>

      <section aria-label="Quiz details" className="rounded-[8px] border border-[#E5E7EB] bg-white p-4 sm:p-5">
        <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-5">
          {info.map((item) => (
            <div key={item.label} className="min-w-0">
              <dt className="text-[11.5px] font-normal leading-4 text-[#64748B]">{item.label}</dt>
              <dd className="mt-0.5 break-words text-[13px] font-medium leading-[18px] text-[#142B49]">{item.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <ReportKpiStrip
        className="sm:gap-4"
        loading={attempted === null}
        items={[
          { label: "Eligible", value: eligible ?? "—", icon: Users, iconClass: "text-[#3B82F6]" },
          { label: "Attempted", value: attempted ?? 0, icon: UserCheck, iconClass: "text-[#10B981]" },
          { label: "Not attempted", value: notAttempted ?? "—", icon: UserX, iconClass: "text-[#F59E0B]" },
          { label: "Avg score", value: summary?.avgPercentage == null ? "—" : `${summary.avgPercentage}%`, icon: BarChart3, iconClass: "text-[#DE896A]" },
        ]}
      />

      <section aria-labelledby="quiz-submissions-heading" className="space-y-3">
        <h2 id="quiz-submissions-heading" className="flex items-center gap-2 text-[15.5px] font-semibold text-[#142B49]">
          <ClipboardCheck className="h-4 w-4 text-[#DE896A]" aria-hidden="true" />
          Submissions
        </h2>
        <QuizSubmissionsPanel quizId={quiz.id} onSummary={setSummary} />
      </section>
    </div>
  );
}
