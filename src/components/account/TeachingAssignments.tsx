"use client";

import { useState, type ComponentType } from "react";
import { BookOpen, Calendar, ChevronDown, Layers, Users } from "lucide-react";
import { StatusBadge } from "@/components/data/StatusBadge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatDateOnly } from "@/lib/dateOnly";
import { cn } from "@/lib/utils";
import type {
  HierarchyBatch,
  HierarchyBranch,
  HierarchyCourse,
} from "@/services/api/trainerHierarchyApi";
import styles from "./TeachingAssignments.module.css";

/** Shared 4-column track definition so every course group aligns identically on laptop & desktop. */
const TABLE_COLS =
  "md:grid-cols-[minmax(0,2.2fr)_minmax(120px,0.85fr)_minmax(180px,1.25fr)_minmax(110px,0.75fr)] md:items-center md:gap-4";

function BatchListRow({ batch, index }: { batch: HierarchyBatch; index: number }) {
  const start = formatDateOnly(batch.startDate) || batch.startDate;
  const end = formatDateOnly(batch.endDate) || batch.endDate;
  const dateRange = start && end ? `${start} – ${end}` : start || end || "—";

  return (
    <li
      style={{ animationDelay: `${Math.min(index, 8) * 25}ms` }}
      className={cn(
        styles.rowEnter,
        "grid grid-cols-1 gap-2 px-4 py-3 transition-colors duration-150 hover:bg-[#FAFAFA] sm:px-5",
        TABLE_COLS
      )}
    >
      {/* Mobile top bar: batch details + status */}
      <div className="flex items-start justify-between gap-3 md:contents">
        {/* 1. Batch details */}
        <div className="min-w-0">
          <p
            className="break-words text-[13.5px] font-medium leading-[1.45] text-[#142B49]"
            title={batch.name}
          >
            {batch.name}
          </p>
          <p
            className="mt-0.5 truncate text-[12px] font-normal leading-4 tabular-nums text-[#64748B]"
            title={batch.code}
          >
            {batch.code}
          </p>
        </div>

        {/* Mobile status */}
        <div className="shrink-0 md:hidden">
          <StatusBadge status={batch.status} showDot />
        </div>
      </div>

      {/* Mobile secondary row / Desktop columns 2 & 3 */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] font-normal leading-4 text-[#64748B] md:contents">
        {/* 2. Enrolled trainees */}
        <div className="inline-flex items-center gap-1.5 tabular-nums md:text-[13px] md:text-[#142B49]">
          <Users className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" aria-hidden="true" />
          <span>
            {batch.enrolled}
            <span className="md:hidden"> enrolled</span>
          </span>
        </div>

        {/* 3. Duration */}
        <div className="inline-flex items-center gap-1.5 tabular-nums md:text-[12.5px] md:text-[#64748B]">
          <Calendar className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" aria-hidden="true" />
          <span>{dateRange}</span>
        </div>
      </div>

      {/* 4. Desktop Status */}
      <div className="hidden md:flex md:justify-start">
        <StatusBadge status={batch.status} showDot />
      </div>
    </li>
  );
}

function CourseGroup({ course, index }: { course: HierarchyCourse; index: number }) {
  const [expanded, setExpanded] = useState(index === 0);
  const batchCount = course.batches.length;
  const panelId = `course-batches-${course.id}`;

  return (
    <section
      aria-label={course.name}
      className="overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white"
    >
      {/* Compact Course Header (always visible, toggles expand/collapse) */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        aria-controls={panelId}
        className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left transition-colors duration-150 hover:bg-[#FCFCFD] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#DE896A] sm:px-5"
      >
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] bg-[#FDF3F0] text-[#DE896A]">
            <BookOpen className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <h4
              className="break-words text-[14px] font-semibold leading-5 text-[#142B49]"
              title={course.name}
            >
              {course.name}
            </h4>
            {course.code && (
              <span className="text-[12px] font-normal leading-4 tabular-nums text-[#64748B]">
                {course.code}
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          <span className="inline-flex h-6 items-center rounded-[6px] bg-[#FDF3F0] px-2.5 text-[12px] font-medium tabular-nums text-[#8C4438]">
            {batchCount} {batchCount === 1 ? "batch" : "batches"}
          </span>
          <ChevronDown
            className={cn(
              "h-4 w-4 text-[#64748B] transition-transform duration-200 motion-reduce:transition-none",
              expanded && "rotate-180"
            )}
            aria-hidden="true"
          />
        </div>
      </button>

      {/* Smooth expandable batch table */}
      <div id={panelId} className={styles.accordionBody} data-expanded={expanded}>
        <div className={styles.accordionInner}>
          {batchCount > 0 ? (
            <div className="border-t border-[#E5E7EB]">
              {/* Column Headers (Desktop / Laptop) */}
              <div
                aria-hidden="true"
                className={cn(
                  "hidden border-b border-[#E5E7EB] bg-[#F8FAFC] px-4 py-2 text-[12px] font-medium leading-4 text-[#64748B] sm:px-5 md:grid",
                  TABLE_COLS
                )}
              >
                <span>Batch details</span>
                <span>Enrolled trainees</span>
                <span>Duration</span>
                <span>Status</span>
              </div>

              <ul className="divide-y divide-[#F1F5F9]">
                {course.batches.map((batch, batchIdx) => (
                  <BatchListRow key={batch.id} batch={batch} index={batchIdx} />
                ))}
              </ul>
            </div>
          ) : (
            <p className="border-t border-[#E5E7EB] px-4 py-4 text-[12.5px] text-[#64748B] sm:px-5">
              No batches assigned under this course.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

export function TeachingAssignments({ branch }: { branch: HierarchyBranch }) {
  const summary: Array<{
    label: string;
    value: number;
    icon: ComponentType<{ className?: string }>;
    hint?: string;
  }> = [
    { label: "Assigned courses", value: branch.totals.courses, icon: BookOpen },
    { label: "Assigned batches", value: branch.totals.batches, icon: Layers },
    {
      label: "Batch enrolments",
      value: branch.totals.trainees,
      icon: Users,
      hint: "Total enrolments across these batches. A trainee enrolled in two batches is counted in each; unique trainees are not available here.",
    },
  ];

  return (
    <section
      aria-labelledby="teaching-assignments-heading"
      className={cn(styles.sectionFade, "min-w-0 space-y-3")}
    >
      {/* Section Header */}
      <div className="min-w-0">
        <h3
          id="teaching-assignments-heading"
          className="text-[16px] font-semibold leading-[22px] text-[#142B49]"
        >
          Teaching assignments
        </h3>
        <p className="mt-0.5 text-[12px] font-normal leading-4 text-[#64748B]">
          {branch.institution.name}
        </p>
      </div>

      {/* Full-width compact academic summary strip */}
      <dl className="grid w-full grid-cols-1 divide-y divide-[#E5E7EB] rounded-[8px] border border-[#E5E7EB] bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {summary.map((item) => {
          const Icon = item.icon;
          const cell = (
            <div
              key={item.label}
              tabIndex={item.hint ? 0 : undefined}
              className="flex items-center gap-3 px-4 py-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#DE896A] sm:px-5"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] bg-[#FDF3F0] text-[#DE896A]">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <dd className="text-[19px] font-semibold leading-6 tabular-nums text-[#142B49]">
                  {item.value}
                </dd>
                <dt className="text-[12px] font-normal leading-4 text-[#64748B]">
                  {item.label}
                </dt>
              </div>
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

      {/* Course-grouped batch lists */}
      {branch.courses.length > 0 ? (
        <div className="space-y-3">
          {branch.courses.map((course, idx) => (
            <CourseGroup key={course.id} course={course} index={idx} />
          ))}
        </div>
      ) : (
        <p className="rounded-[8px] border border-[#E5E7EB] bg-white px-4 py-6 text-center text-[13px] text-[#64748B]">
          No teaching assignments recorded for this institution.
        </p>
      )}
    </section>
  );
}
