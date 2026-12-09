"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, BarChart3, ClipboardCheck, Eye, ListChecks, Pencil, UserCheck, UserX, Users } from "lucide-react";
import { StatusBadge } from "@/components/data/StatusBadge";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { formatSubmittedAt } from "@/features/projects/format";
import { ReportKpiStrip } from "@/features/reports/ReportKpiStrip";
import { usePageView } from "@/hooks/usePageQuery";
import { usePublishCrumbTitle } from "@/lib/crumbTitles";
import { QUIZZES_PAGE, type QuizDetail } from "@/services/pages/quizzes";
import { useAppSelector } from "@/store/hooks";
import { QuizSubmissionsPanel } from "./QuizSubmissionsPanel";

const BACK = "/trainer/quizzes";
const num = (value: unknown): number | null => (value == null || value === "" || !Number.isFinite(Number(value)) ? null : Number(value));
const fmt = (value: unknown, suffix = ""): string => {
  const n = num(value);
  return n === null ? "—" : `${Math.round(n * 100) / 100}${suffix}`;
};

export default function QuizDetailPage({ quizId }: { quizId: string }) {
  const router = useRouter();
  const permissions = useAppSelector((state) => state.auth.user?.permissions ?? []);
  const canUpdate = permissions.includes("assessment:update");
  const view = usePageView<QuizDetail>(QUIZZES_PAGE, { view: "detail", id: quizId });
  const quiz = view.data;
  const notFound = view.errorStatus === 404 || view.errorStatus === 400;

  usePublishCrumbTitle(quizId, quiz?.title);

  const backLink = (
    <Link
      href={BACK}
      className="group inline-flex w-fit items-center gap-1.5 rounded-[6px] text-[13px] font-medium text-[#8C4438] transition-colors duration-150 hover:text-[#3F1C16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
    >
      <ArrowLeft className="h-4 w-4 transition-transform duration-150 group-hover:-translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:transform-none" aria-hidden="true" />
      Back to quizzes
    </Link>
  );

  if (!quiz && !view.error) {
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

  if (!quiz) {
    return (
      <div className="space-y-4">
        {backLink}
        <div role="alert" className="flex flex-col items-center gap-3 rounded-[8px] border border-[#E5E7EB] bg-white px-6 py-12 text-center">
          <p className="text-[15px] font-semibold text-[#142B49]">{notFound ? "Quiz not found" : "The quiz could not be loaded"}</p>
          <p className="max-w-md text-[13px] text-[#64748B]">
            {notFound ? "This quiz does not exist, or it is not for a batch you are assigned to." : view.error}
          </p>
          {!notFound && (
            <Button type="button" variant="outline" size="sm" onClick={() => view.reload()}>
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

  const eligible = num(quiz.eligibleCount);
  const attempted = num(quiz.attempted) ?? 0;
  const notAttempted = eligible !== null ? Math.max(eligible - attempted, 0) : null;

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
        loading={false}
        items={[
          { label: "Eligible", value: eligible ?? "—", icon: Users, iconClass: "text-[#3B82F6]" },
          { label: "Attempted", value: attempted, icon: UserCheck, iconClass: "text-[#10B981]" },
          { label: "Not attempted", value: notAttempted ?? "—", icon: UserX, iconClass: "text-[#F59E0B]" },
          { label: "Avg score", value: quiz.avgPercentage == null ? "—" : `${quiz.avgPercentage}%`, icon: BarChart3, iconClass: "text-[#DE896A]" },
        ]}
      />

      <section aria-labelledby="quiz-submissions-heading" className="space-y-3">
        <h2 id="quiz-submissions-heading" className="flex items-center gap-2 text-[15.5px] font-semibold text-[#142B49]">
          <ClipboardCheck className="h-4 w-4 text-[#DE896A]" aria-hidden="true" />
          Submissions
        </h2>
        <QuizSubmissionsPanel quizId={quiz.id} />
      </section>
    </div>
  );
}
