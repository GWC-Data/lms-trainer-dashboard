"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  Award,
  BookOpen,
  ChevronDown,
  FileCheck2,
  Layers,
  UserCheck,
} from "lucide-react";
import { deduplicatedGet } from "@/services/api/apiClient";
import { parseApiError } from "@/lib/apiErrors";
import { usePublishCrumbTitle } from "@/lib/crumbTitles";
import { formatDateOnly } from "@/lib/dateOnly";
import { cn } from "@/lib/utils";
import { Avatar, getInitials } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StatusBadge, humanize } from "@/components/data/StatusBadge";
import { formatPercent } from "@/features/detail/columns";
import RelatedList from "@/features/detail/RelatedList";
import type { Envelope } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { useAppSelector } from "@/store/hooks";
import { traineeName } from "./TraineesPage";

interface TraineeBatchEnrolment {
  batchId: string;
  batchName: string;
  courseId?: string;
  courseName?: string;
  status?: string;
}

interface CourseEnrolmentGroup {
  key: string;
  courseName: string;
  batches: TraineeBatchEnrolment[];
}

const FieldItem = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="min-w-0">
    <dt className="text-[12px] font-medium leading-4 text-[#64748B]">{label}</dt>
    <dd className="mt-1 break-words text-[13.5px] font-medium leading-5 text-[#142B49]">
      {children}
    </dd>
  </div>
);

const missingOr = (value: unknown): ReactNode =>
  value == null || value === "" ? (
    <span aria-label="Not provided" className="font-normal text-[#94A3B8]">
      —
    </span>
  ) : (
    String(value)
  );

const formatMarkValue = (value: unknown): string | null => {
  if (value == null || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(1)));
};

const formatMarksDisplay = (obtainedRaw: unknown, totalRaw: unknown): string => {
  const obtained = formatMarkValue(obtainedRaw);
  if (obtained == null) return "—";
  const total = formatMarkValue(totalRaw);
  return total != null ? `${obtained} / ${total}` : obtained;
};

/**
 * Trainee profile (/trainer/trainees/[id]).
 * Fetches GET /trainees/:id (scoped to the trainer's batches) and displays identity summary,
 * compact academic KPIs, independent-height profile/enrolment cards, and Attendance / Quizzes / Certificates tabs.
 */
