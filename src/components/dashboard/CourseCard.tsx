import React from "react";
import Link from "next/link";
import { BookOpen, ArrowUpRight, Clock, Users } from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { DashboardCourse } from "@/services/types/trainerDashboard.types";

interface CourseCardProps {
  courses: DashboardCourse[];
  className?: string;
}

export function CourseCard({ courses, className }: CourseCardProps) {
  return (
    <Card
      className={cn(
        "h-full w-full min-w-0 max-w-full rounded-[8px] border border-[#E5E7EB] bg-white shadow-none overflow-hidden flex flex-col",
        className
      )}
    >
      <CardHeader className="flex min-h-[44px] flex-row items-center justify-between space-y-0 border-b border-[#E5E7EB] bg-[#FDF3F0] px-3.5 py-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] bg-[#FDF3F0] text-[#DE896A]">
            <BookOpen className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <CardTitle className="truncate text-[14.5px] font-semibold leading-5 text-[#142B49]">
              Courses
            </CardTitle>
            <p className="truncate text-[11.5px] font-normal leading-4 text-[#64748B]">
              Assigned courses across delivery modes
            </p>
          </div>
        </div>
        <Link href="/trainer/courses" className="shrink-0 ml-2">
          <Button
            variant="ghost"
            size="sm"
            className="group h-7 px-2 text-[12px] font-medium text-[#8C4438] hover:bg-[#FDF3F0] hover:text-[#A52D12] gap-1 cursor-pointer"
          >
            <span>View all</span>
            <ArrowUpRight className="h-3 w-3 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
          </Button>
        </Link>
      </CardHeader>

      <CardContent className="space-y-2 p-3">
        {courses.length === 0 ? (
          <div className="rounded-[8px] border border-dashed border-[#E5E7EB] bg-white p-4 text-center">
            <BookOpen className="mx-auto mb-1.5 h-6 w-6 text-[#DE896A]" aria-hidden="true" />
            <p className="text-[13px] font-medium text-[#142B49]">
              No assigned courses found
            </p>
            <p className="text-[12px] text-[#64748B] mt-0.5">
              You currently do not have courses assigned to your profile.
            </p>
          </div>
        ) : (
          courses.map((c, idx) => {
            const hasUpcoming = Boolean(c.nextSession && c.nextSession !== "No upcoming session");
            return (
              <Link
                key={`${c.id || "course"}-${idx}`}
                href={c.id ? `/trainer/courses/${encodeURIComponent(String(c.id))}` : "/trainer/courses"}
                className="group flex w-full min-w-0 flex-col gap-1.5 rounded-[8px] border border-[#E5E7EB] bg-white px-3 py-2.5 transition-colors hover:border-[#DE896A]/45 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <p
                    className="truncate text-[13.5px] font-medium leading-[18px] text-[#142B49] group-hover:text-[#DE896A] transition-colors"
                    title={c.name}
                  >
                    {c.name}
                  </p>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] font-normal leading-4 text-[#64748B] tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3 w-3 shrink-0 text-[#64748B]" aria-hidden="true" />
                      <span>{c.trainees} trainee{c.trainees === 1 ? "" : "s"}</span>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{c.batches} batch{c.batches === 1 ? "" : "es"}</span>
                    <span aria-hidden="true">·</span>
                    <span>{c.domains ?? 0} domain{(c.domains ?? 0) === 1 ? "" : "s"}</span>
                    {c.hours ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{c.hours} hrs</span>
                      </>
                    ) : null}
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-[#8C4438]">
                      {c.avgProgress}% avg progress
                    </span>
                  </div>
                </div>

                <div className="shrink-0 sm:pl-4 sm:text-right">
                  {hasUpcoming ? (
                    <div className="flex items-center gap-2 sm:flex-col sm:items-end sm:gap-0.5">
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#64748B]">
                        <Clock className="h-3 w-3 text-[#DE896A]" aria-hidden="true" />
                        <span>Next session</span>
                      </span>
                      <span
                        className="truncate text-[12px] font-medium text-[#142B49] max-w-[200px]"
                        title={c.nextSession ?? undefined}
                      >
                        {c.nextSession}
                      </span>
                    </div>
                  ) : (
                    <span className="text-[11.5px] font-normal text-[#64748B]">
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
