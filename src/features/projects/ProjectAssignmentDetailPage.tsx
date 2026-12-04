"use client";

import { MarkdownText } from "./MarkdownText";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Download, Lock, LockOpen, Pencil, SearchX, Users } from "lucide-react";
import { toast } from "sonner";
import { DataTable, type Column } from "@/components/data/DataTable";
import { StatusBadge } from "@/components/data/StatusBadge";
import { Button } from "@/components/ui/Button";
import { DropdownSelect } from "@/components/ui/Select";
import { Skeleton } from "@/components/ui/Skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { downloadAuthenticatedFile } from "@/features/workspace/api";
import { apiErrorMessage, parseApiError } from "@/lib/apiErrors";
import { emitDataChanged, onDataChanged } from "@/lib/dataEvents";
import { usePublishCrumbTitle } from "@/lib/crumbTitles";
import {
  assignmentSubmittedCount,
  ASSIGNMENTS_UNAVAILABLE_MESSAGE,
  getProjectAssignment,
  marksLabel,
  isAssignmentsUnavailable,
  projectFilePath,
  projectStatusCode,
  setProjectAssignmentStatus,
  type AssignmentTrainee,
  type AssignmentTraineeStatus,
  type ProjectAssignmentDetail,
} from "@/services/api/projectsApi";
import { AssignmentFormDialog } from "./AssignmentFormDialog";
import { ProjectEvaluationDialog } from "./ProjectEvaluationDialog";
import { DeadlineCell } from "./AssignedProjectsPanel";
import { formatSubmittedAt } from "./format";

const BACK = "/trainer/projects";
const ALL = "";
const STATUS_FILTER = [
  { value: ALL, label: "All statuses" },
  { value: "SUBMITTED", label: "Submitted" },
  { value: "LATE", label: "Late" },
  { value: "PENDING", label: "Pending" },
];

/**
 * /trainer/projects/assignments/[assignmentId]: the brief (plain text, line breaks kept), the batches and a per-trainee
 * table with Submitted / Late / Pending. Opening or downloading a submission reuses the existing project viewer and the
 * scoped file endpoint. Only the trainee list is refetched when its filters change.
 */
