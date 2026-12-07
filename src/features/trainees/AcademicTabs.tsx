"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ClipboardCheck, ClipboardList, FolderOpen } from "lucide-react";
import { DataTable, type Column } from "@/components/data/DataTable";
import { StatusBadge } from "@/components/data/StatusBadge";
import { DateTimeCell } from "@/features/projects/DateTimeCell";
import { apiErrorMessage } from "@/lib/apiErrors";
import { apiClient } from "@/services/api/apiClient";

export type AcademicType = "quizzes" | "assignments" | "projects";

interface Summary {
  total: number;
  byStatus: Record<string, number>;
}

interface AcademicRow {
  status: string;
  title: string;
  batchName: string;
  enrollmentId: string;
  assessmentId?: string;
  projectAssignmentId?: string;
  submissionId?: string | null;
  scheduledStart?: string | null;
  scheduledEnd?: string | null;
  attempts?: number;
  maxAttempts?: number | null;
  obtainedMarks?: number | null;
  totalMarks?: number | null;
  maxMarks?: number | null;
  percentage?: number | null;
  dueDate?: string | null;
  deadline?: string | null;
  remarks?: string | null;
  fileName?: string | null;
  submittedAt?: string | null;
  isLate?: boolean;
}

/** Label + a tone borrowed from an existing status key (green / blue / amber / red / neutral). */
const STATUS_VIEW: Record<string, { label: string; tone: string }> = {
  EVALUATED: { label: "Evaluated", tone: "EVALUATED" },
  SUBMITTED: { label: "Submitted", tone: "SUBMITTED" },
  IN_PROGRESS: { label: "In progress", tone: "IN_PROGRESS" },
  NOT_ATTEMPTED: { label: "Not attempted", tone: "INACTIVE" },
  MISSED: { label: "Missed", tone: "ABSENT" },
  UPCOMING: { label: "Upcoming", tone: "PLANNED" },
  NOT_EVALUATED: { label: "Not evaluated", tone: "PENDING" },
  OVERDUE: { label: "Overdue", tone: "ABSENT" },
  AWAITING_EVALUATION: { label: "Awaiting evaluation", tone: "PENDING" },
  NOT_SUBMITTED: { label: "Not submitted", tone: "INACTIVE" },
  LATE: { label: "Late", tone: "LATE" },
};

const ORDER: Record<AcademicType, string[]> = {
  quizzes: ["EVALUATED", "SUBMITTED", "IN_PROGRESS", "NOT_ATTEMPTED", "MISSED", "UPCOMING"],
  assignments: ["EVALUATED", "NOT_EVALUATED", "OVERDUE"],
  projects: ["EVALUATED", "AWAITING_EVALUATION", "LATE", "NOT_SUBMITTED", "MISSED"],
};

const summaryLine = (type: AcademicType, summary: Summary | null): string => {
  if (!summary || summary.total === 0) return "";
  return ORDER[type]
    .filter((key) => (summary.byStatus[key] ?? 0) > 0)
    .map((key) => `${summary.byStatus[key]} ${STATUS_VIEW[key].label.toLowerCase()}`)
    .join(" · ");
};

const fmt = (value: unknown): string => {
  if (value == null || value === "") return "—";
  const n = Number(value);
  return Number.isFinite(n) ? String(Math.round(n * 100) / 100) : "—";
};
const marksOf = (obtained: unknown, max: unknown) => (obtained == null ? "—" : `${fmt(obtained)} / ${fmt(max)}`);

const text = (value: string | null | undefined, className = "text-[13px] text-[#142B49]") => <span className={`block truncate ${className}`}>{value || "—"}</span>;

const statusCell = (r: AcademicRow) => {
  const view = STATUS_VIEW[r.status] ?? { label: r.status, tone: r.status };
  return <StatusBadge status={view.tone} label={view.label} />;
};

const titleCell = (r: AcademicRow) => <span className="block truncate text-[13.5px] font-medium text-[#0F172A]">{r.title}</span>;
const batchCell = (r: AcademicRow) => text(r.batchName, "text-[13px] text-[#64748B]");

