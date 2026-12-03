"use client";

import { useEffect, useMemo, useState, type ComponentType, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  Award,
  BookOpen,
  Briefcase,
  Building2,
  CalendarCheck,
  ClipboardCheck,
  ClipboardList,
  GraduationCap,
  IdCard,
  Mail,
  Phone,
} from "lucide-react";
import { StatusBadge, humanize } from "@/components/data/StatusBadge";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Avatar, getInitials } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatPercent } from "@/features/detail/columns";
import RelatedList from "@/features/detail/RelatedList";
import type { Envelope } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { parseApiError } from "@/lib/apiErrors";
import { usePublishCrumbTitle } from "@/lib/crumbTitles";
import { formatDateOnly } from "@/lib/dateOnly";
import { cn } from "@/lib/utils";
import { deduplicatedGet } from "@/services/api/apiClient";
import { useAppSelector } from "@/store/hooks";
import { traineeName } from "./TraineesPage";

interface TraineeBatchEnrolment {
  batchId: string;
  batchName: string;
  courseId?: string;
  courseName?: string;
  institutionId?: string;
  institutionName?: string;
  enrollmentStatus?: string;
  status?: string;
}

const FieldItem = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="min-w-0">
    <dt className="text-[12px] font-medium leading-4 text-[#64748B]">{label}</dt>
    <dd className="mt-1 break-words text-[13.5px] font-medium leading-5 text-[#0F172A]">
      {children}
    </dd>
  </div>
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

