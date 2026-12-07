"use client";

import { MarkdownText } from "./MarkdownText";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Lock, LockOpen, Pencil } from "lucide-react";
import { toast } from "sonner";
import { StatusBadge } from "@/components/data/StatusBadge";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { apiErrorMessage, parseApiError } from "@/lib/apiErrors";
import { emitDataChanged, onDataChanged } from "@/lib/dataEvents";
import { usePublishCrumbTitle } from "@/lib/crumbTitles";
import {
  ASSIGNMENTS_UNAVAILABLE_MESSAGE,
  getProjectAssignment,
  isAssignmentsUnavailable,
  projectStatusCode,
  setProjectAssignmentStatus,
  type ProjectAssignmentDetail,
} from "@/services/api/projectsApi";
import { AssignmentFormDialog } from "./AssignmentFormDialog";
import { DeadlineCell } from "./AssignedProjectsPanel";
import { ProjectMarksRegisterCard } from "./ProjectMarksRegister";

const BACK = "/trainer/projects";

/**
 * /trainer/projects/assignments/[assignmentId]: project brief, assigned batches, counts and the inline Marks register.
 */
export default function ProjectAssignmentDetailPage({ assignmentId }: { assignmentId: string }) {
  const [detail, setDetail] = useState<ProjectAssignmentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; notFound: boolean; unavailable?: boolean } | null>(null);
  const [tick, setTick] = useState(0);
  const [editOpen, setEditOpen] = useState(false);
  // ?edit=1 (the "Edit project to set max marks" links) opens the edit dialog once the page has loaded.
  const editRequested = useRef(false);
  useEffect(() => {
    if (!detail || editRequested.current || typeof window === "undefined") return;
    editRequested.current = true;
    if (new URLSearchParams(window.location.search).get("edit") === "1") setEditOpen(true);
  }, [detail]);
  const [statusBusy, setStatusBusy] = useState(false);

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
    { label: "Not submitted", value: counts.pending, tone: "text-[#64748B]" },
    { label: "Evaluated", value: counts.evaluated ?? 0, tone: "text-[#142B49]" },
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

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5" aria-label="Submission summary">
        {stats.map((s) => (
          <div key={s.label} className="rounded-[8px] border border-[#E5E7EB] bg-white px-4 py-3">
            <dt className="text-[12px] leading-4 text-[#64748B]">{s.label}</dt>
            <dd className={`mt-1 text-[22px] font-medium leading-7 tabular-nums ${s.tone}`}>{s.value}</dd>
          </div>
        ))}
      </dl>

      <ProjectMarksRegisterCard assignmentId={detail.id} onChanged={() => setTick((n) => n + 1)} />

      <AssignmentFormDialog open={editOpen} onOpenChange={setEditOpen} assignment={detail} onSaved={() => setTick((n) => n + 1)} />
    </div>
  );
}