const windowCell = (r: AcademicRow) => (
  <div className="min-w-0 leading-tight">
    <DateTimeCell value={r.scheduledStart ?? null} />
    {r.scheduledEnd && <p className="mt-[2px] truncate text-[11.5px] text-[#64748B]">until {new Date(r.scheduledEnd).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</p>}
  </div>
);

const COLUMNS: Record<AcademicType, Column<AcademicRow>[]> = {
  quizzes: [
    { key: "title", header: "Quiz name", minWidth: 200, flex: 2, tooltipValue: (r) => r.title, cell: titleCell },
    { key: "batchName", header: "Batch", minWidth: 150, flex: 1.2, tooltipValue: (r) => r.batchName, cell: batchCell },
    { key: "window", header: "Availability", minWidth: 170, flex: 1.3, cell: windowCell },
    {
      key: "attempts",
      header: "Attempts",
      align: "center",
      headerClass: "[&_.ag-header-cell-label]:justify-center",
      minWidth: 90,
      maxWidth: 110,
      cell: (r) => <span className="text-[13px] tabular-nums text-[#142B49]">{r.attempts ?? 0}{r.maxAttempts ? ` / ${r.maxAttempts}` : ""}</span>,
    },
    { key: "marks", header: "Marks", align: "center", headerClass: "[&_.ag-header-cell-label]:justify-center", minWidth: 96, maxWidth: 120, cell: (r) => <span className="text-[13px] tabular-nums text-[#142B49]">{marksOf(r.obtainedMarks, r.totalMarks)}</span> },
    { key: "percentage", header: "Score", align: "center", headerClass: "[&_.ag-header-cell-label]:justify-center", minWidth: 84, maxWidth: 100, cell: (r) => <span className="text-[13px] tabular-nums text-[#142B49]">{r.percentage == null ? "—" : `${fmt(r.percentage)}%`}</span> },
    { key: "status", header: "Status", align: "center", headerClass: "[&_.ag-header-cell-label]:justify-center", minWidth: 130, maxWidth: 160, cell: statusCell },
  ],
  assignments: [
    { key: "title", header: "Assignment", minWidth: 200, flex: 2, tooltipValue: (r) => r.title, cell: titleCell },
    { key: "batchName", header: "Batch", minWidth: 150, flex: 1.2, tooltipValue: (r) => r.batchName, cell: batchCell },
    { key: "dueDate", header: "Due date", minWidth: 130, flex: 1, cell: (r) => (r.dueDate ? <DateTimeCell value={r.dueDate} /> : <span className="text-[13px] text-[#64748B]">No due date</span>) },
    { key: "marks", header: "Marks / Max", align: "center", headerClass: "[&_.ag-header-cell-label]:justify-center", minWidth: 110, maxWidth: 130, cell: (r) => <span className="text-[13px] tabular-nums text-[#142B49]">{r.obtainedMarks == null ? `— / ${fmt(r.maxMarks)}` : marksOf(r.obtainedMarks, r.maxMarks)}</span> },
    { key: "remarks", header: "Remarks", minWidth: 160, flex: 1.3, tooltipValue: (r) => r.remarks ?? undefined, cell: (r) => text(r.remarks, "text-[13px] text-[#475569]") },
    { key: "status", header: "Status", align: "center", headerClass: "[&_.ag-header-cell-label]:justify-center", minWidth: 120, maxWidth: 150, cell: statusCell },
  ],
  projects: [
    { key: "title", header: "Project", minWidth: 190, flex: 1.8, tooltipValue: (r) => r.title, cell: titleCell },
    { key: "batchName", header: "Batch", minWidth: 140, flex: 1.1, tooltipValue: (r) => r.batchName, cell: batchCell },
    { key: "deadline", header: "Deadline", minWidth: 130, flex: 1, cell: (r) => <DateTimeCell value={r.deadline ?? null} /> },
    {
      key: "fileName",
      header: "Submission",
      minWidth: 170,
      flex: 1.3,
      tooltipValue: (r) => r.fileName ?? "Not submitted",
      cell: (r) => (r.fileName ? text(r.fileName) : <span className="text-[13px] text-[#64748B]">Not submitted</span>),
    },
    { key: "submittedAt", header: "Submitted on", minWidth: 124, flex: 0.9, cell: (r) => <DateTimeCell value={r.submittedAt ?? null} /> },
    { key: "marks", header: "Marks / Max", align: "center", headerClass: "[&_.ag-header-cell-label]:justify-center", minWidth: 110, maxWidth: 130, cell: (r) => <span className="text-[13px] tabular-nums text-[#142B49]">{r.maxMarks == null ? "—" : r.obtainedMarks == null ? `— / ${fmt(r.maxMarks)}` : marksOf(r.obtainedMarks, r.maxMarks)}</span> },
    { key: "status", header: "Status", align: "center", headerClass: "[&_.ag-header-cell-label]:justify-center", minWidth: 140, maxWidth: 170, cell: statusCell },
  ],
};

const rowHref = (type: AcademicType, r: AcademicRow): string => {
  const enrollment = `?enrollmentId=${encodeURIComponent(r.enrollmentId)}`;
  if (type === "quizzes") {
    return r.submissionId && r.status !== "IN_PROGRESS"
      ? `/trainer/quizzes/submissions/${encodeURIComponent(r.submissionId)}`
      : `/trainer/quizzes/${encodeURIComponent(r.assessmentId ?? "")}`;
  }
  if (type === "assignments") return `/trainer/assignments/${encodeURIComponent(r.assessmentId ?? "")}${enrollment}#marks`;
  return r.submissionId
    ? `/trainer/projects/${encodeURIComponent(r.submissionId)}`
    : `/trainer/projects/assignments/${encodeURIComponent(r.projectAssignmentId ?? "")}${enrollment}#marks`;
};

const EMPTY: Record<AcademicType, { title: string; hint: string; icon: typeof ClipboardList }> = {
  quizzes: { title: "No quizzes published", hint: "Published quizzes for this trainee's batches appear here, attempted or not.", icon: ClipboardList },
  assignments: { title: "No assignments published", hint: "Published assignments for this trainee's batches appear here, evaluated or not.", icon: ClipboardCheck },
  projects: { title: "No projects assigned", hint: "Projects assigned to this trainee's batches appear here, submitted or not.", icon: FolderOpen },
};

async function fetchAcademic(traineeId: string, type: AcademicType, page: number, limit: number, signal?: AbortSignal) {
  const response = await apiClient.get<{ data: AcademicRow[]; pagination?: { totalPages?: number; totalRecords?: number }; meta?: { summary?: Summary } }>(
    `/trainees/${encodeURIComponent(traineeId)}/academic`,
    { params: { type, page, limit }, signal }
  );
  return response.data;
}

/** Counts for the tab labels ("Quizzes 2"): one light request per type. */
export function useAcademicCounts(traineeId: string, enabled: boolean): Record<AcademicType, number | null> {
  const [counts, setCounts] = useState<Record<AcademicType, number | null>>({ quizzes: null, assignments: null, projects: null });
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    (["quizzes", "assignments", "projects"] as AcademicType[]).forEach((type) => {
      fetchAcademic(traineeId, type, 1, 1, controller.signal)
        .then((res) => {
          if (!controller.signal.aborted) setCounts((prev) => ({ ...prev, [type]: res.meta?.summary?.total ?? res.pagination?.totalRecords ?? 0 }));
        })
        .catch(() => undefined);
    });
    return () => controller.abort();
  }, [traineeId, enabled]);
  return counts;
}