function ActivityEmptyState({
  icon: Icon,
  title,
  hint,
}: {
  icon: ComponentType<{ className?: string }>;
  title: string;
  hint: string;
}) {
  return (
    <div className="p-4">
      <div className="flex flex-col items-center justify-center rounded-[8px] border border-dashed border-[#E5E7EB] bg-white px-6 py-8 text-center">
        <span
          aria-hidden="true"
          className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-[8px] bg-[#F1F5F9] text-[#64748B]"
        >
          <Icon className="h-5 w-5 stroke-[1.75]" />
        </span>
        <p className="text-[14.5px] font-semibold leading-5 text-[#0F172A]">{title}</p>
        <p className="mt-1 max-w-sm text-[13px] leading-[18px] text-[#64748B]">{hint}</p>
      </div>
    </div>
  );
}

/**
 * Trainee profile workspace (/trainer/trainees/[id]).
 * Presents aligned identity + KPI header, two-column personal details & course enrolments,
 * and Attendance / Quizzes / Assignments / Certificates tabs scoped strictly to the trainer's batches.
 */
export default function TraineeProfile({ id }: { id: string }) {
  const permissions = useAppSelector((state) => state.auth.user?.permissions ?? []);
  const [row, setRow] = useState<Row | null>(null);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setRow(null);
    setError("");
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

  const backLink = (
    <Link
      href="/trainer/trainees"
      className="group inline-flex w-fit items-center gap-1.5 rounded-[6px] text-[13px] font-medium text-[#8C4438] transition-colors duration-150 hover:text-[#3F1C16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6E40]/40"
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
        <div className="rounded-[8px] border border-[#E5E7EB] bg-white p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3.5">
              <Skeleton className="h-11 w-11 shrink-0 rounded-full" />
              <div className="space-y-1.5">
                <Skeleton className="h-6 w-48 rounded-[6px]" />
                <Skeleton className="h-4 w-36 rounded-[6px]" />
              </div>
            </div>
            <Skeleton className="h-[22px] w-16 rounded-[6px]" />
          </div>
          <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[#F1F5F9] pt-3.5 sm:grid-cols-3">
            <Skeleton className="h-14 w-full rounded-[6px]" />
            <Skeleton className="h-14 w-full rounded-[6px]" />
            <Skeleton className="h-14 w-full rounded-[6px]" />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,11fr)_minmax(0,9fr)]">
          <Skeleton className="h-48 w-full rounded-[8px]" />
          <Skeleton className="h-48 w-full rounded-[8px]" />
        </div>
        <Skeleton className="h-56 w-full rounded-[8px]" />
      </div>
    );
  }

  const fullName = traineeName(row);
  const isEmployee = row.traineeType === "EMPLOYEE";
  const photoSrc =
    typeof row.profilePhotoPath === "string" && row.profilePhotoPath.trim()
      ? row.profilePhotoPath.trim()
      : undefined;

  // Distinguish unavailable attendance (no recorded attendance or excused only) from an actual 0%.
  const recordedCount =
    row.attendanceRecordedCount != null ? Number(row.attendanceRecordedCount) : null;
  const formattedAttendance = formatPercent(row.attendancePct);
  const hasAttendanceData =
    recordedCount === null ? Boolean(formattedAttendance) : recordedCount > 0 && Boolean(formattedAttendance);
  const attendanceDisplay = hasAttendanceData ? formattedAttendance : "Not recorded";

  const progressDisplay = formatPercent(row.overallProgressPct) || "0%";
  const activeEnrolmentsDisplay =
    row.activeEnrollmentCount != null && row.activeEnrollmentCount !== ""
      ? String(Number(row.activeEnrollmentCount))
      : String(batches.filter((b) => (b.enrollmentStatus ?? b.status) === "ACTIVE").length);

  // Secondary identity items: only include non-empty identifiers.
  const identityMeta: Array<{ label: string; value: string }> = [];
  if (row.registrationNumber) {
    identityMeta.push({ label: "Reg. no.", value: String(row.registrationNumber) });
  }
  if (!isEmployee && row.rollNumber) {
    identityMeta.push({ label: "Roll no.", value: String(row.rollNumber) });
  }

  // Personal & academic primary fields (only populated values; institution resolves from profile or enrolments).
  const resolvedInstitution =
    (row.institutionName ? String(row.institutionName) : "") ||
    Array.from(
      new Set(batches.map((b) => String(b.institutionName ?? "")).filter(Boolean))
    ).join(", ");

  const coreFields: Array<{ label: string; value: string }> = [];
  if (row.email) coreFields.push({ label: "Email", value: String(row.email) });
  if (row.phone) coreFields.push({ label: "Phone", value: String(row.phone) });
  if (resolvedInstitution) coreFields.push({ label: "Institution", value: resolvedInstitution });
  if (isEmployee && row.designation) {
    coreFields.push({ label: "Designation", value: String(row.designation) });
  } else if (!isEmployee && row.department) {
    coreFields.push({ label: "Department", value: String(row.department) });
  }

  const additionalFields: Array<{ label: string; value: string }> = [];
  if (row.dateOfBirth) {
    const formattedDob = formatDateOnly(row.dateOfBirth);
    if (formattedDob) additionalFields.push({ label: "Date of birth", value: formattedDob });
  }
  if (row.gender) {
    additionalFields.push({ label: "Gender", value: humanize(String(row.gender)) });
  }
  if (isEmployee) {
    if (row.employerName) additionalFields.push({ label: "Employer", value: String(row.employerName) });
    if (row.employeeCode) additionalFields.push({ label: "Employee code", value: String(row.employeeCode) });
  } else if (row.yearOfStudy != null && row.yearOfStudy !== "") {
    additionalFields.push({ label: "Year of study", value: String(row.yearOfStudy) });
  }
  if (row.qualification) {
    additionalFields.push({ label: "Qualification", value: String(row.qualification) });
  }

  const canReadAttendance = permissions.includes("attendance:read");
  const canReadAssessments = permissions.includes("assessment:read");
  const canReadCertificates = permissions.includes("certificate:read");

  const tabDefault = canReadAttendance
    ? "attendance"
    : canReadAssessments
      ? "quizzes"
      : "certificates";
  const hasTabs = canReadAttendance || canReadAssessments || canReadCertificates;

  const regNo = row.registrationNumber ? String(row.registrationNumber) : "—";
  const rollNo = row.rollNumber ? String(row.rollNumber) : "—";
  const progressValue = Number(row.overallProgressPct);
  const progressPct = Number.isFinite(progressValue)
    ? Math.max(0, Math.min(100, progressValue))
    : 0;
  const departmentOrDesignation = isEmployee ? row.designation : row.department;

  const infoItems: Array<{
    label: string;
    value: string;
    icon: ComponentType<{ className?: string }>;
  }> = [
    { label: "Institution", value: resolvedInstitution, icon: Building2 },
    { label: "Email", value: row.email ? String(row.email) : "", icon: Mail },
    {
      label: isEmployee ? "Designation" : "Department",
      value: departmentOrDesignation ? String(departmentOrDesignation) : "",
      icon: isEmployee ? Briefcase : GraduationCap,
    },
    { label: "Phone", value: row.phone ? String(row.phone) : "", icon: Phone },
  ];

  const tabTriggerClass =
    "h-10 gap-2 px-3 py-0 text-[13px] font-medium text-[#64748B] hover:text-[#0F172A] focus-visible:bg-transparent focus-visible:ring-2 focus-visible:ring-[#FF6E40]/40 data-[state=active]:border-[#FF6E40] data-[state=active]:text-[#FF6E40] [&>svg]:h-4 [&>svg]:w-4 [&>svg]:shrink-0 [&>svg]:text-current";

  const metricLabel = "text-[12px] font-normal leading-4 text-[#64748B]";
  const metricValue = "mt-1 text-[24px] font-semibold leading-8 tabular-nums text-[#0F172A]";

  return (
    <div className="flex w-full min-w-0 flex-col gap-4 pb-6">
      {backLink}

      {/* 1. Unified student profile + performance summary */}
      <Card className="overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white p-0 shadow-none">
        <div className="p-4 sm:p-5">
          <div className="flex items-start gap-3.5">
            <Avatar
              initials={getInitials(fullName)}
              src={photoSrc}
              className="h-12 w-12 shrink-0 bg-[#FFF2ED] text-[15px] font-semibold text-[#FF6E40]"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <h1 className="min-w-0 break-words text-[20px] font-semibold leading-7 tracking-tight text-[#0F172A] sm:text-[22px]">
                  {fullName}
                </h1>
                {row.status != null && <StatusBadge status={row.status} showDot />}
              </div>
              <p className="mt-0.5 break-words text-[12.5px] leading-5 text-[#64748B]">
                Registration no. <span className="font-medium text-[#0F172A]">{regNo}</span>
                {!isEmployee && (
                  <>
                    {" · "}Roll no. <span className="font-medium text-[#0F172A]">{rollNo}</span>
                  </>
                )}
              </p>
            </div>
          </div>

          <dl className="mt-4 grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-flow-col sm:grid-cols-2 sm:grid-rows-2">
            {infoItems.map(({ label, value, icon: Icon }) => (
              <div key={label} className="flex min-w-0 gap-2.5">
                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
                <div className="min-w-0">
                  <dt className="text-[12px] leading-4 text-[#64748B]">{label}</dt>
                  <dd className="mt-0.5 break-words text-[13.5px] font-medium leading-5 text-[#0F172A] [overflow-wrap:anywhere]">
                    {value || "—"}
                  </dd>
                </div>
              </div>
            ))}
          </dl>
        </div>

        {/* Integrated metrics */}
        <div className="grid grid-cols-1 divide-y divide-[#E5E7EB] border-t border-[#E5E7EB] bg-[#F8FAFC] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <div className="min-w-0 px-4 py-3.5 sm:px-5">
            <p className={metricLabel}>Attendance</p>
            <p className={metricValue}>{hasAttendanceData ? attendanceDisplay : "—"}</p>
            <p className="text-[12.5px] leading-4 text-[#64748B]">
              {hasAttendanceData ? "Overall attendance" : "Not recorded"}
            </p>
          </div>
          <div className="min-w-0 px-4 py-3.5 sm:px-5">
            <p className={metricLabel}>Learning progress</p>
            <p className={metricValue}>{progressDisplay}</p>
            <div
              role="progressbar"
              aria-label="Learning progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(progressPct)}
              className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-[#E5E7EB]"
            >
              <div
                className="h-full rounded-full bg-[#FF6E40] transition-[width] duration-500 motion-reduce:transition-none"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
          <div className="min-w-0 px-4 py-3.5 sm:px-5">
            <p className={metricLabel}>Active enrolments</p>
            <p className={metricValue}>{activeEnrolmentsDisplay}</p>
            <p className="text-[12.5px] leading-4 text-[#64748B]">Course enrolments</p>
          </div>
        </div>

        {additionalFields.length > 0 && (
          <Accordion type="single" collapsible className="border-t border-[#E5E7EB]">
            <AccordionItem value="additional" className="border-b-0">
              <AccordionTrigger className="rounded-none px-4 py-3 sm:px-5">
                <span className="flex items-center gap-2.5 text-[13px] font-medium text-[#334155]">
                  <IdCard className="h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
                  {isEmployee
                    ? "Additional personal & employment details"
                    : "Additional personal & academic details"}
                </span>
              </AccordionTrigger>
              <AccordionContent className="px-4 pb-4 pt-1 sm:px-5">
                <dl className="grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
                  {additionalFields.map((item) => (
                    <FieldItem key={item.label} label={item.label}>
                      {item.value}
                    </FieldItem>
                  ))}
                </dl>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        )}
      </Card>

      {/* 2. Course enrolments */}
      <Card className="min-w-0 rounded-[8px] border border-[#E5E7EB] bg-white p-4 shadow-none sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[15.5px] font-semibold leading-5 text-[#0F172A]">Course enrolments</h2>
          <span className="text-[13px] tabular-nums text-[#64748B]">
            {batches.length} {batches.length === 1 ? "enrolment" : "enrolments"}
          </span>
        </div>
        {batches.length === 0 ? (
          <p className="mt-3 rounded-[6px] border border-dashed border-[#E5E7EB] bg-[#F8FAFC] px-4 py-5 text-center text-[13px] text-[#64748B]">
            Not enrolled in any of your batches.
          </p>
        ) : (
          <ul className="mt-3 space-y-2.5">
            {batches.map((b) => {
              const targetHref = b.courseId
                ? `/trainer/courses/${encodeURIComponent(b.courseId)}${
                    b.institutionId ? `?institutionId=${encodeURIComponent(b.institutionId)}` : ""
                  }`
                : `/trainer/batches/${encodeURIComponent(b.batchId)}`;
              return (
                <li
                  key={`${b.batchId}-${b.courseId ?? ""}`}
                  className="flex flex-col gap-3 rounded-[6px] border border-[#E5E7EB] px-3.5 py-3 sm:flex-row sm:items-center"
                >
                  <span
                    aria-hidden="true"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[6px] bg-[#FFF2ED] text-[#FF6E40]"
                  >
                    <BookOpen className="h-[18px] w-[18px]" />
                  </span>
                  <div className="grid min-w-0 flex-1 grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
                    <div className="min-w-0">
                      <p className="text-[12px] leading-4 text-[#64748B]">Course</p>
                      <p className="mt-0.5 break-words text-[13.5px] font-semibold leading-5 text-[#0F172A]">
                        {b.courseName || "—"}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[12px] leading-4 text-[#64748B]">Batch</p>
                      <p className="mt-0.5 break-words text-[13.5px] font-semibold leading-5 text-[#0F172A]">
                        {b.batchName || "—"}
                      </p>
                    </div>
                  </div>
                  <Link
                    href={targetHref}
                    className="inline-flex shrink-0 items-center gap-1 self-start rounded-[6px] px-1 py-1 text-[13px] font-medium text-[#FF6E40] transition-colors hover:text-[#E5552A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6E40]/40 sm:self-center"
                  >
                    <span>{b.courseId ? "View course" : "View batch"}</span>
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {/* 3. Academic records */}
      {hasTabs && (
        <section aria-labelledby="academic-records-heading" className="min-w-0">
          <h2
            id="academic-records-heading"
            className="mb-3 text-[15.5px] font-semibold leading-5 text-[#0F172A]"
          >
            Academic records
          </h2>
          <div className="overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white [&_.ag-header-cell-text]:text-[12.5px] [&_.ag-header-cell-text]:font-medium [&_.ag-header-cell-text]:text-[#64748B] [&_.ag-center-aligned-header_.ag-header-cell-label]:justify-center [&_.ag-center-aligned-header_.ag-header-cell-label]:text-center">
            <Tabs defaultValue={tabDefault}>
              <TabsList
                aria-label="Trainee academic records"
                className="gap-2 border-b border-[#E5E7EB] bg-transparent px-3 sm:px-4 [&::-webkit-scrollbar]:hidden [scrollbar-width:none]"
              >
                {canReadAttendance && (
                  <TabsTrigger value="attendance" className={tabTriggerClass}>
                    <CalendarCheck aria-hidden="true" />
                    <span>Attendance</span>
                  </TabsTrigger>
                )}
                {canReadAssessments && (
                  <>
                    <TabsTrigger value="quizzes" className={tabTriggerClass}>
                      <ClipboardList aria-hidden="true" />
                      <span>Quizzes</span>
                    </TabsTrigger>
                    <TabsTrigger value="assignments" className={tabTriggerClass}>
                      <ClipboardCheck aria-hidden="true" />
                      <span>Assignments</span>
                    </TabsTrigger>
                  </>
                )}
                {canReadCertificates && (
                  <TabsTrigger value="certificates" className={tabTriggerClass}>
                    <Award aria-hidden="true" />
                    <span>Certificates</span>
                  </TabsTrigger>
                )}
              </TabsList>

            {canReadAttendance && (
              <TabsContent value="attendance" className="mt-0">
                <RelatedList
                  label="Attendance"
                  path="/attendance/records"
                  params={{ traineeId: id }}
                  rowHeight={48}
                  containerClassName="rounded-none border-0"
                  footerClassName="min-h-[44px] px-4 py-2.5"
                  emptyTitle="No attendance recorded yet"
                  emptyHint="Attendance records appear after class sessions are marked."
                  emptyState={
                    <ActivityEmptyState
                      icon={CalendarCheck}
                      title="No attendance recorded yet"
                      hint="Attendance records appear after class sessions are marked."
                    />
                  }
                  columns={[
                    {
                      key: "sessionDate",
                      header: "Date",
                      align: "left",
                      width: 132,
                      minWidth: 115,
                      maxWidth: 150,
                      cell: (r) => (
                        <span className="whitespace-nowrap text-[13.5px] font-medium text-[#0F172A] tabular-nums">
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
                      cell: (r) => (
                        <span className="block w-full truncate text-[13.5px] font-medium text-[#0F172A]">
                          {String(r.topic || "Class session")}
                        </span>
                      ),
                    },
                    {
                      key: "batchName",
                      header: "Batch",
                      align: "left",
                      minWidth: 200,
                      flex: 1.5,
                      tooltipValue: (r) =>
                        String(r.batchName ?? "").trim() ? String(r.batchName) : undefined,
                      cell: (r) => (
                        <span className="block w-full truncate text-[13px] font-normal text-[#64748B]">
                          {String(r.batchName ?? "").trim() || "—"}
                        </span>
                      ),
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
                />
              </TabsContent>
            )}

            {canReadAssessments && (
              <>
                <TabsContent value="quizzes" className="mt-0">
                  <RelatedList
                    label="Quiz submissions"
                    path="/assessment-submissions"
                    params={{ traineeId: id, assessmentType: "QUIZ" }}
                    rowHeight={48}
                    containerClassName="rounded-none border-0"
                    footerClassName="min-h-[44px] px-4 py-2.5"
                    emptyTitle="No quizzes recorded"
                    emptyHint="Quiz attempts will appear here once the trainee opens or submits a quiz."
                    emptyState={
                      <ActivityEmptyState
                        icon={ClipboardList}
                        title="No quizzes recorded"
                        hint="Quiz attempts will appear here once the trainee opens or submits a quiz."
                      />
                    }
                    columns={[
                      {
                        key: "assessmentTitle",
                        header: "Quiz name",
                        align: "left",
                        minWidth: 220,
                        flex: 2,
                        tooltipValue: (r) =>
                          String(r.assessmentTitle ?? "").trim() ? String(r.assessmentTitle) : undefined,
                        cell: (r) => {
                          const title = String(r.assessmentTitle ?? "").trim();
                          const statusKey = String(r.status ?? "").toUpperCase();
                          const reviewable = Boolean(r.id) && statusKey !== "IN_PROGRESS";

                          if (!title) return <span className="text-[13.5px] text-[#64748B]">—</span>;

                          if (reviewable) {
                            return (
                              <Link
                                href={`/trainer/reports/quiz/${encodeURIComponent(String(r.id))}`}
                                className="group inline-flex max-w-full items-center gap-1.5 rounded-[4px] text-[13.5px] font-medium text-[#0F172A] transition-colors hover:text-[#8C4438] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6E40]/40"
                              >
                                <span className="truncate">{title}</span>
                                <ArrowUpRight
                                  className="h-3.5 w-3.5 shrink-0 text-[#64748B] group-hover:text-[#8C4438]"
                                  aria-hidden="true"
                                />
                              </Link>
                            );
                          }

                          return (
                            <span className="block w-full truncate text-[13.5px] font-medium text-[#0F172A]">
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
                          <span className="text-[13.5px] font-medium text-[#0F172A] tabular-nums">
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
                                text === "—" ? "text-[#64748B]" : "font-medium text-[#0F172A]"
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
                                pct ? "font-medium text-[#0F172A]" : "text-[#64748B]"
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
                  />
                </TabsContent>

                <TabsContent value="assignments" className="mt-0">
                  <RelatedList
                    label="Assignments"
                    path={`/trainees/${encodeURIComponent(id)}/assignments`}
                    rowHeight={48}
                    containerClassName="rounded-none border-0"
                    footerClassName="min-h-[44px] px-4 py-2.5"
                    emptyTitle="No assignments recorded"
                    emptyHint="Published classroom assignments and trainer-recorded evaluations for authorised batches appear here."
                    emptyState={
                      <ActivityEmptyState
                        icon={ClipboardCheck}
                        title="No assignments recorded"
                        hint="Published classroom assignments and trainer-recorded evaluations for authorised batches appear here."
                      />
                    }
                    columns={[
                      {
                        key: "assignmentTitle",
                        header: "Assignment",
                        align: "left",
                        minWidth: 220,
                        flex: 2,
                        tooltipValue: (r) =>
                          String(r.assignmentTitle ?? "").trim() ? String(r.assignmentTitle) : undefined,
                        cell: (r) => {
                          const title = String(r.assignmentTitle ?? "").trim();
                          const aId = r.assessmentId ? String(r.assessmentId) : "";
                          if (!title) return <span className="text-[13.5px] text-[#64748B]">—</span>;
                          return aId ? (
                            <Link
                              href={`/trainer/assignments/${encodeURIComponent(aId)}`}
                              className="group inline-flex max-w-full items-center gap-1.5 rounded-[4px] text-[13.5px] font-medium text-[#0F172A] transition-colors hover:text-[#8C4438] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6E40]/40"
                            >
                              <span className="truncate">{title}</span>
                              <ArrowUpRight
                                className="h-3.5 w-3.5 shrink-0 text-[#64748B] group-hover:text-[#8C4438]"
                                aria-hidden="true"
                              />
                            </Link>
                          ) : (
                            <span className="block w-full truncate text-[13.5px] font-medium text-[#0F172A]">
                              {title}
                            </span>
                          );
                        },
                      },
                      {
                        key: "batchName",
                        header: "Batch",
                        align: "left",
                        minWidth: 160,
                        flex: 1.2,
                        tooltipValue: (r) =>
                          r.institutionName
                            ? `${String(r.batchName ?? "")} · ${String(r.institutionName)}`
                            : String(r.batchName ?? ""),
                        cell: (r) => (
                          <span className="block w-full truncate text-[13px] text-[#64748B]">
                            {String(r.batchName ?? "").trim() || "—"}
                          </span>
                        ),
                      },
                      {
                        key: "obtainedMarks",
                        header: "Marks",
                        align: "center",
                        headerClass: "ag-center-aligned-header",
                        width: 115,
                        minWidth: 105,
                        maxWidth: 125,
                        cell: (r) => {
                          const text = formatMarksDisplay(r.obtainedMarks, r.maxMarks);
                          return (
                            <span
                              className={cn(
                                "whitespace-nowrap text-[13.5px] tabular-nums",
                                text === "—" ? "text-[#64748B]" : "font-medium text-[#0F172A]"
                              )}
                            >
                              {text}
                            </span>
                          );
                        },
                      },
                      {
                        key: "evaluationStatus",
                        header: "Status",
                        align: "center",
                        headerClass: "ag-center-aligned-header",
                        width: 145,
                        minWidth: 132,
                        maxWidth: 165,
                        cell: (r) => {
                          const evaluated = String(r.evaluationStatus ?? "").toUpperCase() === "EVALUATED";
                          return (
                            <span
                              className={cn(
                                "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11.5px] font-medium",
                                evaluated
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-amber-50 text-amber-700"
                              )}
                            >
                              {evaluated ? "Evaluated" : "Pending"}
                            </span>
                          );
                        },
                      },
                      {
                        key: "evaluatedAt",
                        header: "Evaluated date",
                        align: "center",
                        headerClass: "ag-center-aligned-header",
                        width: 132,
                        minWidth: 120,
                        maxWidth: 148,
                        cell: (r) => (
                          <span className="whitespace-nowrap text-[13px] text-[#64748B] tabular-nums">
                            {formatDateOnly(r.evaluatedAt) || "—"}
                          </span>
                        ),
                      },
                    ]}
                  />
                </TabsContent>
              </>
            )}

            {canReadCertificates && (
              <TabsContent value="certificates" className="mt-0">
                <RelatedList
                  label="Certificates"
                  path="/certificates"
                  params={{ traineeId: id }}
                  rowHeight={48}
                  containerClassName="rounded-none border-0"
                  footerClassName="min-h-[44px] px-4 py-2.5"
                  emptyTitle="No certificates yet"
                  emptyHint="Certificates are issued by an administrator after approval."
                  emptyState={
                    <ActivityEmptyState
                      icon={Award}
                      title="No certificates yet"
                      hint="Certificates are issued by an administrator after approval."
                    />
                  }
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
                      cell: (r) => (
                        <span className="block w-full truncate text-[13.5px] font-medium text-[#0F172A] tabular-nums">
                          {String(r.certificateNumber ?? "").trim() || "—"}
                        </span>
                      ),
                    },
                    {
                      key: "courseName",
                      header: "Course",
                      align: "left",
                      minWidth: 200,
                      flex: 1.5,
                      tooltipValue: (r) =>
                        String(r.courseName ?? "").trim() ? String(r.courseName) : undefined,
                      cell: (r) => (
                        <span className="block w-full truncate text-[13.5px] font-medium text-[#0F172A]">
                          {String(r.courseName ?? "").trim() || "—"}
                        </span>
                      ),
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
                        <span className="whitespace-nowrap text-[13px] text-[#64748B] tabular-nums">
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
                />
              </TabsContent>
            )}
            </Tabs>
          </div>
        </section>
      )}
    </div>
  );
}
