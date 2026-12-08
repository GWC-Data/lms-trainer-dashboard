"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Building2,
  Calendar,
  CalendarClock,
  ClipboardList,
  ExternalLink,
  FileText,
  FolderOpen,
  Layers,
  Link as LinkIcon,
  PencilLine,
  SearchX,
  UserCheck,
  Users,
} from "lucide-react";
import { StatusBadge, humanize } from "@/components/data/StatusBadge";
import type { Column } from "@/components/data/DataTable";
import { Button } from "@/components/ui/Button";
import { formatFileSize } from "@/components/ui/FileDropzone";
import { Input } from "@/components/ui/Input";
import { Skeleton } from "@/components/ui/Skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatTime12 } from "@/components/ui/time-input";
import { formatValue } from "@/features/detail/columns";
import RelatedList from "@/features/detail/RelatedList";
import type { Envelope } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { resolveBatchStatus } from "@/lib/batchStatus";
import { parseApiError } from "@/lib/apiErrors";
import { assessmentHref, materialHref, traineeHref } from "@/features/detail/rowLinks";
import { usePublishCrumbTitle } from "@/lib/crumbTitles";
import { formatDateOnly } from "@/lib/dateOnly";
import { deduplicatedGet } from "@/services/api/apiClient";
import { useAppSelector } from "@/store/hooks";

const fullNameOf = (row: Row): string =>
  [row.firstName, row.lastName].filter(Boolean).join(" ") ||
  String(row.traineeName ?? row.email ?? "—");