export default function TraineeProfile({ id }: { id: string }) {
  const permissions = useAppSelector((state) => state.auth.user?.permissions ?? []);
  const [row, setRow] = useState<Row | null>(null);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  const [showMoreDetails, setShowMoreDetails] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setRow(null);
    setError("");
    setShowMoreDetails(false);
    deduplicatedGet<Envelope<Row>>(`/trainees/${encodeURIComponent(id)}`)
      .then((envelope) => {
        if (!cancelled) setRow(envelope.data);
      })
      .catch((cause) => {
        if (!cancelled) setError(parseApiError(cause, "Unable to load this trainee.").message);
      });
    return () => {
      cancelled = true;
    };
  }, [id, tick]);

  usePublishCrumbTitle(id, row ? traineeName(row) : undefined);

  const batches = useMemo(
    () =>
      Array.isArray(row?.assignedBatches)
        ? (row.assignedBatches as TraineeBatchEnrolment[])
        : [],
    [row?.assignedBatches]
  );

  // Group enrolments under the same course while preserving every batch record individually.
  const courseGroups = useMemo<CourseEnrolmentGroup[]>(() => {
    const groups = new Map<string, CourseEnrolmentGroup>();
    for (const batch of batches) {
      const courseTitle = batch.courseName?.trim() || "";
      const key = batch.courseId
        ? String(batch.courseId)
        : courseTitle
          ? `name:${courseTitle}`
          : `batch:${batch.batchId}`;
      const existing = groups.get(key);
      if (existing) {
        existing.batches.push(batch);
      } else {
        groups.set(key, {
          key,
          courseName: courseTitle || batch.batchName,
          batches: [batch],
        });
      }
    }
    return Array.from(groups.values());
  }, [batches]);

  const backLink = (
    <Link
      href="/trainer/trainees"
      className="group inline-flex min-h-8 items-center gap-1.5 rounded-[6px] py-0.5 text-[13px] font-medium text-[#8C4438] transition-colors duration-150 hover:text-[#3F1C16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
    >
      <ArrowLeft
        className="h-4 w-4 transition-transform duration-150 group-hover:-translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:transform-none"
        aria-hidden="true"
      />
      <span>Back to trainees</span>
    </Link>
  );

  if (error) {
    return (
      <div className="space-y-4">
        {backLink}
        <div
          role="alert"
          className="flex flex-col items-start gap-3 rounded-[8px] border border-[#E5E7EB] bg-white p-5"
        >
          <p className="text-[13.5px] text-destructive">{error}</p>
          <Button variant="outline" size="sm" onClick={() => setTick((v) => v + 1)}>
            Try again
          </Button>
        </div>
      </div>
    );
  }

  if (!row) {
    return (
      <div className="space-y-4" role="status" aria-label="Loading trainee profile">
        {backLink}
        <div className="rounded-[8px] border border-[#E5E7EB] bg-white p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <Skeleton className="h-11 w-11 shrink-0 rounded-full" />
              <div className="space-y-1.5">
                <Skeleton className="h-6 w-52 rounded-[6px]" />
                <Skeleton className="h-4 w-44 rounded-[6px]" />
              </div>
            </div>
            <Skeleton className="h-[22px] w-16 rounded-[6px]" />
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[#F1F5F9] pt-4 sm:grid-cols-3">
            <Skeleton className="h-12 w-full rounded-[6px]" />
            <Skeleton className="h-12 w-full rounded-[6px]" />
            <Skeleton className="h-12 w-full rounded-[6px]" />
          </div>
        </div>

        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[55fr_45fr]">
          <Skeleton className="h-44 w-full rounded-[8px]" />
          <Skeleton className="h-32 w-full rounded-[8px]" />
        </div>

        <Skeleton className="h-52 w-full rounded-[8px]" />
      </div>
    );
  }

  const fullName = traineeName(row);
  const isEmployee = row.traineeType === "EMPLOYEE";
  const photoSrc =
    typeof row.profilePhotoPath === "string" && row.profilePhotoPath.trim()
      ? row.profilePhotoPath.trim()
      : undefined;

  // Nothing recorded (no records, or only excused ones) is "No data" - not a real 0%.
  const noAttendanceData = row.attendanceRecordedCount != null && Number(row.attendanceRecordedCount) === 0;
  const attendanceValue = noAttendanceData ? "—" : formatPercent(row.attendancePct) || "—";
  const progressValue = formatPercent(row.overallProgressPct) || "—";
  const activeEnrolmentsValue =
    row.activeEnrollmentCount != null && row.activeEnrollmentCount !== ""
      ? String(Number(row.activeEnrollmentCount))
      : "—";

  const headerMetaItems: { label: string; value: ReactNode }[] = [
    { label: "Reg. no.", value: missingOr(row.registrationNumber) },
    ...(!isEmployee ? [{ label: "Roll no.", value: missingOr(row.rollNumber) }] : []),
  ];

  const additionalFields: { label: string; value: ReactNode; hasValue: boolean }[] = [
    {
      label: "Date of birth",
      value: row.dateOfBirth ? formatDateOnly(row.dateOfBirth) : missingOr(null),
      hasValue: Boolean(row.dateOfBirth),
    },
    {
      label: "Gender",
      value: row.gender ? humanize(String(row.gender)) : missingOr(null),
      hasValue: Boolean(row.gender),
    },
    ...(isEmployee
      ? [
          {
            label: "Employer",
            value: missingOr(row.employerName),
            hasValue: row.employerName != null && row.employerName !== "",
          },
          {
            label: "Employee code",
            value: missingOr(row.employeeCode),
            hasValue: row.employeeCode != null && row.employeeCode !== "",
          },
        ]
      : [
          {
            label: "Year of study",
            value: missingOr(row.yearOfStudy),
            hasValue: row.yearOfStudy != null && row.yearOfStudy !== "",
          },
        ]),
    {
      label: "Qualification",
      value: missingOr(row.qualification),
      hasValue: row.qualification != null && row.qualification !== "",
    },
  ];

  const populatedAdditionalCount = additionalFields.filter((f) => f.hasValue).length;

  const tabDefault = permissions.includes("attendance:read")
    ? "attendance"
    : permissions.includes("assessment:read")
      ? "quizzes"
      : "certificates";
  const hasTabs =
    permissions.includes("attendance:read") ||
    permissions.includes("assessment:read") ||
    permissions.includes("certificate:read");

  return (
    <div className="space-y-4 pb-4">
      <div className="-mt-0.5">{backLink}</div>

      {/* 1. Identity Header + Three-Column Horizontal KPI Strip */}
      <section
        aria-label="Trainee profile summary"
        className="session-card-enter rounded-[8px] border border-[#E5E7EB] bg-white p-5"
        style={{ animationDelay: "0ms" }}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 flex-1 items-center gap-3.5">
            <Avatar
              initials={getInitials(fullName)}
              src={photoSrc}
              className="h-11 w-11 shrink-0 text-[14px] font-semibold"
            />
            <div className="min-w-0 flex-1">
              <h1 className="break-words text-[21px] font-semibold leading-[28px] tracking-[-0.015em] text-[#142B49]">
                {fullName}
              </h1>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12.5px] font-normal leading-4 text-[#64748B] tabular-nums">
                {headerMetaItems.map((item, idx) => (
                  <span key={item.label} className="inline-flex min-w-0 items-center gap-1.5">
                    {idx > 0 && (
                      <span aria-hidden="true" className="mr-0.5 text-[#CBD5E1]">
                        ·
                      </span>
                    )}
                    <span>{item.label}</span>
                    <span className="font-medium text-[#142B49]">{item.value}</span>
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center sm:pt-0.5">
            <StatusBadge status={row.status} showDot />
          </div>
        </div>

        {/* Restrained Horizontal Metric Strip */}
        <div className="mt-4 grid grid-cols-1 divide-y divide-[#F1F5F9] border-t border-[#F1F5F9] pt-4 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <div className="flex items-center gap-3.5 py-2.5 first:pt-0 sm:py-0 sm:pr-5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]">
              <UserCheck className="h-[18px] w-[18px] stroke-[1.75]" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[12.5px] font-medium leading-4 text-[#64748B]">Attendance</p>
              <p
                className={cn(
                  "mt-0.5 text-[24px] font-semibold leading-[28px] tabular-nums",
                  attendanceValue === "—" ? "text-[#94A3B8]" : "text-[#142B49]"
                )}
              >
                {attendanceValue}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3.5 py-2.5 sm:px-5 sm:py-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]">
              <BookOpen className="h-[18px] w-[18px] stroke-[1.75]" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[12.5px] font-medium leading-4 text-[#64748B]">
                Learning progress
              </p>
              <p
                className={cn(
                  "mt-0.5 text-[24px] font-semibold leading-[28px] tabular-nums",
                  progressValue === "—" ? "text-[#94A3B8]" : "text-[#142B49]"
                )}
              >
                {progressValue}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3.5 py-2.5 last:pb-0 sm:py-0 sm:pl-5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]">
              <Layers className="h-[18px] w-[18px] stroke-[1.75]" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[12.5px] font-medium leading-4 text-[#64748B]">
                Active enrolments
              </p>
              <p
                className={cn(
                  "mt-0.5 text-[24px] font-semibold leading-[28px] tabular-nums",
                  activeEnrolmentsValue === "—" ? "text-[#94A3B8]" : "text-[#142B49]"
                )}
              >
                {activeEnrolmentsValue}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Independent-Height Two-Column Section: Profile Details (~55%) + Course Enrolments (~45%) */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[55fr_45fr]">
        {/* Left: Profile Details */}
        <section
          aria-label="Profile details"
          className="session-card-enter min-w-0 rounded-[8px] border border-[#E5E7EB] bg-white p-5"
          style={{ animationDelay: "45ms" }}
        >
          <h2 className="text-[15px] font-semibold leading-5 text-[#142B49]">Profile details</h2>

          <dl className="mt-3.5 grid grid-cols-1 gap-x-6 gap-y-3.5 sm:grid-cols-2">
            <FieldItem label="Email">{missingOr(row.email)}</FieldItem>
            <FieldItem label="Phone">{missingOr(row.phone)}</FieldItem>
            <FieldItem label="Institution">
              {missingOr(
                row.institutionName ||
                  // No profile institution: show the institutions of the batches this trainee is enrolled in
                  // (each kept, none picked), from the enrolments the trainer is authorised to see.
                  Array.from(
                    new Set(batches.map((b) => String((b as { institutionName?: string }).institutionName ?? "")).filter(Boolean))
                  ).join(", ")
              )}
            </FieldItem>
            {isEmployee ? (
              <FieldItem label="Designation">{missingOr(row.designation)}</FieldItem>
            ) : (
              <FieldItem label="Department">{missingOr(row.department)}</FieldItem>
            )}
          </dl>

          {/* Collapsible Additional Personal & Academic Details */}
          <div className="mt-4 border-t border-[#F1F5F9] pt-2.5">
            <button
              type="button"
              aria-expanded={showMoreDetails}
              aria-controls="trainee-additional-details"
              onClick={() => setShowMoreDetails((prev) => !prev)}
              className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-[6px] py-1 text-left text-[13px] font-medium text-[#475569] transition-colors duration-150 hover:text-[#142B49] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] motion-reduce:transition-none"
            >
              <span>
                {isEmployee
                  ? "Additional personal & employment details"
                  : "Additional personal & academic details"}
                {populatedAdditionalCount > 0 && (
                  <span className="ml-1.5 text-[12px] font-normal text-[#64748B] tabular-nums">
                    ({populatedAdditionalCount})
                  </span>
                )}
              </span>
              <ChevronDown
                className={cn(
                  "h-4 w-4 shrink-0 text-[#64748B] transition-transform duration-150 motion-reduce:transition-none",
                  showMoreDetails && "rotate-180"
                )}
                aria-hidden="true"
              />
            </button>

            <div
              id="trainee-additional-details"
              aria-hidden={!showMoreDetails}
              className={cn(
                "grid transition-[grid-template-rows,opacity] duration-150 ease-out motion-reduce:transition-none",
                showMoreDetails ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
              )}
            >
              <div className="overflow-hidden">
                {populatedAdditionalCount === 0 ? (
                  <p className="pt-2.5 text-[13px] font-normal text-[#64748B]">
                    {isEmployee
                      ? "Additional personal and employment details are not available."
                      : "Additional personal and academic details are not available."}
                  </p>
                ) : (
                  <dl className="grid grid-cols-1 gap-x-6 gap-y-3.5 pt-3 sm:grid-cols-2">
                    {additionalFields.map((item) => (
                      <FieldItem key={item.label} label={item.label}>
                        {item.value}
                      </FieldItem>
                    ))}
                  </dl>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Right: Course Enrolments */}
        <section
          aria-label="Course enrolments"
          className="session-card-enter min-w-0 rounded-[8px] border border-[#E5E7EB] bg-white p-5"
          style={{ animationDelay: "90ms" }}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-semibold leading-5 text-[#142B49]">
              Course enrolments
            </h2>
            {batches.length > 0 && (
              <span className="inline-flex h-[22px] items-center rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-2 text-[12px] font-medium tabular-nums text-[#64748B]">
                {batches.length}
              </span>
            )}
          </div>

          {courseGroups.length === 0 ? (
            <p className="mt-3 text-[13px] font-normal text-[#64748B]">
              Not enrolled in any of your batches.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-[#F1F5F9]">
              {courseGroups.map((group) => {
                if (group.batches.length === 1) {
                  const batch = group.batches[0];
                  const secondaryBatch = batch.courseName?.trim() ? batch.batchName : "Assigned batch";
                  return (
                    <li key={batch.batchId} className="min-w-0 py-2.5 first:pt-1 last:pb-0.5">
                      <div className="-mx-2 flex items-center justify-between gap-3 rounded-[6px] px-2 py-1.5 transition-colors duration-150 hover:bg-[#FDF3F0] motion-reduce:transition-none">
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] border border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]">
                            <BookOpen className="h-4 w-4 stroke-[1.75]" aria-hidden="true" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="break-words text-[13.5px] font-semibold leading-[18px] text-[#142B49]">
                              {group.courseName}
                            </p>
                            <p
                              className="mt-0.5 break-words text-[12px] font-normal leading-4 text-[#64748B]"
                              title={secondaryBatch}
                            >
                              {secondaryBatch}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          {batch.status && <StatusBadge status={batch.status} />}
                          <Link
                            href={`/trainer/batches/${encodeURIComponent(batch.batchId)}`}
                            aria-label={`View batch ${batch.batchName}`}
                            className="inline-flex h-8 items-center gap-1 rounded-[6px] px-2 text-[12.5px] font-medium text-[#8C4438] transition-colors duration-150 hover:bg-white hover:text-[#3F1C16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] max-sm:min-h-10 motion-reduce:transition-none"
                          >
                            <span>View</span>
                            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </Link>
                        </div>
                      </div>
                    </li>
                  );
                }

                return (
                  <li key={group.key} className="min-w-0 py-3 first:pt-1 last:pb-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] border border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]">
                          <BookOpen className="h-3.5 w-3.5 stroke-[1.75]" aria-hidden="true" />
                        </span>
                        <p className="min-w-0 break-words text-[13.5px] font-semibold leading-[18px] text-[#142B49]">
                          {group.courseName}
                        </p>
                      </div>
                      <span className="shrink-0 text-[12px] font-normal tabular-nums text-[#64748B]">
                        {group.batches.length} batches
                      </span>
                    </div>

                    <ul className="mt-2 divide-y divide-[#F1F5F9] pl-9">
                      {group.batches.map((batch) => (
                        <li key={batch.batchId} className="min-w-0 py-1.5 first:pt-0.5 last:pb-0">
                          <div className="-mx-2 flex items-center justify-between gap-2.5 rounded-[6px] px-2 py-1 transition-colors duration-150 hover:bg-[#FDF3F0] motion-reduce:transition-none">
                            <p
                              className="min-w-0 flex-1 break-words text-[13px] font-medium leading-[18px] text-[#142B49]"
                              title={batch.batchName}
                            >
                              {batch.batchName}
                            </p>
                            <div className="flex shrink-0 items-center gap-2">
                              {batch.status && <StatusBadge status={batch.status} />}
                              <Link
                                href={`/trainer/batches/${encodeURIComponent(batch.batchId)}`}
                                aria-label={`View batch ${batch.batchName}`}
                                className="inline-flex h-7 items-center gap-1 rounded-[6px] px-2 text-[12px] font-medium text-[#8C4438] transition-colors duration-150 hover:bg-white hover:text-[#3F1C16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] max-sm:min-h-10 motion-reduce:transition-none"
                              >
                                <span>View</span>
                                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                              </Link>
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* 3. Academic Records (Attendance, Quizzes and Certificates) */}
      {hasTabs && (
        <section
          aria-label="Academic records"
          className="session-card-enter overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white [&_.ag-header-cell-text]:text-[13px] [&_.ag-header-cell-text]:font-medium [&_.ag-header-cell-text]:text-[#64748B] [&_.ag-center-aligned-header_.ag-header-cell-label]:justify-center [&_.ag-center-aligned-header_.ag-header-cell-label]:text-center"
          style={{ animationDelay: "135ms" }}
        >
          <Tabs defaultValue={tabDefault}>
            <TabsList
              aria-label="Trainee records"
              className="gap-2 px-4 [&::-webkit-scrollbar]:hidden [scrollbar-width:none]"
            >
              {permissions.includes("attendance:read") && (
                <TabsTrigger
                  value="attendance"
                  className="h-10 px-3.5 py-0 text-[13px] font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#DE896A] data-[state=active]:border-[#DE896A] data-[state=active]:text-[#8C4438]"
                >
                  Attendance
                </TabsTrigger>
              )}
              {permissions.includes("assessment:read") && (
                <TabsTrigger
                  value="quizzes"
                  className="h-10 px-3.5 py-0 text-[13px] font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#DE896A] data-[state=active]:border-[#DE896A] data-[state=active]:text-[#8C4438]"
                >
                  Quizzes
                </TabsTrigger>
              )}
              {permissions.includes("certificate:read") && (
                <TabsTrigger
                  value="certificates"
                  className="h-10 px-3.5 py-0 text-[13px] font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#DE896A] data-[state=active]:border-[#DE896A] data-[state=active]:text-[#8C4438]"
                >
                  Certificates
                </TabsTrigger>
              )}
            </TabsList>

            {permissions.includes("attendance:read") && (
              <TabsContent value="attendance" className="mt-0">
                <RelatedList
                  label="Attendance"
                  path="/attendance/records"
                  params={{ traineeId: id }}
                  rowHeight={48}
                  containerClassName="rounded-none border-0"
                  footerClassName="min-h-[44px] px-4 py-2.5"
                  emptyIcon={UserCheck}
                  columns={[
                    {
                      key: "sessionDate",
                      header: "Date",
                      align: "left",
                      width: 132,
                      minWidth: 115,
                      maxWidth: 150,
                      cell: (r) => (
                        <span className="whitespace-nowrap text-[13.5px] font-medium text-[#142B49] tabular-nums">
                          {formatDateOnly(r.sessionDate) || "—"}
                        </span>
                      ),
                    },
                    {
                      key: "topic",
                      header: "Session",
                      align: "left",
                      minWidth: 180,
                      flex: 1.4,
                      tooltipValue: (r) => String(r.topic || "Class session"),
                      cell: (r) => {
                        const topic = String(r.topic || "Class session");
                        return (
                          <span className="block w-full truncate text-[13.5px] font-medium text-[#142B49]">
                            {topic}
                          </span>
                        );
                      },
                    },
                    {
                      key: "batchName",
                      header: "Batch",
                      align: "left",
                      minWidth: 220,
                      flex: 1.6,
                      tooltipValue: (r) =>
                        String(r.batchName ?? "").trim() ? String(r.batchName) : undefined,
                      cell: (r) => {
                        const batch = String(r.batchName ?? "").trim();
                        return (
                          <span className="block w-full truncate text-[13px] font-normal text-[#64748B]">
                            {batch || "—"}
                          </span>
                        );
                      },
                    },
                    {
                      key: "status",
                      header: "Attendance",
                      align: "center",
                      headerClass: "ag-center-aligned-header",
                      width: 120,
                      minWidth: 110,
                      maxWidth: 135,
                      cell: (r) => <StatusBadge status={r.status} className="text-[12px]" />,
                    },
                  ]}
                  emptyTitle="No attendance recorded yet"
                  emptyHint="Attendance appears after a class session is marked."
                />
              </TabsContent>
            )}

            {permissions.includes("assessment:read") && (
              <TabsContent value="quizzes" className="mt-0">
                <RelatedList
                  label="Quiz submissions"
                  path="/assessment-submissions"
                  params={{ traineeId: id, assessmentType: "QUIZ" }}
                  rowHeight={48}
                  containerClassName="rounded-none border-0"
                  footerClassName="min-h-[44px] px-4 py-2.5"
                  emptyIcon={FileCheck2}
                  columns={[
                    {
                      key: "assessmentTitle",
                      header: "Quiz name",
                      align: "left",
                      minWidth: 220,
                      flex: 2,
                      tooltipValue: (r) =>
                        String(r.assessmentTitle ?? "").trim()
                          ? String(r.assessmentTitle)
                          : undefined,
                      cell: (r) => {
                        const title = String(r.assessmentTitle ?? "").trim();
                        const statusKey = String(r.status ?? "").toUpperCase();
                        const reviewable = Boolean(r.id) && statusKey !== "IN_PROGRESS";

                        if (!title) {
                          return <span className="text-[13.5px] font-normal text-[#64748B]">—</span>;
                        }

                        if (reviewable) {
                          return (
                            <Link
                              href={`/trainer/reports/quiz/${encodeURIComponent(String(r.id))}`}
                              className="group inline-flex max-w-full items-center gap-1.5 rounded-[4px] text-[13.5px] font-medium text-[#142B49] transition-colors duration-150 hover:text-[#8C4438] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
                            >
                              <span className="truncate">{title}</span>
                              <ArrowUpRight
                                className="h-3.5 w-3.5 shrink-0 text-[#64748B] transition-colors duration-150 group-hover:text-[#8C4438]"
                                aria-hidden="true"
                              />
                            </Link>
                          );
                        }

                        return (
                          <span className="block w-full truncate text-[13.5px] font-medium text-[#142B49]">
                            {title}
                          </span>
                        );
                      },
                    },
                    {
                      key: "attemptNumber",
                      header: "Attempt",
                      align: "center",
                      headerClass: "ag-center-aligned-header",
                      width: 100,
                      minWidth: 96,
                      maxWidth: 110,
                      cell: (r) => (
                        <span className="text-[13.5px] font-medium text-[#142B49] tabular-nums">
                          {r.attemptNumber == null || r.attemptNumber === ""
                            ? "—"
                            : Number(r.attemptNumber)}
                        </span>
                      ),
                    },
                    {
                      key: "obtainedMarks",
                      header: "Marks",
                      align: "center",
                      headerClass: "ag-center-aligned-header",
                      width: 110,
                      minWidth: 100,
                      maxWidth: 120,
                      cell: (r) => {
                        const text = formatMarksDisplay(r.obtainedMarks, r.totalMarks);
                        return (
                          <span
                            className={cn(
                              "whitespace-nowrap text-[13.5px] tabular-nums",
                              text === "—"
                                ? "font-normal text-[#64748B]"
                                : "font-medium text-[#142B49]"
                            )}
                          >
                            {text}
                          </span>
                        );
                      },
                    },
                    {
                      key: "percentage",
                      header: "Score",
                      align: "center",
                      headerClass: "ag-center-aligned-header",
                      width: 100,
                      minWidth: 94,
                      maxWidth: 110,
                      cell: (r) => {
                        const pct = formatPercent(r.percentage);
                        return (
                          <span
                            className={cn(
                              "whitespace-nowrap text-[13.5px] tabular-nums",
                              pct ? "font-medium text-[#142B49]" : "font-normal text-[#64748B]"
                            )}
                          >
                            {pct || "—"}
                          </span>
                        );
                      },
                    },
                    {
                      key: "status",
                      header: "Status",
                      align: "center",
                      headerClass: "ag-center-aligned-header",
                      width: 120,
                      minWidth: 110,
                      maxWidth: 130,
                      cell: (r) => <StatusBadge status={r.status} className="text-[12px]" />,
                    },
                  ]}
                  emptyTitle="No quizzes recorded"
                  emptyHint="Quiz submissions appear here after the trainee attempts a quiz."
                />
              </TabsContent>
            )}

            {permissions.includes("certificate:read") && (
              <TabsContent value="certificates" className="mt-0">
                <RelatedList
                  label="Certificates"
                  path="/certificates"
                  params={{ traineeId: id }}
                  rowHeight={48}
                  containerClassName="rounded-none border-0"
                  footerClassName="min-h-[44px] px-4 py-2.5"
                  emptyIcon={Award}
                  columns={[
                    {
                      key: "certificateNumber",
                      header: "Certificate no.",
                      align: "left",
                      width: 185,
                      minWidth: 150,
                      maxWidth: 210,
                      tooltipValue: (r) =>
                        String(r.certificateNumber ?? "").trim()
                          ? String(r.certificateNumber)
                          : undefined,
                      cell: (r) => {
                        const certNo = String(r.certificateNumber ?? "").trim();
                        return (
                          <span className="block w-full truncate text-[13.5px] font-medium text-[#142B49] tabular-nums">
                            {certNo || "—"}
                          </span>
                        );
                      },
                    },
                    {
                      key: "courseName",
                      header: "Course",
                      align: "left",
                      minWidth: 200,
                      flex: 1.5,
                      tooltipValue: (r) =>
                        String(r.courseName ?? "").trim() ? String(r.courseName) : undefined,
                      cell: (r) => {
                        const course = String(r.courseName ?? "").trim();
                        return (
                          <span className="block w-full truncate text-[13.5px] font-medium text-[#142B49]">
                            {course || "—"}
                          </span>
                        );
                      },
                    },
                    {
                      key: "issuedAt",
                      header: "Issued",
                      align: "center",
                      headerClass: "ag-center-aligned-header",
                      width: 130,
                      minWidth: 115,
                      maxWidth: 145,
                      cell: (r) => (
                        <span className="whitespace-nowrap text-[13px] font-normal text-[#64748B] tabular-nums">
                          {formatDateOnly(r.issuedAt) || "—"}
                        </span>
                      ),
                    },
                    {
                      key: "status",
                      header: "Status",
                      align: "center",
                      headerClass: "ag-center-aligned-header",
                      width: 120,
                      minWidth: 110,
                      maxWidth: 135,
                      cell: (r) => <StatusBadge status={r.status} className="text-[12px]" />,
                    },
                  ]}
                  emptyTitle="No certificates yet"
                  emptyHint="Certificates are issued by an administrator after approval."
                />
              </TabsContent>
            )}
          </Tabs>
        </section>
      )}
    </div>
  );
}