export default function ProjectAssignmentDetailPage({ assignmentId }: { assignmentId: string }) {
  const [detail, setDetail] = useState<ProjectAssignmentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; notFound: boolean; unavailable?: boolean } | null>(null);
  const [tick, setTick] = useState(0);
  const [editOpen, setEditOpen] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [grading, setGrading] = useState<AssignmentTrainee | null>(null);

  const [batchFilter, setBatchFilter] = useState(ALL);
  const [statusFilter, setStatusFilter] = useState<AssignmentTraineeStatus | "">(ALL);
  const [size, setSize] = useState(10);
  const [pageState, setPageState] = useState({ key: "", page: 1 });
  const filterKey = `${batchFilter}|${statusFilter}|${size}`;
  const page = pageState.key === filterKey ? pageState.page : 1;

  usePublishCrumbTitle(assignmentId, detail?.title);
  useEffect(() => onDataChanged(() => setTick((n) => n + 1), "/project-assignments"), []);
  useEffect(() => onDataChanged(() => setTick((n) => n + 1), "/projects"), []);

  useEffect(() => {
    const controller = new AbortController();
    setError(null);
    getProjectAssignment(assignmentId, controller.signal)
      .then((record) => {
        if (!controller.signal.aborted) setDetail(record);
      })
      .catch((cause) => {
        if (controller.signal.aborted) return;
        const status = projectStatusCode(cause);
        setDetail(null);
        if (isAssignmentsUnavailable(cause)) {
          setError({ message: ASSIGNMENTS_UNAVAILABLE_MESSAGE, notFound: false, unavailable: true });
          return;
        }
        setError({ message: parseApiError(cause, "The project could not be loaded.").message, notFound: status === 404 || status === 400 });
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [assignmentId, tick]);

  const trainees = useMemo(
    () =>
      (detail?.trainees ?? []).filter(
        (t) => (!batchFilter || t.batchId === batchFilter) && (!statusFilter || t.status === statusFilter)
      ),
    [detail, batchFilter, statusFilter]
  );
  const totalPages = Math.max(Math.ceil(trainees.length / size), 1);
  const pageRows = trainees.slice((Math.min(page, totalPages) - 1) * size, Math.min(page, totalPages) * size);

  const toggleStatus = useCallback(async () => {
    if (!detail || statusBusy) return;
    setStatusBusy(true);
    try {
      const closing = detail.status === "PUBLISHED";
      await setProjectAssignmentStatus(detail.id, closing ? "close" : "reopen");
      toast.success(closing ? "Project closed. No new submissions are accepted." : "Project reopened.");
      emitDataChanged("/project-assignments");
    } catch (cause) {
      toast.error(apiErrorMessage(cause, "The project status could not be changed."));
    } finally {
      setStatusBusy(false);
    }
  }, [detail, statusBusy]);

  const download = async (t: AssignmentTrainee) => {
    if (!t.submissionId || downloading) return;
    setDownloading(t.submissionId);
    try {
      await downloadAuthenticatedFile(projectFilePath(t.submissionId, true), t.fileName ?? "project");
    } catch (cause) {
      toast.error(apiErrorMessage(cause, "The document could not be downloaded."));
    } finally {
      setDownloading(null);
    }
  };

  const backLink = (
    <Link
      href={BACK}
      className="group inline-flex w-fit items-center gap-1.5 rounded-[6px] text-[13px] font-medium text-[#8C4438] transition-colors duration-150 hover:text-[#3F1C16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
    >
      <ArrowLeft className="h-4 w-4 transition-transform duration-150 group-hover:-translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:transform-none" aria-hidden="true" />
      Back to projects
    </Link>
  );

  if (loading) {
    return (
      <div className="flex min-w-0 flex-col gap-4" role="status" aria-label="Loading project">
        {backLink}
        <Skeleton className="h-9 w-72 rounded-[6px]" />
        <Skeleton className="h-40 w-full rounded-[8px]" />
        <Skeleton className="h-64 w-full rounded-[8px]" />
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="space-y-4">
        {backLink}
        <div role={error?.unavailable ? "status" : "alert"} className="flex flex-col items-center gap-3 rounded-[8px] border border-[#E5E7EB] bg-white px-6 py-12 text-center">
          <p className="text-[15px] font-semibold text-[#142B49]">{error?.unavailable ? ASSIGNMENTS_UNAVAILABLE_MESSAGE : error?.notFound ? "Project not found" : "The project could not be loaded"}</p>
          <p className="max-w-md text-[13px] text-[#64748B]">
            {error?.unavailable ? "Please check back later." : error?.notFound ? "This project does not exist, or it is not for a batch you are assigned to." : error?.message}
          </p>
          {error?.unavailable ? null : !error?.notFound && (
            <Button type="button" variant="outline" size="sm" onClick={() => setTick((n) => n + 1)}>
              Try again
            </Button>
          )}
        </div>
      </div>
    );
  }

  const { counts } = detail;
  const stats: Array<{ label: string; value: number; tone: string }> = [
    { label: "Assigned", value: counts.assignedTrainees, tone: "text-[#142B49]" },
    { label: "Submitted", value: counts.submitted, tone: "text-emerald-700" },
    { label: "Late", value: counts.late, tone: "text-amber-700" },
    { label: "Pending", value: counts.pending, tone: "text-[#64748B]" },
    ...(detail.maxMarks ? [{ label: "Marked", value: counts.evaluated ?? 0, tone: "text-[#142B49]" }] : []),
  ];

  const columns: Column<AssignmentTrainee>[] = [
    {
      key: "traineeName",
      header: "Trainee",
      minWidth: 170,
      flex: 1.3,
      tooltipValue: (r) => [r.traineeName, r.registrationNumber].filter(Boolean).join(" · "),
      cell: (r) => (
        <div className="min-w-0 leading-tight">
          <p className="truncate text-[13px] font-medium text-[#142B49]">{r.traineeName || "—"}</p>
          {r.registrationNumber && <p className="mt-[3px] truncate text-[12px] tabular-nums text-[#64748B]">{r.registrationNumber}</p>}
        </div>
      ),
    },
    {
      key: "batchName",
      header: "Batch",
      minWidth: 130,
      flex: 1,
      tooltipValue: (r) => r.batchName,
      cell: (r) => <span className="block truncate text-[13px] text-[#142B49]">{r.batchName}</span>,
    },
    {
      key: "status",
      header: "Status",
      minWidth: 100,
      flex: 0.7,
      cell: (r) => <StatusBadge status={r.status} />,
    },
    ...(detail.maxMarks
      ? [
          {
            key: "marks",
            header: `Marks (max ${detail.maxMarks})`,
            minWidth: 130,
            flex: 0.9,
            cell: (r: AssignmentTrainee) =>
              r.submissionId ? (
                <button
                  type="button"
                  onClick={() => setGrading(r)}
                  aria-label={`${r.marks === null || r.marks === undefined ? "Add marks for" : "Edit marks for"} ${r.traineeName ?? "trainee"}`}
                  className={`min-h-8 rounded-[6px] px-2 text-left text-[13px] tabular-nums underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] ${
                    r.marks === null || r.marks === undefined ? "text-[#8C4438]" : "font-medium text-[#142B49]"
                  }`}
                >
                  {marksLabel(r.marks, detail.maxMarks)}
                </button>
              ) : (
                <span className="text-[13px] text-[#64748B]">—</span>
              ),
          } satisfies Column<AssignmentTrainee>,
        ]
      : []),
    {
      key: "submittedAt",
      header: "Submitted on",
      minWidth: 150,
      flex: 1,
      cell: (r) => <span className="whitespace-nowrap text-[13px] tabular-nums text-[#64748B]">{r.submittedAt ? formatSubmittedAt(r.submittedAt) : "—"}</span>,
    },
  ];

  const metaItems: Array<{ label: string; value: React.ReactNode }> = [
    { label: "Course", value: detail.courseName ?? "—" },
    { label: "Deadline", value: <DeadlineCell deadline={detail.deadline} status={detail.status} /> },
    { label: "Batches", value: detail.batches.map((b) => b.name).join(", ") || "—" },
    { label: "Maximum marks", value: detail.maxMarks ? String(detail.maxMarks) : "Not graded" },
    { label: "Assigned by", value: detail.createdByName ?? "—" },
  ];

  return (
    <div className="flex min-w-0 flex-col gap-4 pb-4">
      <div className="flex flex-col gap-1.5">
        {backLink}
        <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="min-w-0 break-words text-[20px] font-semibold leading-[26px] tracking-[-0.015em] text-[#142B49] sm:text-[22px] sm:leading-[28px]">{detail.title}</h1>
              <StatusBadge status={detail.status} />
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" className="h-8 gap-1.5 px-2.5" onClick={() => setEditOpen(true)}>
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              Edit
            </Button>
            <Button type="button" variant="outline" size="sm" className="h-8 gap-1.5 px-2.5" onClick={() => void toggleStatus()} isLoading={statusBusy} disabled={statusBusy}>
              {!statusBusy && (detail.status === "PUBLISHED" ? <Lock className="h-3.5 w-3.5" aria-hidden="true" /> : <LockOpen className="h-3.5 w-3.5" aria-hidden="true" />)}
              {detail.status === "PUBLISHED" ? "Close" : "Reopen"}
            </Button>
          </div>
        </header>
      </div>

      <section aria-label="Project details" className="space-y-4 rounded-[8px] border border-[#E5E7EB] bg-white p-4 sm:p-5">
        <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-5">
          {metaItems.map((item) => (
            <div key={item.label} className="min-w-0">
              <dt className="text-[11.5px] font-normal leading-4 text-[#64748B]">{item.label}</dt>
              <dd className="mt-0.5 break-words text-[13px] font-medium leading-[18px] text-[#142B49]">{item.value}</dd>
            </div>
          ))}
        </dl>
        <div className="border-t border-[#F1F5F9] pt-3">
          <h2 className="text-[12.5px] font-medium text-[#64748B]">Use case / details</h2>
          <MarkdownText className="mt-1 break-words text-[14px] leading-6 text-[#142B49] [overflow-wrap:anywhere]">{detail.description}</MarkdownText>
        </div>
      </section>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Submission summary">
        {stats.map((s) => (
          <div key={s.label} className="rounded-[8px] border border-[#E5E7EB] bg-white px-4 py-3">
            <dt className="text-[12px] leading-4 text-[#64748B]">{s.label}</dt>
            <dd className={`mt-1 text-[22px] font-medium leading-7 tabular-nums ${s.tone}`}>{s.value}</dd>
          </div>
        ))}
      </dl>

      <DataTable<AssignmentTrainee>
        caption="Trainee submissions"
        columns={columns}
        rows={pageRows}
        rowKey={(r) => r.enrollmentId}
        rowHeight={56}
        toolbar={
          <div className="grid grid-cols-2 items-center gap-2 sm:flex sm:gap-2.5">
            <div className="min-w-0 sm:w-[220px]">
              <DropdownSelect
                aria-label="Batch filter"
                className="h-9 rounded-[6px] text-[13px]"
                value={batchFilter}
                onValueChange={setBatchFilter}
                placeholder="All batches"
                options={[{ value: ALL, label: "All batches" }, ...detail.batches.map((b) => ({ value: b.id, label: b.name }))]}
              />
            </div>
            <div className="min-w-0 sm:w-[180px]">
              <DropdownSelect aria-label="Status filter" className="h-9 rounded-[6px] text-[13px]" value={statusFilter} onValueChange={(v) => setStatusFilter(v as AssignmentTraineeStatus | "")} placeholder="All statuses" options={STATUS_FILTER} />
            </div>
            <p className="col-span-2 text-[12.5px] text-[#64748B] sm:ml-auto">
              <Users className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden="true" />
              {assignmentSubmittedCount(counts)} of {counts.assignedTrainees} submitted
            </p>
          </div>
        }
        loading={false}
        emptyTitle={batchFilter || statusFilter ? "No matching trainees" : "No trainees in these batches"}
        emptyHint={batchFilter || statusFilter ? "Try clearing the filters." : "Trainees appear here once they are enrolled in the assigned batches."}
        emptyIcon={SearchX}
        emptyAction={
          batchFilter || statusFilter ? (
            <Button type="button" variant="outline" size="sm" onClick={() => { setBatchFilter(ALL); setStatusFilter(ALL); }}>
              Clear filters
            </Button>
          ) : undefined
        }
        actionsWidth={170}
        actionsMinWidth={150}
        actionsHeaderClass="[&_.ag-header-cell-label]:justify-end"
        actions={(r) =>
          r.submissionId ? (
            <div className="flex items-center justify-end gap-1">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 rounded-[6px] text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#142B49]"
                    aria-label={`Download ${r.fileName ?? "submission"}`}
                    disabled={downloading === r.submissionId}
                    onClick={(event) => {
                      event.stopPropagation();
                      void download(r);
                    }}
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Download</TooltipContent>
              </Tooltip>
              <Button asChild variant="ghost" size="sm" className="group h-[30px] rounded-[6px] px-2.5 text-[12.5px] font-medium text-[#8C4438] hover:bg-[#FDF3F0]">
                <Link href={`/trainer/projects/${encodeURIComponent(r.submissionId)}`} aria-label={`View submission by ${r.traineeName ?? "trainee"}`}>
                  <span>View</span>
                  <ArrowRight className="ml-1 h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          ) : null
        }
        page={Math.min(page, totalPages)}
        totalPages={totalPages}
        totalRecords={trainees.length}
        onPage={(next) => setPageState({ key: filterKey, page: next })}
        pageSize={size}
        onPageSize={setSize}
      />

      {detail.maxMarks ? (
        <ProjectEvaluationDialog
          open={Boolean(grading)}
          onOpenChange={(next) => { if (!next) setGrading(null); }}
          assignmentId={detail.id}
          maxMarks={detail.maxMarks}
          trainee={grading}
          onSaved={() => setTick((n) => n + 1)}
        />
      ) : null}
      <AssignmentFormDialog open={editOpen} onOpenChange={setEditOpen} assignment={detail} onSaved={() => setTick((n) => n + 1)} />
    </div>
  );
}