const formatPercentValue = (value: unknown): { text: string; num: number } | null => {
  if (value == null || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  const rounded = Number.isInteger(n) ? n : Number(n.toFixed(1));
  return { text: `${rounded}%`, num: rounded };
};

const materialMeta = (row: Row): string => {
  const parts: string[] = [];
  if (row.fileName) parts.push(String(row.fileName));
  if (typeof row.sizeBytes === "number" && row.sizeBytes > 0) {
    parts.push(formatFileSize(row.sizeBytes));
  }
  if (parts.length > 0) return parts.join(" · ");
  return row.description ? String(row.description) : "";
};

function CompactEmptyState({
  icon: Icon,
  title,
  hint,
  tone = "neutral",
  action,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  hint: string;
  tone?: "coral" | "neutral";
  action?: React.ReactNode;
}) {
  return (
    <div className="p-4">
      <div className="flex flex-col items-center justify-center rounded-[8px] border border-dashed border-[#E2E8F0] bg-[#F8FAFC]/70 px-6 py-8 text-center">
        <span
          className={`mb-3 flex h-11 w-11 items-center justify-center rounded-[10px] border ${
            tone === "coral"
              ? "border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]"
              : "border-[#E5E7EB] bg-white text-[#64748B]"
          }`}
        >
          <Icon className="h-5 w-5 stroke-[1.75]" aria-hidden="true" />
        </span>
        <p className="text-[14.5px] font-semibold leading-5 text-[#142B49]">{title}</p>
        <p className="mt-1.5 max-w-sm text-[13px] font-normal leading-[19px] text-[#64748B]">{hint}</p>
        {action && <div className="mt-4">{action}</div>}
      </div>
    </div>
  );
}

export default function BatchDetailView({ id }: { id: string }) {
  const permissions = useAppSelector((state) => state.auth.user?.permissions ?? []);
  const [batch, setBatch] = useState<Row | null>(null);
  const [error, setError] = useState("");
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  const [tick, setTick] = useState(0);

  const [traineeTotal, setTraineeTotal] = useState<number | null>(null);
  const [traineeSearch, setTraineeSearch] = useState("");
  const [traineeTerm, setTraineeTerm] = useState("");

  useEffect(() => {
    const next = traineeSearch.trim();
    const resolved = next.length >= 2 ? next : "";
    if (resolved === traineeTerm) return;
    const timer = setTimeout(() => setTraineeTerm(resolved), 400);
    return () => clearTimeout(timer);
  }, [traineeSearch, traineeTerm]);

  useEffect(() => {
    let cancelled = false;
    setBatch(null);
    setError("");
    setErrorStatus(null);
    setTraineeTotal(null);
    deduplicatedGet<Envelope<Row>>(`/batches/${encodeURIComponent(id)}`)
      .then((env) => {
        if (!cancelled) setBatch(env.data);
      })
      .catch((cause) => {
        if (!cancelled) {
          const parsed = parseApiError(cause, "Unable to load this batch.");
          setErrorStatus(parsed.status);
          setError(
            parsed.status === 400 || parsed.status === 404
              ? "This batch was not found, or you are not assigned to it."
              : parsed.message
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [id, tick]);

  usePublishCrumbTitle(id, batch ? String(batch.name ?? "") : undefined);

  const handleTraineeTotal = useCallback(
    (total: number) => {
      if (!traineeTerm) {
        setTraineeTotal((prev) => (prev === total ? prev : total));
      }
    },
    [traineeTerm]
  );

  const traineeColumns: Column[] = useMemo(
    () => [
      {
        key: "name",
        header: "Trainee",
        minWidth: 225,
        flex: 4,
        tooltipValue: (row) => {
          const name = fullNameOf(row);
          const email = row.email ? String(row.email) : "";
          return email ? `${name} · ${email}` : name;
        },
        cell: (row) => {
          const name = fullNameOf(row);
          const email = row.email ? String(row.email) : "";
          // The roster rows are ENROLMENTS: `id` is the enrolment, `traineeId` is the user to open a profile for.
          const traineeId = row.traineeId ? String(row.traineeId) : "";
          const body = (
            <div className="w-full min-w-0">
              <p className="truncate text-[13px] font-medium leading-[18px] text-[#142B49]">
                {name}
              </p>
              {email && (
                <p className="mt-0.5 truncate text-[12px] font-normal leading-4 text-[#64748B]">
                  {email}
                </p>
              )}
            </div>
          );
          return traineeId ? (
            <Link
              href={`/trainer/trainees/${encodeURIComponent(traineeId)}`}
              className="block w-full min-w-0 rounded-[6px] hover:text-[#8C4438] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
            >
              {body}
            </Link>
          ) : (
            body
          );
        },
      },
      {
        key: "registrationNumber",
        header: "Registration no.",
        minWidth: 145,
        flex: 2.3,
        tooltipValue: (row) =>
          row.registrationNumber ? String(row.registrationNumber) : undefined,
        cell: (row) => {
          const reg = row.registrationNumber ? String(row.registrationNumber) : "";
          return (
            <span className="block w-full truncate text-[13px] font-normal text-[#334155] tabular-nums">
              {reg || "—"}
            </span>
          );
        },
      },
      {
        key: "attendancePct",
        header: "Attendance",
        align: "right",
        minWidth: 100,
        flex: 1.3,
        cell: (row) => {
          // Null means nothing was recorded for this enrolment - "No data", not 0% attended.
          const parsed = formatPercentValue(row.attendancePct);
          if (!parsed) return <span className="text-[12.5px] font-normal text-[#64748B]">No data</span>;
          const colorClass =
            parsed.num >= 75
              ? "text-emerald-700"
              : parsed.num < 50
                ? "text-amber-700"
                : "text-[#142B49]";
          return (
            <span className={`text-[13px] font-medium tabular-nums ${colorClass}`}>
              {parsed.text}
            </span>
          );
        },
      },
      {
        key: "overallProgressPct",
        header: "Progress",
        align: "right",
        minWidth: 94,
        flex: 1.3,
        cell: (row) => {
          const parsed = formatPercentValue(row.progressPct ?? row.overallProgressPct);
          if (!parsed) return <span className="text-[13px] font-normal text-[#64748B]">—</span>;
          return (
            <span className="text-[13px] font-medium text-[#142B49] tabular-nums">
              {parsed.text}
            </span>
          );
        },
      },
      {
        // Enrolment status (ACTIVE / COMPLETED ...) - what puts the trainee on this roster.
        key: "status",
        header: "Enrollment",
        align: "left",
        minWidth: 108,
        flex: 1.1,
        cell: (row) => <StatusBadge status={row.status} showDot className="h-[22px] px-2 text-[11.5px]" />,
      },
      {
        // Account status (ACTIVE / PENDING_ACTIVATION ...) - separate from the enrolment and never hides the trainee.
        key: "accountStatus",
        header: "Account",
        align: "left",
        minWidth: 176,
        flex: 1.2,
        cell: (row) =>
          row.accountStatus ? (
            <StatusBadge status={row.accountStatus} showDot className="h-[22px] px-2 text-[11.5px]" />
          ) : (
            <span className="text-[13px] text-[#64748B]">—</span>
          ),
      },
    ],
    []
  );

  const sessionColumns: Column[] = useMemo(
    () => [
      {
        key: "topic",
        header: "Session",
        minWidth: 220,
        flex: 1.8,
        tooltipValue: (row) => {
          const topic = String(row.topic || "Class session");
          const notes = row.notes ? String(row.notes) : "";
          return notes ? `${topic} — ${notes}` : topic;
        },
        cell: (row) => {
          const topic = String(row.topic || "Class session");
          const notes = row.notes ? String(row.notes) : "";
          return (
            <div className="flex w-full min-w-0 items-center gap-2.5">
              <span
                aria-hidden="true"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] bg-[#FDF3F0] text-[#DE896A]"
              >
                <CalendarClock className="h-4 w-4 stroke-[1.75]" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-medium leading-[18px] text-[#142B49]">
                  {topic}
                </p>
                {notes && (
                  <p className="mt-0.5 truncate text-[12px] font-normal leading-4 text-[#64748B]">
                    {notes}
                  </p>
                )}
              </div>
            </div>
          );
        },
      },
      {
        key: "sessionDate",
        header: "Date & time",
        minWidth: 155,
        flex: 1.15,
        cell: (row) => {
          const date = formatDateOnly(row.sessionDate) || "—";
          const start = formatTime12(String(row.startTime ?? ""));
          const end = row.endTime ? formatTime12(String(row.endTime)) : "";
          const timeText = start ? (end ? `${start} – ${end}` : start) : "";
          return (
            <div className="min-w-0">
              <p className="truncate text-[13px] font-normal leading-[18px] text-[#142B49] tabular-nums">
                {date}
              </p>
              {timeText && (
                <p className="mt-0.5 truncate text-[12px] font-normal leading-4 text-[#64748B] tabular-nums">
                  {timeText}
                </p>
              )}
            </div>
          );
        },
      },
      {
        key: "attendance",
        header: "Attendance",
        align: "right",
        minWidth: 112,
        maxWidth: 146,
        flex: 0.75,
        tooltipValue: (row) =>
          `${Number(row.presentCount ?? 0)} present · ${Number(row.markedCount ?? 0)} marked`,
        cell: (row) => {
          const present = Number(row.presentCount ?? 0);
          const marked = Number(row.markedCount ?? 0);
          return (
            <div className="text-right tabular-nums">
              <p className="text-[13px] font-medium leading-[18px] text-[#142B49]">
                {present} / {marked}
              </p>
              <p className="text-[11.5px] font-normal leading-4 text-[#64748B]">
                present / marked
              </p>
            </div>
          );
        },
      },
      {
        key: "status",
        header: "Status",
        align: "left",
        minWidth: 108,
        maxWidth: 130,
        flex: 0.7,
        cell: (row) => <StatusBadge status={row.status} showDot />,
      },
    ],
    []
  );

  const attendanceColumns: Column[] = useMemo(
    () => [
      {
        key: "name",
        header: "Trainee",
        minWidth: 185,
        flex: 1.5,
        tooltipValue: (row) => fullNameOf(row),
        cell: (row) => {
          const name = fullNameOf(row);
          return (
            <span className="block w-full truncate text-[13px] font-medium text-[#142B49]">
              {name}
            </span>
          );
        },
      },
      {
        key: "registrationNumber",
        header: "Registration no.",
        minWidth: 135,
        maxWidth: 170,
        flex: 0.9,
        tooltipValue: (row) =>
          row.registrationNumber ? String(row.registrationNumber) : undefined,
        cell: (row) => {
          const reg = row.registrationNumber ? String(row.registrationNumber) : "";
          return (
            <span className="block w-full truncate text-[13px] font-normal text-[#64748B] tabular-nums">
              {reg || "—"}
            </span>
          );
        },
      },
      {
        key: "topic",
        header: "Session",
        minWidth: 175,
        flex: 1.4,
        tooltipValue: (row) => String(row.topic || "Class session"),
        cell: (row) => {
          const topic = String(row.topic || "Class session");
          return (
            <span className="block w-full truncate text-[13px] font-normal text-[#142B49]">
              {topic}
            </span>
          );
        },
      },
      {
        key: "sessionDate",
        header: "Date",
        minWidth: 112,
        maxWidth: 134,
        flex: 0.75,
        cell: (row) => (
          <span className="whitespace-nowrap text-[13px] font-normal text-[#142B49] tabular-nums">
            {formatDateOnly(row.sessionDate) || "—"}
          </span>
        ),
      },
      {
        key: "status",
        header: "Attendance",
        align: "left",
        minWidth: 112,
        maxWidth: 134,
        flex: 0.7,
        cell: (row) => <StatusBadge status={row.status} showDot />,
      },
    ],
    []
  );

  const assessmentColumns: Column[] = useMemo(
    () => [
      {
        key: "title",
        header: "Assessment",
        minWidth: 230,
        flex: 2.0,
        tooltipValue: (row) => (row.title ? String(row.title) : undefined),
        cell: (row) => {
          const title = String(row.title ?? "—");
          const isAssignment = String(row.type ?? "").toUpperCase() === "ASSIGNMENT";
          return (
            <div className="flex w-full min-w-0 items-center gap-2.5">
              <span
                aria-hidden="true"
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] ${
                  isAssignment ? "bg-[#FDF3F0] text-[#DE896A]" : "bg-sky-50 text-sky-600"
                }`}
              >
                {isAssignment ? (
                  <PencilLine className="h-4 w-4 stroke-[1.75]" />
                ) : (
                  <ClipboardList className="h-4 w-4 stroke-[1.75]" />
                )}
              </span>
              <Link
                href={assessmentHref(row)}
                className="min-w-0 truncate rounded-sm text-[13px] font-medium text-[#142B49] transition-colors hover:text-[#8C4438] no-underline hover:no-underline focus:no-underline focus-visible:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
              >
                {title}
              </Link>
            </div>
          );
        },
      },
      {
        key: "type",
        header: "Type",
        minWidth: 104,
        maxWidth: 130,
        flex: 0.75,
        cell: (row) => (
          <span className="truncate text-[13px] font-normal text-[#475569]">
            {row.type ? humanize(String(row.type)) : "—"}
          </span>
        ),
      },
      {
        key: "totalMarks",
        header: "Max marks",
        align: "right",
        minWidth: 96,
        maxWidth: 120,
        flex: 0.65,
        cell: (row) => {
          const val = formatValue("number", row, "totalMarks");
          return (
            <span className="text-[13px] font-medium text-[#142B49] tabular-nums">{val}</span>
          );
        },
      },
      {
        key: "scheduledEnd",
        header: "Deadline",
        minWidth: 118,
        maxWidth: 145,
        flex: 0.8,
        cell: (row) => {
          const date = formatDateOnly(row.scheduledEnd);
          return date ? (
            <span className="whitespace-nowrap text-[13px] font-normal text-[#142B49] tabular-nums">
              {date}
            </span>
          ) : (
            <span className="text-[13px] font-normal text-[#64748B]">—</span>
          );
        },
      },
      {
        key: "status",
        header: "Status",
        align: "left",
        minWidth: 110,
        maxWidth: 132,
        flex: 0.7,
        cell: (row) => <StatusBadge status={row.status} showDot />,
      },
    ],
    []
  );

  const materialColumns: Column[] = useMemo(
    () => [
      {
        key: "title",
        header: "Material",
        minWidth: 230,
        flex: 2.0,
        tooltipValue: (row) => {
          const title = String(row.title ?? "");
          const meta = materialMeta(row);
          return meta ? `${title} — ${meta}` : title;
        },
        cell: (row) => {
          const title = String(row.title ?? "—");
          const isLink = String(row.type ?? "").toUpperCase() === "LINK";
          const meta = materialMeta(row);
          return (
            <div className="flex w-full min-w-0 items-center gap-2.5">
              <span
                aria-hidden="true"
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] ${
                  isLink ? "bg-sky-50 text-sky-600" : "bg-[#F4F5F7] text-[#64748B]"
                }`}
              >
                {isLink ? (
                  <LinkIcon className="h-4 w-4 stroke-[1.75]" />
                ) : (
                  <FileText className="h-4 w-4 stroke-[1.75]" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <Link
                  href={materialHref(row)}
                  className="block truncate rounded-sm text-[13px] font-medium leading-[18px] text-[#142B49] transition-colors hover:text-[#8C4438] no-underline hover:no-underline focus:no-underline focus-visible:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
                >
                  {title}
                </Link>
                {meta && (
                  <p className="mt-0.5 truncate text-[12px] font-normal leading-4 text-[#64748B]">
                    {meta}
                  </p>
                )}
              </div>
            </div>
          );
        },
      },
      {
        key: "type",
        header: "Type",
        minWidth: 92,
        maxWidth: 116,
        flex: 0.65,
        cell: (row) => (
          <span className="truncate text-[13px] font-normal text-[#475569]">
            {row.type ? humanize(String(row.type)) : "—"}
          </span>
        ),
      },
      {
        key: "courseName",
        header: "Course",
        minWidth: 140,
        flex: 1.1,
        tooltipValue: (row) => (row.courseName ? String(row.courseName) : undefined),
        cell: (row) => {
          const course = row.courseName ? String(row.courseName) : "—";
          return (
            <span className="block w-full truncate text-[13px] font-normal text-[#142B49]">
              {course}
            </span>
          );
        },
      },
      {
        key: "status",
        header: "Status",
        align: "left",
        minWidth: 108,
        maxWidth: 130,
        flex: 0.65,
        cell: (row) => <StatusBadge status={row.status} showDot />,
      },
    ],
    []
  );

  const backNav = (
    <Link
      href="/trainer/batches"
      className="group inline-flex w-fit items-center gap-1.5 rounded-[6px] text-[13px] font-medium leading-5 text-[#8C4438] transition-colors duration-150 hover:text-[#3F1C16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
    >
      <ArrowLeft
        className="h-4 w-4 shrink-0 transition-transform duration-150 group-hover:-translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:transform-none"
        aria-hidden="true"
      />
      All batches
    </Link>
  );

  if (error) {
    return (
      <div className="space-y-3.5">
        {backNav}
        <div
          role="alert"
          className="flex flex-col items-start gap-3 rounded-[8px] border border-[#E5E7EB] bg-white p-4"
        >
          <p className="text-[13px] text-destructive">{error}</p>
          {errorStatus !== 400 && errorStatus !== 404 && (
            <Button variant="outline" size="sm" onClick={() => setTick((v) => v + 1)}>
              Try again
            </Button>
          )}
        </div>
      </div>
    );
  }

  if (!batch) {
    return (
      <div className="space-y-3.5" role="status" aria-label="Loading batch details">
        {backNav}
        <div className="space-y-4 rounded-[8px] border border-[#E5E7EB] bg-white p-5">
          <div className="flex items-start gap-3.5">
            <Skeleton className="h-10 w-10 shrink-0 rounded-[8px]" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-6 w-56 max-w-full rounded-[6px]" />
              <div className="flex flex-wrap gap-2">
                <Skeleton className="h-6 w-64 max-w-full rounded-[6px]" />
                <Skeleton className="h-6 w-32 rounded-[6px]" />
              </div>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 border-t border-[#F1F5F9] pt-4 sm:grid-cols-3">
            <Skeleton className="h-14 w-full rounded-[6px]" />
            <Skeleton className="h-14 w-full rounded-[6px]" />
            <Skeleton className="h-14 w-full rounded-[6px]" />
          </div>
        </div>
        <div className="overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white">
          <div className="border-b border-[#E5E7EB] bg-[#F8FAFC] px-4 py-2.5">
            <Skeleton className="h-9 w-96 max-w-full rounded-[6px]" />
          </div>
          <div className="p-4">
            <Skeleton className="h-44 w-full rounded-[8px]" />
          </div>
        </div>
      </div>
    );
  }

  const batchName = String(batch.name ?? "—");
  const courseName = String(batch.courseName ?? "").trim();
  const institutionName = String(batch.institutionName ?? "").trim();
  const code = String(batch.code ?? "").trim();

  const startDate = formatDateOnly(batch.startDate) || "—";
  const endDate = formatDateOnly(batch.endDate) || "—";

  const enrolledCount =
    batch.enrolledCount != null && Number.isFinite(Number(batch.enrolledCount))
      ? Number(batch.enrolledCount)
      : traineeTotal;

  const canCreateAttendance = permissions.includes("attendance:create");

  const tabs = [
    {
      id: "trainees",
      label: "Trainees",
      icon: Users,
      permission: "trainee:read",
      content: (
        <RelatedList
          label="Trainees"
          path={`/batches/${encodeURIComponent(id)}/trainees`}
          params={{ search: traineeTerm || undefined }}
          columns={traineeColumns}
          rowHref={(row) => (row.traineeId ? traineeHref(row) : undefined)}
          rowHeight={52}
          containerClassName="border-0 rounded-none"
          footerClassName="min-h-[42px] px-4 py-2"
          onTotalRecordsChange={handleTraineeTotal}
          toolbar={
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="w-full sm:w-[300px]">
                <label htmlFor="batch-trainees-search" className="sr-only">
                  Search trainees in batch
                </label>
                <Input
                  id="batch-trainees-search"
                  type="search"
                  placeholder="Search trainees..."
                  value={traineeSearch}
                  onChange={(e) => setTraineeSearch(e.target.value)}
                  className="h-9 rounded-[6px] text-[13px]"
                />
              </div>
            </div>
          }
          emptyTitle={traineeTerm ? "No matching trainees" : "No trainees enrolled"}
          emptyHint={
            traineeTerm
              ? "Try adjusting or clearing your search query."
              : "No trainees are currently enrolled in this batch."
          }
          emptyState={
            <CompactEmptyState
              icon={traineeTerm ? SearchX : Users}
              title={traineeTerm ? "No matching trainees" : "No trainees enrolled"}
              hint={
                traineeTerm
                  ? "Try adjusting or clearing your search query."
                  : "No trainees are currently enrolled in this batch."
              }
              action={
                traineeTerm ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setTraineeSearch("");
                      setTraineeTerm("");
                    }}
                  >
                    Clear search
                  </Button>
                ) : undefined
              }
            />
          }
        />
      ),
    },
    {
      id: "sessions",
      label: "Sessions",
      icon: CalendarClock,
      permission: "attendance:read",
      content: (
        <RelatedList
          label="Sessions"
          path="/attendance/sessions"
          params={{ batchId: id }}
          columns={sessionColumns}
          rowHeight={52}
          containerClassName="border-0 rounded-none"
          footerClassName="min-h-[42px] px-4 py-2"
          actionsHeaderClass="[&_.ag-header-cell-label]:justify-end"
          actionsWidth={canCreateAttendance ? 156 : 140}
          actionsMinWidth={132}
          actions={(row) => {
            const status = String(row.status ?? "").toUpperCase();
            if (status === "CANCELLED") return null;
            const closed = status === "CLOSED";
            const label = canCreateAttendance && !closed ? "Take attendance" : "View attendance";
            return (
              <Button
                asChild
                variant="ghost"
                size="sm"
                className="h-[30px] rounded-[6px] px-2.5 text-[12.5px] font-medium text-[#8C4438] hover:bg-[#FDF3F0] hover:text-[#3F1C16]"
              >
                <Link href="/trainer/attendance">
                  <span>{label}</span>
                  <ArrowRight className="ml-1 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </Link>
              </Button>
            );
          }}
          emptyTitle="No class sessions scheduled"
          emptyHint="Class sessions created for this batch will appear here."
          emptyState={
            <CompactEmptyState
              icon={CalendarClock}
              tone="coral"
              title="No class sessions scheduled"
              hint="Class sessions created for this batch will appear here."
              action={
                canCreateAttendance ? (
                  <Button
                    asChild
                    size="sm"
                    className="h-9 rounded-[6px] px-4 text-[13px] font-medium"
                  >
                    <Link href="/trainer/attendance">
                      <span>Take attendance</span>
                      <ArrowRight className="ml-1.5 h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </Button>
                ) : undefined
              }
            />
          }
        />
      ),
    },
    {
      id: "attendance",
      label: "Attendance",
      icon: UserCheck,
      permission: "attendance:read",
      content: (
        <RelatedList
          label="Attendance"
          path="/attendance/records"
          params={{ batchId: id }}
          columns={attendanceColumns}
          rowHeight={46}
          containerClassName="border-0 rounded-none"
          footerClassName="min-h-[42px] px-4 py-2"
          emptyTitle="No attendance records"
          emptyHint="Attendance records appear after attendance is saved for a session."
          emptyState={
            <CompactEmptyState
              icon={UserCheck}
              title="No attendance records"
              hint="Attendance records appear after attendance is saved for a session."
            />
          }
        />
      ),
    },
    {
      id: "assessments",
      label: "Assessments",
      icon: ClipboardList,
      permission: "assessment:read",
      content: (
        <RelatedList
          label="Assessments"
          path="/assessments"
          params={{ batchId: id }}
          columns={assessmentColumns}
          rowHref={assessmentHref}
          rowHeight={46}
          containerClassName="border-0 rounded-none"
          footerClassName="min-h-[42px] px-4 py-2"
          emptyTitle="No assessments available"
          emptyHint="Quizzes and assignments assigned to this batch will appear here."
          emptyState={
            <CompactEmptyState
              icon={ClipboardList}
              title="No assessments available"
              hint="Quizzes and assignments assigned to this batch will appear here."
            />
          }
        />
      ),
    },
    {
      id: "materials",
      label: "Materials",
      icon: FolderOpen,
      permission: "material:read",
      content: (
        <RelatedList
          label="Materials"
          path="/materials"
          params={{ batchId: id }}
          columns={materialColumns}
          rowHref={materialHref}
          rowHeight={52}
          containerClassName="border-0 rounded-none"
          footerClassName="min-h-[42px] px-4 py-2"
          actionsHeaderClass="[&_.ag-header-cell-label]:justify-end"
          actionsWidth={102}
          actionsMinWidth={96}
          actions={(row) => {
            const canOpen =
              typeof row.externalUrl === "string" && /^https?:\/\//i.test(row.externalUrl);
            if (!canOpen) return null;
            return (
              <Button
                asChild
                variant="outline"
                size="sm"
                className="h-[30px] rounded-[6px] px-2.5 text-[12.5px] font-medium"
              >
                <a
                  href={String(row.externalUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Open ${String(row.title ?? "material")} in a new tab`}
                >
                  <ExternalLink className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                  Open
                </a>
              </Button>
            );
          }}
          emptyTitle="No learning materials available"
          emptyHint="Documents and links shared with this batch will appear here."
          emptyState={
            <CompactEmptyState
              icon={FolderOpen}
              title="No learning materials available"
              hint="Documents and links shared with this batch will appear here."
            />
          }
        />
      ),
    },
  ];

  const visibleTabs = tabs.filter((tab) => !tab.permission || permissions.includes(tab.permission));

  return (
    <div className="flex w-full min-w-0 flex-col gap-3.5">
      {backNav}

      {/* Batch Overview Card */}
      <section
        aria-label="Batch overview"
        className="rounded-[8px] border border-[#E5E7EB] bg-white p-5"
      >
        <div className="flex flex-col gap-3.5 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-3.5">
            <div
              aria-hidden="true"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] border border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]"
            >
              <Layers className="h-5 w-5 stroke-[1.75]" />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="min-w-0 break-words text-[20px] font-semibold leading-7 tracking-tight text-[#142B49] sm:text-[22px]">
                  {batchName}
                </h1>
                {code && (
                  <span
                    className="inline-flex max-w-full items-center truncate rounded-[5px] border border-[#E5E7EB] bg-[#F8FAFC] px-2 py-0.5 text-[11.5px] font-medium leading-4 text-[#64748B] tabular-nums"
                    title={`Batch code: ${code}`}
                  >
                    {code}
                  </span>
                )}
              </div>

              {(institutionName || courseName) && (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px] leading-5">
                  {institutionName && (
                    <span className="inline-flex min-w-0 items-center gap-1.5 rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-2.5 py-1 text-[12.5px] font-medium text-[#142B49]">
                      <Building2 className="h-3.5 w-3.5 shrink-0 text-[#DE896A]" aria-hidden="true" />
                      <span className="min-w-0 break-words">{institutionName}</span>
                    </span>
                  )}
                  {courseName && (
                    <span className="inline-flex min-w-0 items-center gap-1.5 rounded-[6px] border border-[#E5E7EB] bg-white px-2.5 py-1 text-[12.5px] font-medium text-[#475569]">
                      <BookOpen className="h-3.5 w-3.5 shrink-0 text-[#64748B]" aria-hidden="true" />
                      <span className="min-w-0 break-words">{courseName}</span>
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          {resolveBatchStatus(batch) !== "" && (
            <div className="shrink-0 self-start">
              <StatusBadge status={resolveBatchStatus(batch)} showDot />
            </div>
          )}
        </div>

        {/* Summary Metrics Strip */}
        <dl className="mt-4 grid grid-cols-1 gap-3 border-t border-[#F1F5F9] pt-4 sm:grid-cols-3">
          <div className="flex items-center gap-3 rounded-[6px] border border-[#E5E7EB]/80 bg-[#F8FAFC]/70 px-3.5 py-2.5">
            <span
              aria-hidden="true"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] border border-[#E5E7EB] bg-white text-[#64748B]"
            >
              <Calendar className="h-4 w-4 stroke-[1.75]" />
            </span>
            <div className="min-w-0">
              <dt className="text-[12px] font-medium leading-4 text-[#64748B]">Start date</dt>
              <dd className="mt-0.5 text-[14px] font-semibold leading-5 text-[#142B49] tabular-nums">
                {startDate}
              </dd>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-[6px] border border-[#E5E7EB]/80 bg-[#F8FAFC]/70 px-3.5 py-2.5">
            <span
              aria-hidden="true"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] border border-[#E5E7EB] bg-white text-[#64748B]"
            >
              <Calendar className="h-4 w-4 stroke-[1.75]" />
            </span>
            <div className="min-w-0">
              <dt className="text-[12px] font-medium leading-4 text-[#64748B]">End date</dt>
              <dd className="mt-0.5 text-[14px] font-semibold leading-5 text-[#142B49] tabular-nums">
                {endDate}
              </dd>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-[6px] border border-[#E5E7EB]/80 bg-[#F8FAFC]/70 px-3.5 py-2.5">
            <span
              aria-hidden="true"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] border border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]"
            >
              <Users className="h-4 w-4 stroke-[1.75]" />
            </span>
            <div className="min-w-0">
              <dt className="text-[12px] font-medium leading-4 text-[#64748B]">
                Enrolled trainees
              </dt>
              <dd className="mt-0.5 text-[14px] font-semibold leading-5 text-[#142B49] tabular-nums">
                {enrolledCount ?? "—"}
              </dd>
            </div>
          </div>
        </dl>
      </section>

      {/* Unified Tab Workspace */}
      {visibleTabs.length > 0 && (
        <section
          aria-label="Batch records"
          className="overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white"
        >
          <Tabs defaultValue={visibleTabs[0].id} className="w-full">
            <TabsList
              aria-label="Batch workspace sections"
              className="gap-1.5 overflow-x-auto border-b border-[#E5E7EB] bg-[#F8FAFC] px-3 py-2 [scrollbar-width:none] sm:px-4 [&::-webkit-scrollbar]:hidden"
            >
              {visibleTabs.map((tab) => {
                const TabIcon = tab.icon;
                return (
                  <TabsTrigger
                    key={tab.id}
                    value={tab.id}
                    className="h-9 shrink-0 items-center gap-2 rounded-[6px] border-b-0 px-3.5 py-0 text-[13px] font-medium text-[#64748B] transition-colors hover:bg-white/80 hover:text-[#142B49] focus-visible:ring-2 focus-visible:ring-[#DE896A] data-[state=active]:border-transparent data-[state=active]:bg-white data-[state=active]:font-semibold data-[state=active]:text-[#142B49] data-[state=active]:shadow-xs data-[state=active]:ring-1 data-[state=active]:ring-[#E5E7EB] [&>svg]:text-[#64748B] data-[state=active]:[&>svg]:text-[#DE896A]"
                  >
                    <TabIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{tab.label}</span>
                  </TabsTrigger>
                );
              })}
            </TabsList>

            {visibleTabs.map((tab) => (
              <TabsContent key={tab.id} value={tab.id} className="loader-fade-in mt-0">
                {tab.content}
              </TabsContent>
            ))}
          </Tabs>
        </section>
      )}
    </div>
  );
}
