"use client";

import { useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  Award,
  BookOpen,
  Briefcase,
  Building2,
  CalendarCheck,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  GraduationCap,
  Hash,
  IdCard,
  Mail,
  Phone,
  TrendingUp,
  Users,
} from "lucide-react";
import { StatusBadge, humanize } from "@/components/data/StatusBadge";
import { Avatar, getInitials } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatPercent } from "@/features/detail/columns";
import RelatedList from "@/features/detail/RelatedList";
import type { Envelope } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { useElementWidth } from "@/hooks/useElementWidth";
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

type IconType = ComponentType<{ className?: string }>;

/** Content-width breakpoints (main area after the sidebar): compact phone layout, and 30:70 side-by-side workspace. */
const COMPACT_BELOW = 640;
const TWO_COLUMN_FROM = 960;

const CARD = "min-w-0 rounded-[8px] border border-[#E5E7EB] bg-white";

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

function ActivityEmptyState({ icon: Icon, title, hint }: { icon: IconType; title: string; hint: string }) {
  return (
    <div className="flex items-start gap-3 px-4 py-5 sm:items-center">
      <span
        aria-hidden="true"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] bg-[#F1F5F9] text-[#64748B]"
      >
        <Icon className="h-[18px] w-[18px] stroke-[1.75]" />
      </span>
      <div className="min-w-0">
        <p className="text-[14px] font-semibold leading-5 text-[#0F172A]">{title}</p>
        <p className="text-[13px] leading-[18px] text-[#64748B]">{hint}</p>
      </div>
    </div>
  );
}

/** Height + fade expand/collapse; collapsed content is also removed from the tab order (visibility). */
function Collapse({ open, children, id }: { open: boolean; children: ReactNode; id?: string }) {
  return (
    <div
      id={id}
      className={cn(
        "grid transition-[grid-template-rows,opacity,visibility] duration-200 ease-out motion-reduce:transition-none",
        open ? "visible grid-rows-[1fr] opacity-100" : "invisible grid-rows-[0fr] opacity-0"
      )}
    >
      <div className="min-h-0 overflow-hidden">{children}</div>
    </div>
  );
}

function InfoRow({ icon: Icon, label, children }: { icon: IconType; label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[20px_88px_minmax(0,1fr)] items-start gap-x-2 py-2.5 sm:grid-cols-[20px_96px_minmax(0,1fr)]">
      <Icon className="mt-0.5 h-4 w-4 text-[#64748B]" aria-hidden="true" />
      <dt className="text-[13px] leading-5 text-[#64748B]">{label}</dt>
      <dd className="min-w-0 break-words text-[14px] font-medium leading-5 text-[#0F172A] [overflow-wrap:anywhere]">
        {children}
      </dd>
    </div>
  );
}

/**
 * Trainee profile workspace (/trainer/trainees/[id]): identity + performance header, a 30:70 profile / academic
 * workspace on wide content, and Attendance / Quizzes / Assignments / Certificates scoped to the trainer's batches.
 * Layout reacts to the real content width (after the sidebar), not the viewport.
 */
export default function TraineeProfile({ id }: { id: string }) {
  const [rootRef, width] = useElementWidth<HTMLDivElement>();
  return (
    <div ref={rootRef} className="w-full min-w-0">
      <TraineeProfileBody id={id} width={width} />
    </div>
  );
}

