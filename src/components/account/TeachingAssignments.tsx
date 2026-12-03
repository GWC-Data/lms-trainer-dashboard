"use client";

import type { ComponentType } from "react";
import { BookOpen, Calendar, Layers, Users } from "lucide-react";
import { StatusBadge } from "@/components/data/StatusBadge";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatDateOnly } from "@/lib/dateOnly";
import { cn } from "@/lib/utils";
import type { HierarchyBranch } from "@/services/api/trainerHierarchyApi";
import styles from "./TeachingAssignments.module.css";

interface SummaryMetric {
  label: string;
  value: number;
  icon: ComponentType<{ className?: string }>;
  hint?: string;
}

export function TeachingAssignments({ branch }: { branch: HierarchyBranch }) {
  const summary: SummaryMetric[] = [
    { label: "Assigned courses", value: branch.totals.courses, icon: BookOpen },
    { label: "Assigned batches", value: branch.totals.batches, icon: Layers },
    {
      label: "Batch enrolments",
      value: branch.totals.trainees,
      icon: Users,
      hint: "Total enrolments across these batches. A trainee enrolled in multiple batches is counted once per batch.",
    },
  ];

  const defaultOpenCourses = branch.courses[0]?.id ? [branch.courses[0].id] : [];

  return (
    <section
      aria-labelledby="teaching-assignments-heading"
      className={cn(styles.sectionFade, "min-w-0 space-y-3.5")}
    >
      <div className="min-w-0">
        <h3
          id="teaching-assignments-heading"
          className="text-[16px] font-semibold leading-[22px] text-[#142B49]"
        >
          Teaching assignments
        </h3>
        <p className="mt-0.5 text-[12.5px] leading-[18px] text-[#64748B]">
          Courses and batches currently assigned under the selected institution.
        </p>
      </div>

      {/* Compact horizontal statistics strip */}
      <dl className="grid w-full grid-cols-1 divide-y divide-[#E5E7EB] rounded-[8px] border border-[#E5E7EB] bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {summary.map((item) => {
          const Icon = item.icon;
          const cell = (
            <div
              key={item.label}
              tabIndex={item.hint ? 0 : undefined}
              className="flex items-center justify-between gap-3 px-4 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#DE896A]"
            >
              <div className="min-w-0">
                <dt className="text-[12px] font-medium leading-4 text-[#64748B]">
                  {item.label}
                </dt>
                <dd className="mt-1 text-[20px] font-semibold leading-6 tabular-nums text-[#142B49]">
                  {item.value}
                </dd>
              </div>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] bg-[#FDF3F0] text-[#DE896A]">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
          );

          return item.hint ? (
            <Tooltip key={item.label}>
              <TooltipTrigger asChild>{cell}</TooltipTrigger>
              <TooltipContent className="max-w-[260px]">{item.hint}</TooltipContent>
            </Tooltip>
          ) : (
            cell
          );
        })}
      </dl>

      {/* Course accordion + batch tables */}
      {branch.courses.length > 0 ? (
        <Accordion
          type="multiple"
          defaultValue={defaultOpenCourses}
          className="space-y-2.5"
        >
          {branch.courses.map((course) => {
            const batchCount = course.batches.length;
            return (
              <AccordionItem
                key={course.id}
                value={course.id}
                className="overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white last:border-b"
              >
                <AccordionTrigger className="rounded-none px-4 py-3 hover:bg-[#FCFCFD] hover:text-[#142B49]">
                  <span className="flex min-w-0 items-center justify-between gap-3 pr-2">
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] bg-[#FDF3F0] text-[#DE896A]">
                        <BookOpen className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="break-words text-[14px] font-semibold leading-5 text-[#142B49]">
                        {course.name}
                      </span>
                    </span>
                    <span className="shrink-0 text-[12px] font-medium tabular-nums text-[#64748B]">
                      {batchCount} {batchCount === 1 ? "batch" : "batches"}
                    </span>
                  </span>
                </AccordionTrigger>

                <AccordionContent className="border-t border-[#E5E7EB] pb-0 pt-0">
                  {batchCount > 0 ? (
                    <Table>
                      <TableHeader>
                        <TableRow className="hover:bg-[#F8FAFC]">
                          <TableHead className="w-[38%]">Batch</TableHead>
                          <TableHead className="w-[16%]">Enrolled</TableHead>
                          <TableHead className="w-[28%]">Duration</TableHead>
                          <TableHead className="w-[18%]">Status</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {course.batches.map((batch) => {
                          const start = formatDateOnly(batch.startDate) || batch.startDate;
                          const end = formatDateOnly(batch.endDate) || batch.endDate;
                          const dateRange =
                            start && end ? `${start} – ${end}` : start || end || "—";

                          return (
                            <TableRow key={batch.id}>
                              <TableCell className="font-medium text-[#142B49]">
                                {batch.name}
                              </TableCell>
                              <TableCell className="tabular-nums text-[#142B49]">
                                <span className="inline-flex items-center gap-1.5">
                                  <Users className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" aria-hidden="true" />
                                  <span>{batch.enrolled}</span>
                                </span>
                              </TableCell>
                              <TableCell className="whitespace-nowrap tabular-nums text-[#64748B]">
                                <span className="inline-flex items-center gap-1.5">
                                  <Calendar className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" aria-hidden="true" />
                                  <span>{dateRange}</span>
                                </span>
                              </TableCell>
                              <TableCell>
                                <StatusBadge status={batch.status} showDot />
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  ) : (
                    <p className="px-4 py-4 text-[12.5px] text-[#64748B]">
                      No batches assigned under this course.
                    </p>
                  )}
                </AccordionContent>
              </AccordionItem>
            );
          })}
        </Accordion>
      ) : (
        <p className="rounded-[8px] border border-[#E5E7EB] bg-white px-4 py-6 text-center text-[13px] text-[#64748B]">
          No teaching assignments recorded for this institution.
        </p>
      )}
    </section>
  );
}
