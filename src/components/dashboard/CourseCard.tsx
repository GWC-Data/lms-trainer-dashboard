import React from "react";
import Link from "next/link";
import { BookOpen, ArrowUpRight, Clock, Layers, Users, Building2 } from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { formatTime12 } from "@/components/ui/time-input";
import { formatDateOnly } from "@/lib/dateOnly";
import { cleanDisplayString, cn } from "@/lib/utils";
import type { DashboardCourse } from "@/services/pages/dashboard";

const nextSessionLabel = (course: DashboardCourse): string | null =>
  course.nextSessionDate
    ? [formatDateOnly(course.nextSessionDate), course.nextSessionTime ? formatTime12(course.nextSessionTime) : ""]
        .filter(Boolean)
        .join(" · ")
    : null;

interface CourseCardProps {
  courses: DashboardCourse[];
  showInstitutions?: boolean;
  className?: string;
}

export function CourseCard({ courses, showInstitutions = false, className }: CourseCardProps) {
  return (
    <Card
      className={cn(
        "flex h-full w-full min-w-0 max-w-full flex-col overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white shadow-none",
        className
      )}
    >
      <CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0 border-b border-[#E5E7EB] bg-[#F8FAFC] px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden="true"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] border border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]"
          >
            <BookOpen className="h-4 w-4 stroke-[1.75]" />
          </span>
          <div className="min-w-0">
            <CardTitle className="truncate text-[15px] font-semibold leading-5 text-[#142B49]">
              Courses
            </CardTitle>
            <p className="mt-0.5 truncate text-[12px] font-normal leading-4 text-[#64748B]">
              Assigned courses and active cohorts
            </p>
          </div>
        </div>
        <Link href="/trainer/courses" className="shrink-0">
          <Button
            variant="ghost"
            size="sm"
            className="group h-8 gap-1 rounded-[6px] px-2.5 text-[12px] font-medium text-[#8C4438] hover:bg-[#FDF3F0] hover:text-[#3F1C16] cursor-pointer"
          >
            <span>View all</span>
            <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
          </Button>
        </Link>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col gap-2.5 p-4">
        {courses.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center rounded-[8px] border border-dashed border-[#E2E8F0] bg-[#F8FAFC]/70 px-6 py-8 text-center">
            <span
              aria-hidden="true"
              className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-[8px] border border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]"
            >
              <BookOpen className="h-5 w-5 stroke-[1.75]" />
            </span>
            <p className="text-[14px] font-semibold text-[#142B49]">
              No assigned courses
            </p>
            <p className="mt-1 max-w-sm text-[12.5px] leading-[18px] text-[#64748B]">
              No courses are assigned for the selected institution context.
            </p>
          </div>
        ) : (
          courses.map((c) => {
            const name = cleanDisplayString(c.name);
            const nextSession = nextSessionLabel(c);
            const institutionNames = c.institutionNames.map(cleanDisplayString);
            return (
              <Link
                key={c.id}
                href={`/trainer/courses/${encodeURIComponent(c.id)}`}
                className="group flex w-full min-w-0 flex-col gap-2 rounded-[8px] border border-[#E5E7EB] bg-white px-3.5 py-3 transition-colors hover:border-[#DE896A]/55 hover:bg-[#FDF8F6]/40 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <p
                    className="truncate text-[14px] font-semibold leading-5 text-[#142B49] transition-colors group-hover:text-[#8C4438]"
                    title={name}
                  >
                    {name}
                  </p>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] font-normal leading-4 text-[#64748B] tabular-nums">
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 shrink-0 text-[#64748B]" aria-hidden="true" />
                      <span>{c.trainees} trainee{c.trainees === 1 ? "" : "s"}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Layers className="h-3.5 w-3.5 shrink-0 text-[#64748B]" aria-hidden="true" />
                      <span>{c.batches} batch{c.batches === 1 ? "" : "es"}</span>
                    </span>
                    {showInstitutions && institutionNames.length > 0 && (
                      <span className="inline-flex min-w-0 items-center gap-1.5 text-[#475569]">
                        <Building2 className="h-3.5 w-3.5 shrink-0 text-[#DE896A]" aria-hidden="true" />
                        <span className="truncate max-w-[240px]" title={institutionNames.join(", ")}>
                          {institutionNames.length === 1
                            ? institutionNames[0]
                            : `${institutionNames.length} institutions`}
                        </span>
                      </span>
                    )}
                  </div>
                </div>

                <div className="shrink-0 sm:pl-4 sm:text-right">
                  {nextSession ? (
                    <div className="inline-flex items-center gap-2 rounded-[6px] border border-[#F5D0C5] bg-[#FDF3F0] px-2.5 py-1 sm:flex-col sm:items-end sm:gap-0.5 sm:border-0 sm:bg-transparent sm:p-0">
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#8C4438]">
                        <Clock className="h-3 w-3 text-[#DE896A]" aria-hidden="true" />
                        <span>Next session</span>
                      </span>
                      <span
                        className="truncate text-[12.5px] font-medium text-[#142B49] max-w-[200px] tabular-nums"
                        title={nextSession}
                      >
                        {nextSession}
                      </span>
                    </div>
                  ) : (
                    <span className="inline-flex items-center rounded-[5px] border border-[#E5E7EB] bg-[#F8FAFC] px-2 py-0.5 text-[11.5px] font-medium text-[#64748B]">
                      No upcoming session
                    </span>
                  )}
                </div>
              </Link>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}