function TraineeProfileBody({ id, width }: { id: string; width: number }) {
  const permissions = useAppSelector((state) => state.auth.user?.permissions ?? []);
  const [row, setRow] = useState<Row | null>(null);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  const [profileOpen, setProfileOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  const canReadAttendance = permissions.includes("attendance:read");
  const canReadAssessments = permissions.includes("assessment:read");
  const canReadCertificates = permissions.includes("certificate:read");
  const tabDefault = canReadAttendance ? "attendance" : canReadAssessments ? "quizzes" : "certificates";
  const hasTabs = canReadAttendance || canReadAssessments || canReadCertificates;
  const [tab, setTab] = useState(tabDefault);
  const tabsRef = useRef<HTMLDivElement>(null);

  const isCompact = width > 0 && width < COMPACT_BELOW;
  const twoColumn = width >= TWO_COLUMN_FROM;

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

  // Keep the active tab visible when the tab strip scrolls horizontally on narrow screens.
  useEffect(() => {
    tabsRef.current
      ?.querySelector<HTMLElement>('[data-state="active"]')
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [tab, row]);

  usePublishCrumbTitle(id, row ? traineeName(row) : undefined);

  const batches = useMemo(
    () => (Array.isArray(row?.assignedBatches) ? (row.assignedBatches as TraineeBatchEnrolment[]) : []),
    [row?.assignedBatches]
  );

  const backLink = (
    <Link
      href="/trainer/trainees"
      className="group inline-flex min-h-11 w-fit items-center gap-1.5 rounded-[6px] text-[13px] font-medium text-[#8C4438] transition-colors duration-150 hover:text-[#3F1C16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6E40]/40 sm:min-h-9"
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
      <div className="space-y-3">
        {backLink}
        <div role="alert" className="form-reveal flex flex-col items-start gap-3 rounded-[8px] border border-[#E5E7EB] bg-white p-4 sm:p-5">
          <p className="text-[14px] text-destructive">{error}</p>
          <Button variant="outline" onClick={() => setTick((v) => v + 1)} className="max-sm:min-h-11">
            Try again
          </Button>
        </div>
      </div>
    );
  }

  if (!row) {
    return (
      <div className="space-y-3 sm:space-y-4" role="status" aria-label="Loading trainee profile">
        {backLink}
        <div className={CARD}>
          <div className="flex items-start gap-3 p-4 sm:p-5">
            <Skeleton className="h-12 w-12 shrink-0 rounded-full sm:h-14 sm:w-14" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-6 w-3/5 max-w-[240px] rounded-[6px]" />
              <Skeleton className="h-4 w-4/5 max-w-[300px] rounded-[6px]" />
            </div>
          </div>
          <div className="grid grid-cols-3 divide-x divide-[#E5E7EB] border-t border-[#E5E7EB] bg-[#F8FAFC]">
            {[0, 1, 2].map((i) => (
              <div key={i} className="space-y-1.5 px-3 py-3 sm:px-5">
                <Skeleton className="h-3.5 w-14 rounded-[6px]" />
                <Skeleton className="h-6 w-12 rounded-[6px]" />
              </div>
            ))}
          </div>
        </div>
        <div
          className={cn("grid items-start gap-3 sm:gap-4", twoColumn ? "grid-cols-[minmax(0,3fr)_minmax(0,7fr)]" : "grid-cols-1")}
        >
          <Skeleton className={cn("w-full rounded-[8px]", isCompact ? "h-11" : "h-72")} />
          <div className="space-y-3 sm:space-y-4">
            <Skeleton className="h-28 w-full rounded-[8px]" />
            <Skeleton className="h-64 w-full rounded-[8px]" />
          </div>
        </div>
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
  const recordedCount = row.attendanceRecordedCount != null ? Number(row.attendanceRecordedCount) : null;
  const formattedAttendance = formatPercent(row.attendancePct);
  const hasAttendanceData =
    recordedCount === null ? Boolean(formattedAttendance) : recordedCount > 0 && Boolean(formattedAttendance);
  const attendanceDisplay = hasAttendanceData ? formattedAttendance : "—";

  const progressDisplay = formatPercent(row.overallProgressPct) || "0%";
  const activeEnrolmentsDisplay =
    row.activeEnrollmentCount != null && row.activeEnrollmentCount !== ""
      ? String(Number(row.activeEnrollmentCount))
      : String(batches.filter((b) => (b.enrollmentStatus ?? b.status) === "ACTIVE").length);

  const resolvedInstitution =
    (row.institutionName ? String(row.institutionName) : "") ||
    Array.from(new Set(batches.map((b) => String(b.institutionName ?? "")).filter(Boolean))).join(", ");

  const regNo = row.registrationNumber ? String(row.registrationNumber) : "";
  const rollNo = row.rollNumber ? String(row.rollNumber) : "";
  const departmentOrDesignation = isEmployee ? row.designation : row.department;
  const deptLabel = isEmployee ? "Designation" : "Department";

  const additionalFields: Array<{ label: string; value: string }> = [];
  if (row.dateOfBirth) {
    const formattedDob = formatDateOnly(row.dateOfBirth);
    if (formattedDob) additionalFields.push({ label: "Date of birth", value: formattedDob });
  }
  if (row.gender) additionalFields.push({ label: "Gender", value: humanize(String(row.gender)) });
  if (isEmployee) {
    if (row.employerName) additionalFields.push({ label: "Employer", value: String(row.employerName) });
    if (row.employeeCode) additionalFields.push({ label: "Employee code", value: String(row.employeeCode) });
  } else if (row.yearOfStudy != null && row.yearOfStudy !== "") {
    additionalFields.push({ label: "Year of study", value: String(row.yearOfStudy) });
  }
  if (row.qualification) additionalFields.push({ label: "Qualification", value: String(row.qualification) });

  const tabTriggerClass =
    "h-11 gap-2 px-3 py-0 text-[13px] font-medium text-[#64748B] hover:text-[#0F172A] focus-visible:bg-transparent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#FF6E40]/40 data-[state=active]:border-[#FF6E40] data-[state=active]:text-[#8C4438] sm:h-10 [&>svg]:h-4 [&>svg]:w-4 [&>svg]:shrink-0 [&>svg]:text-current";

  const metrics: Array<{ label: string; value: string; note?: string; icon: IconType }> = [
    {
      label: "Attendance",
      value: attendanceDisplay,
      note: hasAttendanceData ? "Overall" : "Not recorded",
      icon: CalendarCheck,
    },
    { label: "Learning progress", value: progressDisplay, icon: TrendingUp },
    { label: "Active enrolments", value: activeEnrolmentsDisplay, icon: Users },
  ];

  const profileRows = (
    <dl className="divide-y divide-[#F1F5F9]">
      <InfoRow icon={IdCard} label="Registration no.">
        {regNo || "—"}
      </InfoRow>
      {!isEmployee && (
        <InfoRow icon={Hash} label="Roll no.">
          {rollNo || "—"}
        </InfoRow>
      )}
      <InfoRow icon={Building2} label="Institution">
        {resolvedInstitution || "—"}
      </InfoRow>
      <InfoRow icon={isEmployee ? Briefcase : GraduationCap} label={deptLabel}>
        {departmentOrDesignation ? String(departmentOrDesignation) : "—"}
      </InfoRow>
      <InfoRow icon={Mail} label="Email">
        {row.email ? String(row.email) : "—"}
      </InfoRow>
      <InfoRow icon={Phone} label="Phone">
        {row.phone ? String(row.phone) : "—"}
      </InfoRow>
    </dl>
  );

  const panelOpen = !isCompact || profileOpen;

  return (
    <div className="flex w-full min-w-0 flex-col gap-3 pb-6 sm:gap-4">
      {backLink}

      {/* 1. Identity + academic performance summary */}
      <section aria-label="Trainee summary" className={cn(CARD, "form-enter overflow-hidden")}>
        <div className="flex items-start gap-3 p-4 sm:gap-4 sm:p-5">
          <Avatar
            initials={getInitials(fullName)}
            src={photoSrc}
            className="h-12 w-12 shrink-0 bg-[#FFF2ED] text-[15px] font-semibold text-[#FF6E40] sm:h-14 sm:w-14 sm:text-[17px]"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <h1 className="min-w-0 break-words text-[20px] font-semibold leading-7 tracking-tight text-[#0F172A] [overflow-wrap:anywhere] sm:text-[24px] sm:leading-8">
                {fullName}
              </h1>
              {row.status != null && <StatusBadge status={row.status} showDot />}
            </div>
            <p className="mt-0.5 break-words text-[13px] leading-5 text-[#64748B]">
              {regNo ? (
                <>
                  Reg. no. <span className="font-medium text-[#0F172A]">{regNo}</span>
                </>
              ) : (
                "Registration no. not available"
              )}
              {!isEmployee && rollNo && (
                <>
                  {" · "}Roll no. <span className="font-medium text-[#0F172A]">{rollNo}</span>
                </>
              )}
            </p>
            {(Boolean(departmentOrDesignation) || Boolean(resolvedInstitution)) && (
              <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px] leading-5 text-[#475569]">
                {Boolean(departmentOrDesignation) && (
                  <span className="inline-flex min-w-0 items-start gap-1.5">
                    {isEmployee ? (
                      <Briefcase className="mt-0.5 h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
                    ) : (
                      <GraduationCap className="mt-0.5 h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
                    )}
                    <span className="min-w-0 break-words [overflow-wrap:anywhere]">{String(departmentOrDesignation)}</span>
                  </span>
                )}
                {resolvedInstitution && (
                  <span className="inline-flex min-w-0 items-start gap-1.5">
                    <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
                    <span className="min-w-0 break-words [overflow-wrap:anywhere]">{resolvedInstitution}</span>
                  </span>
                )}
              </p>
            )}
          </div>
        </div>

        <dl className="grid grid-cols-3 divide-x divide-[#E5E7EB] border-t border-[#E5E7EB] bg-[#F8FAFC]">
          {metrics.map(({ label, value, note, icon: Icon }) => (
            <div key={label} className="flex min-w-0 items-center gap-3 px-3 py-3 sm:px-5">
              <span
                aria-hidden="true"
                className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-[6px] bg-white text-[#8C4438] ring-1 ring-[#E5E7EB] min-[480px]:flex"
              >
                <Icon className="h-[18px] w-[18px] stroke-[1.75]" />
              </span>
              <div className="min-w-0">
                <dt className="text-[12px] leading-4 text-[#64748B] [overflow-wrap:anywhere]">{label}</dt>
                <dd className="text-[20px] font-semibold leading-7 tabular-nums text-[#0F172A] sm:text-[24px] sm:leading-8">
                  {value}
                </dd>
                {note && <p className="text-[12px] leading-4 text-[#64748B]">{note}</p>}
              </div>
            </div>
          ))}
        </dl>
      </section>

      <div
        className={cn("grid items-start gap-3 sm:gap-4", twoColumn ? "grid-cols-[minmax(0,3fr)_minmax(0,7fr)]" : "grid-cols-1")}
      >
        {/* 2. Profile information (collapsible on phones; nothing is removed) */}
        <section aria-labelledby="profile-info-heading" className={cn(CARD, "form-enter [animation-delay:50ms]")}>
          {isCompact ? (
            <button
              type="button"
              aria-expanded={profileOpen}
              aria-controls="profile-info-body"
              onClick={() => setProfileOpen((v) => !v)}
              className="flex min-h-11 w-full items-center justify-between gap-2 rounded-[8px] px-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#FF6E40]/40"
            >
              <h2 id="profile-info-heading" className="text-[16px] font-semibold leading-6 text-[#0F172A]">
                Profile information
              </h2>
              <ChevronDown
                className={cn(
                  "h-4 w-4 shrink-0 text-[#64748B] transition-transform duration-200 motion-reduce:transition-none",
                  profileOpen && "rotate-180"
                )}
                aria-hidden="true"
              />
            </button>
          ) : (
            <div className="border-b border-[#F1F5F9] px-4 py-2.5 sm:px-5">
              <h2 id="profile-info-heading" className="text-[16px] font-semibold leading-6 text-[#0F172A]">
                Profile information
              </h2>
            </div>
          )}

          <Collapse open={panelOpen} id="profile-info-body">
            <div className={cn("px-4 sm:px-5", isCompact && "border-t border-[#F1F5F9]")}>
              {profileRows}
              {additionalFields.length > 0 && (
                <div className="border-t border-[#F1F5F9]">
                  <button
                    type="button"
                    aria-expanded={moreOpen}
                    aria-controls="profile-more-body"
                    onClick={() => setMoreOpen((v) => !v)}
                    className="-mx-2 flex min-h-11 w-[calc(100%+1rem)] items-center justify-between gap-2 rounded-[6px] px-2 text-left text-[13px] font-medium text-[#334155] transition-colors duration-150 hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6E40]/40 motion-reduce:transition-none sm:min-h-10"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <IdCard className="h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
                      <span className="min-w-0">
                        {isEmployee ? "Additional personal & employment details" : "Additional personal & academic details"}
                      </span>
                    </span>
                    <ChevronDown
                      className={cn(
                        "h-4 w-4 shrink-0 text-[#64748B] transition-transform duration-200 motion-reduce:transition-none",
                        moreOpen && "rotate-180"
                      )}
                      aria-hidden="true"
                    />
                  </button>
                  <Collapse open={moreOpen} id="profile-more-body">
                    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 pb-3 pt-1 min-[420px]:grid-cols-2">
                      {additionalFields.map((item) => (
                        <div key={item.label} className="min-w-0">
                          <dt className="text-[12px] font-medium leading-4 text-[#64748B]">{item.label}</dt>
                          <dd className="mt-0.5 break-words text-[14px] font-medium leading-5 text-[#0F172A] [overflow-wrap:anywhere]">
                            {item.value}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </Collapse>
                </div>
              )}
            </div>
          </Collapse>
        </section>

        <div className="min-w-0 space-y-3 sm:space-y-4">
          {/* 3. Course enrolments */}
          <section aria-labelledby="enrolments-heading" className={cn(CARD, "form-enter [animation-delay:90ms]")}>
            <div className="flex items-center justify-between gap-3 border-b border-[#F1F5F9] px-4 py-2.5 sm:px-5">
              <h2 id="enrolments-heading" className="text-[16px] font-semibold leading-6 text-[#0F172A]">
                Course enrolments
              </h2>
              <span className="shrink-0 text-[13px] tabular-nums text-[#64748B]">
                {batches.length} {batches.length === 1 ? "enrolment" : "enrolments"}
              </span>
            </div>
            {batches.length === 0 ? (
              <p className="px-4 py-4 text-[13px] text-[#64748B] sm:px-5">Not enrolled in any of your batches.</p>
            ) : (
              <ul className="divide-y divide-[#F1F5F9]">
                {batches.map((b) => {
                  const targetHref = b.courseId
                    ? `/trainer/courses/${encodeURIComponent(b.courseId)}${
                        b.institutionId ? `?institutionId=${encodeURIComponent(b.institutionId)}` : ""
                      }`
                    : `/trainer/batches/${encodeURIComponent(b.batchId)}`;
                  const enrolStatus = b.enrollmentStatus ?? b.status;
                  return (
                    <li key={`${b.batchId}-${b.courseId ?? ""}`}>
                      <Link
                        href={targetHref}
                        className="group flex min-h-14 items-center gap-3 px-4 py-3 transition-colors duration-150 hover:bg-[#F8FAFC] focus-visible:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#FF6E40]/40 motion-reduce:transition-none sm:px-5"
                      >
                        <span
                          aria-hidden="true"
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] bg-[#FFF2ED] text-[#FF6E40]"
                        >
                          <BookOpen className="h-[18px] w-[18px]" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block break-words text-[14px] font-semibold leading-5 text-[#0F172A] [overflow-wrap:anywhere]">
                            {b.courseName || "—"}
                          </span>
                          <span className="block break-words text-[13px] leading-5 text-[#64748B] [overflow-wrap:anywhere]">
                            {b.batchName || "—"}
                            {b.institutionName ? ` · ${b.institutionName}` : ""}
                          </span>
                        </span>
                        {enrolStatus && (
                          <span className="hidden shrink-0 min-[400px]:inline-flex">
                            <StatusBadge status={enrolStatus} className="text-[12px]" />
                          </span>
                        )}
                        <span className="inline-flex shrink-0 items-center gap-1 text-[13px] font-medium text-[#FF6E40] transition-colors duration-150 group-hover:text-[#E5552A] motion-reduce:transition-none">
                          <span className="max-[479px]:sr-only">{b.courseId ? "View course" : "View batch"}</span>
                          <ArrowUpRight
                            className="h-4 w-4 transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:transform-none"
                            aria-hidden="true"
                          />
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* 4. Academic records */}
          {hasTabs && (
            <section
              aria-labelledby="academic-records-heading"
              className={cn(
                CARD,
                "form-enter overflow-hidden [animation-delay:130ms] [&_.ag-header-cell-text]:text-[12.5px] [&_.ag-header-cell-text]:font-medium [&_.ag-header-cell-text]:text-[#64748B] [&_.ag-center-aligned-header_.ag-header-cell-label]:justify-center [&_.ag-center-aligned-header_.ag-header-cell-label]:text-center"
              )}
            >
              <div className="px-4 pb-0 pt-2.5 sm:px-5">
                <h2 id="academic-records-heading" className="text-[16px] font-semibold leading-6 text-[#0F172A]">
                  Academic records
                </h2>
              </div>
              <Tabs value={tab} onValueChange={setTab}>
                <TabsList
                  ref={tabsRef}
                  aria-label="Trainee academic records"
                  className="gap-1 border-b border-[#E5E7EB] bg-transparent px-2 sm:px-4 [&::-webkit-scrollbar]:hidden [scrollbar-width:none]"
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
              <TabsContent value="attendance" className="tab-fade mt-0">
                <RelatedList
                  label="Attendance"
                  path="/attendance/records"
                  params={{ traineeId: id }}
                  rowHeight={48}
                  compactBelow={COMPACT_BELOW}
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
                <TabsContent value="quizzes" className="tab-fade mt-0">
                  <RelatedList
                    label="Quiz submissions"
                    path="/assessment-submissions"
                    params={{ traineeId: id, assessmentType: "QUIZ" }}
                    rowHeight={48}
                  compactBelow={COMPACT_BELOW}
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

                <TabsContent value="assignments" className="tab-fade mt-0">
                  <RelatedList
                    label="Assignments"
                    path={`/trainees/${encodeURIComponent(id)}/assignments`}
                    rowHeight={48}
                  compactBelow={COMPACT_BELOW}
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
              <TabsContent value="certificates" className="tab-fade mt-0">
                <RelatedList
                  label="Certificates"
                  path="/certificates"
                  params={{ traineeId: id }}
                  rowHeight={48}
                  compactBelow={COMPACT_BELOW}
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
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
