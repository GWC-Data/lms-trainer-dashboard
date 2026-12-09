"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, BarChart3, Building2, Calendar, CheckCircle2, ClipboardCheck, Clock, Eye, FileText, HelpCircle, Layers, ListChecks, Pencil, Target, Trophy, UserX, Users, type LucideIcon } from "lucide-react";
import { StatusBadge } from "@/components/data/StatusBadge";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { formatSubmittedAt } from "@/features/projects/format";
import { usePageView } from "@/hooks/usePageQuery";
import { usePublishCrumbTitle } from "@/lib/crumbTitles";
import { cn } from "@/lib/utils";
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
      className="group inline-flex w-fit items-center gap-1.5 rounded-[6px] text-[12.5px] font-medium text-[#8C4438] transition-colors duration-150 hover:text-[#3F1C16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
    >
      <ArrowLeft className="h-3.5 w-3.5 transition-transform duration-150 group-hover:-translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:transform-none" aria-hidden="true" />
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

  const editHref = `/trainer/quizzes/${encodeURIComponent(quiz.id)}/edit`;
  const windowText =
    quiz.scheduledStart && quiz.scheduledEnd
      ? `${formatSubmittedAt(quiz.scheduledStart)} – ${formatSubmittedAt(quiz.scheduledEnd)}`
      : quiz.scheduledStart
        ? `From ${formatSubmittedAt(quiz.scheduledStart)}`
        : quiz.scheduledEnd
          ? `Until ${formatSubmittedAt(quiz.scheduledEnd)}`
          : "Always available";

  const info: Array<{ label: string; value: string; icon: LucideIcon; wide?: boolean }> = [
    { label: "Availability", value: windowText, icon: Calendar, wide: true },
    { label: "Questions", value: fmt(quiz.questionCount), icon: HelpCircle },
    { label: "Total marks", value: fmt(quiz.totalMarks), icon: Trophy },
    { label: "Passing marks", value: fmt(quiz.passingMarks), icon: Target },
    { label: "Duration", value: quiz.durationMinutes ? `${quiz.durationMinutes} min` : "No time limit", icon: Clock },
  ];

  const eligible = num(quiz.eligibleCount);
  const attempted = num(quiz.attempted) ?? 0;
  const notAttempted = eligible !== null ? Math.max(eligible - attempted, 0) : null;

  const meta: Array<{ icon: LucideIcon; text: string }> = [
    quiz.institutionName ? { icon: Building2, text: quiz.institutionName } : null,
    quiz.courseName ? { icon: Layers, text: quiz.courseName } : null,
    quiz.batchName ? { icon: Users, text: quiz.batchName } : null,
  ].filter((item): item is { icon: LucideIcon; text: string } => item !== null);

  const stats: Array<{ label: string; value: string | number; icon: LucideIcon; card: string; box: string }> = [
    { label: "Eligible", value: eligible ?? "—", icon: Users, card: "border-[#DCEAFE] bg-[#F5F9FF]", box: "bg-[#E3EFFF] text-[#3B82F6]" },
    { label: "Attempted", value: attempted, icon: CheckCircle2, card: "border-[#D3EFDF] bg-[#F3FBF7]", box: "bg-[#DDF5E8] text-[#10B981]" },
    { label: "Not attempted", value: notAttempted ?? "—", icon: UserX, card: "border-[#FBE2D5] bg-[#FFF8F4]", box: "bg-[#FDE8DC] text-[#F97316]" },
    { label: "Avg. score", value: quiz.avgPercentage == null ? "—" : `${quiz.avgPercentage}%`, icon: BarChart3, card: "border-[#E8DEFA] bg-[#FAF7FF]", box: "bg-[#F0E8FD] text-[#8B5CF6]" },
  ];

  const published = quiz.status.toUpperCase() === "PUBLISHED";
  const actionBtn = "h-8 gap-1.5 rounded-[6px] px-3 text-[12.5px] font-medium";

  return (
    <div className="flex min-w-0 flex-col gap-4 pb-4">
      <div className="flex flex-col gap-2">
        {backLink}
        <header className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="min-w-0 break-words text-[20px] font-semibold leading-[26px] tracking-[-0.015em] text-[#142B49] sm:text-[22px] sm:leading-[28px]">{quiz.title}</h1>
              {published ? (
                <span className="inline-flex h-6 items-center gap-1 rounded-[6px] border border-emerald-200 bg-emerald-50 px-2 text-[12px] font-medium text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5 fill-emerald-600 text-white" aria-hidden="true" />
                  Published
                </span>
              ) : (
                <StatusBadge status={quiz.status} />
              )}
            </div>
            {meta.length > 0 && (
              <div className="mt-1.5 overflow-hidden">
                <ul className="-ml-4 flex flex-wrap gap-y-1 text-[12.5px] text-[#64748B]">
                  {meta.map(({ icon: Icon, text }) => (
                    <li key={text} className="relative flex min-w-0 items-center gap-1.5 pl-4 before:absolute before:bottom-0.5 before:left-0 before:top-0.5 before:w-px before:bg-[#CBD5E1]">
                      <Icon className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" aria-hidden="true" />
                      <span className="min-w-0 break-words pr-3">{text}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button type="button" variant="outline" className={actionBtn} onClick={() => router.push(editHref)}>
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              View quiz
            </Button>
            {canUpdate && (
              <Button type="button" variant="outline" className={actionBtn} onClick={() => router.push(editHref)}>
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                Edit
              </Button>
            )}
            <Button type="button" className={actionBtn} onClick={() => router.push(editHref)}>
              <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
              Manage questions
            </Button>
          </div>
        </header>
      </div>

      <section aria-labelledby="quiz-details-heading" className="rounded-[8px] border border-[#E5E7EB] bg-white shadow-sm">
        <h2 id="quiz-details-heading" className="flex items-center gap-2 border-b border-[#EEF0F3] px-4 py-2.5 text-[14px] font-semibold text-[#142B49]">
          <ClipboardCheck className="h-4 w-4 text-[#DE896A]" aria-hidden="true" />
          Quiz details
        </h2>
        <dl className="grid grid-cols-1 gap-3.5 p-3.5 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-[minmax(0,2.3fr)_repeat(4,minmax(0,1fr))] xl:gap-0">
          {info.map((item, index) => {
            const Icon = item.icon;
            return (
              <div key={item.label} className={cn("flex min-w-0 items-start gap-2.5", index > 0 && "xl:border-l xl:border-[#EEF0F3]", index > 0 && "xl:pl-4", index < info.length - 1 && "xl:pr-4")}>
                <Icon className="mt-0.5 h-4 w-4 shrink-0 stroke-[1.6] text-[#94A3B8]" aria-hidden="true" />
                <div className="min-w-0">
                  <dt className="text-[11.5px] font-normal leading-4 text-[#64748B]">{item.label}</dt>
                  <dd className={cn("mt-0.5 break-words text-[13px] font-semibold leading-[18px] text-[#142B49]", item.wide && "2xl:whitespace-nowrap")}>{item.value}</dd>
                </div>
              </div>
            );
          })}
        </dl>
      </section>

      <section aria-labelledby="quiz-participation-heading" className="flex flex-col gap-3">
        <h2 id="quiz-participation-heading" className="flex items-center gap-2 text-[15.5px] font-semibold leading-6 text-[#142B49]">
          <BarChart3 className="h-4 w-4 text-[#DE896A]" aria-hidden="true" />
          Participation overview
        </h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
          {stats.map(({ label, value, icon: Icon, card, box }) => (
            <div key={label} className={cn("flex min-w-0 items-center gap-3 rounded-[8px] border p-3.5", card)}>
              <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px]", box)} aria-hidden="true">
                <Icon className="h-5 w-5 stroke-[1.7]" />
              </span>
              <div className="min-w-0">
                <p className="text-[12.5px] leading-4 text-[#64748B]">{label}</p>
                <p className="mt-0.5 text-[22px] font-semibold leading-7 tabular-nums text-[#142B49]">{value}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="quiz-submissions-heading" className="flex flex-col gap-3">
        <h2 id="quiz-submissions-heading" className="flex items-center gap-2 text-[15.5px] font-semibold leading-6 text-[#142B49]">
          <FileText className="h-4 w-4 text-[#DE896A]" aria-hidden="true" />
          Submissions
          <span className="rounded-full bg-[#FDF3F0] px-2 py-0.5 text-[12px] font-semibold leading-4 text-[#8C4438] tabular-nums">{num(quiz.submissionCount) ?? 0}</span>
        </h2>
        <QuizSubmissionsPanel quizId={quiz.id} />
      </section>
    </div>
  );
}