/** One academic-records tab: every published item for the trainee's batches with its status, a summary line and paging. */
export function AcademicTab({ traineeId, type }: { traineeId: string; type: AcademicType }) {
  const router = useRouter();
  const [rows, setRows] = useState<AcademicRow[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [pagination, setPagination] = useState({ totalPages: 1, totalRecords: 0 });
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    fetchAcademic(traineeId, type, page, size, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        setRows(res.data ?? []);
        setSummary(res.meta?.summary ?? null);
        setPagination({ totalPages: res.pagination?.totalPages ?? 1, totalRecords: res.pagination?.totalRecords ?? 0 });
      })
      .catch((cause) => {
        if (!controller.signal.aborted) setError(apiErrorMessage(cause, "The records could not be loaded."));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [traineeId, type, page, size, tick]);

  const empty = EMPTY[type];
  const line = summaryLine(type, summary);

  return (
    <div>
      {line && (
        <p className="border-b border-[#F1F5F9] px-4 py-2 text-[12.5px] text-[#64748B] sm:px-5" aria-label="Summary">
          {line}
        </p>
      )}
      <DataTable<AcademicRow>
        caption={type}
        columns={COLUMNS[type]}
        rows={rows}
        rowKey={(r) => `${r.assessmentId ?? r.projectAssignmentId}:${r.enrollmentId}`}
        rowHeight={52}
        containerClassName="rounded-none border-0"
        footerClassName="min-h-[44px] px-4 py-2.5"
        onRowClick={(r, event) => {
          const href = rowHref(type, r);
          if (event && (event.ctrlKey || event.metaKey)) window.open(href, "_blank", "noopener");
          else router.push(href);
        }}
        loading={loading && rows.length === 0}
        error={error}
        onRetry={() => setTick((n) => n + 1)}
        emptyTitle={empty.title}
        emptyHint={empty.hint}
        emptyIcon={empty.icon}
        page={page}
        totalPages={pagination.totalPages}
        totalRecords={pagination.totalRecords}
        onPage={setPage}
        pageSize={size}
        onPageSize={(next) => {
          setSize(next);
          setPage(1);
        }}
      />
    </div>
  );
}
