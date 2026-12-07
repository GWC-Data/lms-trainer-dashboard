"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Pencil,
  RefreshCw,
  Save,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { StatusBadge } from "@/components/data/StatusBadge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input } from "@/components/ui/Input";
import { Skeleton } from "@/components/ui/Skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatSize } from "@/features/materials/MaterialViewer";
import { downloadAuthenticatedFile, mutate } from "@/features/workspace/api";
import { apiErrorMessage } from "@/lib/apiErrors";
import { usePublishCrumbTitle } from "@/lib/crumbTitles";
import {
  attachmentPath,
  getMarksRegister,
  saveMarks,
  updateAssignment,
  type MarksRegister,
  type RegisterRow,
} from "@/services/api/assignmentsApi";
import { closedBatchTag } from "@/lib/batchStatus";
import { useAppSelector } from "@/store/hooks";
import { MarksUploadDialog } from "./MarksUploadDialog";

interface Draft {
  marks: string;
  remarks: string;
}

const draftOf = (r: RegisterRow): Draft => ({
  marks: r.obtainedMarks === null ? "" : String(r.obtainedMarks),
  remarks: r.remarks ?? "",
});

const marksProblem = (value: string, max: number): string | null => {
  const text = value.trim();
  if (!text) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return /^\d+\.\d{3,}$/.test(text) ? "At most 2 decimals" : "Enter a number";
  return Number(text) > max ? `Max ${max}` : null;
};

const formatDateTime = (iso: string | null | undefined): string => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
};

const PREVIEWABLE = /\.(pdf|txt)$/i;

/**
 * Assignment overview, inline attachment navigation, and the Marks Register.
 */
export default function AssignmentDetailPage({ assignmentId }: { assignmentId: string }) {
  const router = useRouter();
  const authUser = useAppSelector((state) => state.auth.user);
  const currentUserId = String(authUser?.id ?? "");
  const permissions = authUser?.permissions ?? [];
  const canUpdate = permissions.includes("assessment:update");
  const canDelete = permissions.includes("assessment:delete");
  const canEvaluate = permissions.includes("assessment:evaluate");

  const [register, setRegister] = useState<MarksRegister | null>(null);
  // Arriving with #marks (the list's Evaluated cell) scrolls to the register once it has rendered.
  useEffect(() => {
    if (register && typeof window !== "undefined" && window.location.hash === "#marks") {
      document.getElementById("marks")?.scrollIntoView({ block: "start" });
    }
  }, [register]);

  // Arriving from a list row with ?enrollmentId=... scrolls that trainee's row into view and highlights it briefly.
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const highlightDone = useRef(false);
  useEffect(() => {
    if (!register || highlightDone.current || typeof window === "undefined") return;
    const id = new URLSearchParams(window.location.search).get("enrollmentId");
    highlightDone.current = true;
    if (!id || !register.rows.some((r) => r.enrollmentId === id)) return;
    setHighlightId(id);
    const scroll = window.setTimeout(() => document.querySelector(`[data-enrollment-row="${id}"]`)?.scrollIntoView({ block: "center" }), 120);
    const clear = window.setTimeout(() => setHighlightId(null), 3200);
    return () => {
      window.clearTimeout(scroll);
      window.clearTimeout(clear);
    };
  }, [register]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [saving, setSaving] = useState(false);
  const saveLock = useRef(false);
  const [search, setSearch] = useState("");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [downloadingFile, setDownloadingFile] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  usePublishCrumbTitle(assignmentId, register?.assignment?.title);

  const load = useCallback(
    (signal?: AbortSignal) => {
      setLoading(true);
      setError("");
      getMarksRegister(assignmentId, signal)
        .then((data) => {
          if (signal?.aborted) return;
          setRegister(data);
          setDrafts({});
        })
        .catch((cause) => {
          if (!signal?.aborted) setError(apiErrorMessage(cause, "The assignment could not be loaded."));
        })
        .finally(() => {
          if (!signal?.aborted) setLoading(false);
        });
    },
    [assignmentId]
  );

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load, tick]);

  const assignment = register?.assignment;
  const rows = useMemo(() => register?.rows ?? [], [register]);
  const term = search.trim().toLowerCase();
  const visible = useMemo(
    () =>
      rows.filter(
        (r) =>
          !term ||
          r.name.toLowerCase().includes(term) ||
          r.registrationNumber.toLowerCase().includes(term)
      ),
    [rows, term]
  );

  const dirty = useMemo(() => {
    const out: Array<{ row: RegisterRow; draft: Draft; problem: string | null }> = [];
    for (const r of rows) {
      const d = drafts[r.enrollmentId];
      if (!d) continue;
      const saved = draftOf(r);
      if (d.marks.trim() === "" || (d.marks.trim() === saved.marks && d.remarks.trim() === saved.remarks.trim())) {
        continue;
      }
      out.push({ row: r, draft: d, problem: marksProblem(d.marks, r.maxMarks) });
    }
    return out;
  }, [rows, drafts]);

  const invalidCount = dirty.filter((d) => d.problem).length;
  const canSave = canEvaluate && assignment?.status !== "DRAFT" && dirty.length > 0 && invalidCount === 0 && !saving;

  const setDraft = (r: RegisterRow, patch: Partial<Draft>) =>
    setDrafts((prev) => ({
      ...prev,
      [r.enrollmentId]: { ...(prev[r.enrollmentId] ?? draftOf(r)), ...patch },
    }));

  const save = async () => {
    if (!canSave || saveLock.current) return;
    saveLock.current = true;
    setSaving(true);
    try {
      const result = await saveMarks(
        assignmentId,
        dirty.map(({ row, draft }) => ({
          enrollmentId: row.enrollmentId,
          obtainedMarks: Number(draft.marks),
          remarks: draft.remarks.trim() || null,
          expectedVersion: row.version,
        }))
      );
      toast.success(`Saved marks for ${result.saved} trainee${result.saved === 1 ? "" : "s"}`);
      setTick((n) => n + 1);
    } catch (cause) {
      const status = (cause as { response?: { status?: number } })?.response?.status;
      toast.error(status === 409 ? "Marks were changed by someone else" : "Marks could not be saved", {
        description: apiErrorMessage(cause, "Nothing was saved."),
      });
      if (status === 409 || status === 404) setTick((n) => n + 1);
    } finally {
      saveLock.current = false;
      setSaving(false);
    }
  };

  const publish = async () => {
    if (!assignment || publishing) return;
    setPublishing(true);
    try {
      await updateAssignment(assignmentId, { status: "PUBLISHED" }, null);
      toast.success("Assignment published");
      setTick((n) => n + 1);
    } catch (cause) {
      toast.error("Could not publish", { description: apiErrorMessage(cause) });
    } finally {
      setPublishing(false);
    }
  };

  const downloadAttachment = async () => {
    if (!assignment?.attachmentName || downloadingFile) return;
    setDownloadingFile(true);
    try {
      await downloadAuthenticatedFile(attachmentPath(assignmentId, true), assignment.attachmentName);
    } catch (cause) {
      toast.error("Download failed", { description: apiErrorMessage(cause) });
    } finally {
      setDownloadingFile(false);
    }
  };

  const backLink = (
    <Link
      href="/trainer/assignments"
      className="group inline-flex w-fit items-center gap-1.5 rounded-[6px] py-0.5 text-[13px] font-medium text-[#8C4438] hover:text-[#3F1C16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
    >
      <ArrowLeft className="h-4 w-4 transition-transform duration-150 group-hover:-translate-x-0.5" aria-hidden="true" />
      Back to assignments
    </Link>
  );

  if (loading && !register) {
    return (
      <div className="space-y-4">
        {backLink}
        <Skeleton className="h-36 w-full rounded-[8px]" />
        <Skeleton className="h-64 w-full rounded-[8px]" />
      </div>
    );
  }
  if (error && !register) {
    return (
      <div className="space-y-4">
        {backLink}
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-[8px] border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700"
        >
          <span>{error}</span>
          <Button variant="outline" size="sm" onClick={() => setTick((n) => n + 1)}>
            Retry
          </Button>
        </div>
      </div>
    );
  }
  if (!assignment || !register) return null;

  const isDraft = assignment.status === "DRAFT";
  const canEdit = canUpdate && assignment.status !== "CLOSED";
  const canDeleteAssignment =
    canDelete &&
    Boolean(assignment.batchId) &&
    String(assignment.createdBy ?? "") === currentUserId &&
    assignment.hasActivity === false;
  const editable = canEvaluate && !isDraft;
  const hasRoster = rows.length > 0;
  const instructions = assignment.description?.trim() ?? "";
  const attachmentSize = formatSize(assignment.attachmentSizeBytes);
  const canPreviewAttachment = Boolean(assignment.attachmentName && PREVIEWABLE.test(assignment.attachmentName));

  return (
    <div className="space-y-4 pb-4">
      {backLink}

      {/* Compact Overview Header Card aligned with Material Details */}
      <section className="overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white">
        <header className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="min-w-0 break-words text-[22px] font-semibold leading-7 tracking-[-0.015em] text-[#142B49]">
                {assignment.title}
              </h1>
              <StatusBadge status={assignment.status} showDot />
            </div>
            <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-[#64748B]">
              {assignment.institutionName && (
                <span className="font-medium text-[#142B49]/80">{assignment.institutionName}</span>
              )}
              {assignment.institutionName && <span aria-hidden="true">·</span>}
              <span>{assignment.courseName}</span>
              <span aria-hidden="true">·</span>
              <span>{assignment.batchName}</span>
              {closedBatchTag(assignment.batchStatus) && (
                <span className="rounded-[4px] border border-[#E5E7EB] bg-[#F8FAFC] px-1.5 py-0.5 text-[11px] font-medium text-[#475569]">{closedBatchTag(assignment.batchStatus)}</span>
              )}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {canEdit && (
              <Button
                variant="outline"
                className="h-9 rounded-[6px] px-3.5 text-[13px]"
                onClick={() => router.push(`/trainer/assignments/${encodeURIComponent(assignmentId)}/edit`)}
              >
                <Pencil className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                Edit
              </Button>
            )}
            {canDeleteAssignment && (
              <Button
                variant="outline"
                className="h-9 rounded-[6px] border-red-200 px-3.5 text-[13px] text-red-600 hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                onClick={() => setDeleteOpen(true)}
              >
                <Trash2 className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                Delete
              </Button>
            )}
            {canUpdate && isDraft && (
              <Button
                className="h-9 rounded-[6px] px-3.5 text-[13px]"
                onClick={publish}
                isLoading={publishing}
                disabled={publishing}
              >
                <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                Publish
              </Button>
            )}
          </div>
        </header>

        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 border-t border-[#F1F5F9] bg-[#F8FAFC]/60 px-5 py-3 lg:grid-cols-4">
          <div className="min-w-0">
            <dt className="text-[12px] font-normal text-[#64748B]">Maximum marks</dt>
            <dd className="mt-0.5 text-[13.5px] font-semibold tabular-nums text-[#142B49]">
              {assignment.maxMarks}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[12px] font-normal text-[#64748B]">Available from</dt>
            <dd className="mt-0.5 text-[13.5px] font-medium text-[#142B49]">
              {formatDateTime(assignment.scheduledStart) || "Immediately"}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[12px] font-normal text-[#64748B]">Due date</dt>
            <dd className="mt-0.5 text-[13.5px] font-medium text-[#142B49]">
              {formatDateTime(assignment.scheduledEnd) || "No due date"}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[12px] font-normal text-[#64748B]">Evaluated</dt>
            <dd className="mt-0.5 text-[13.5px] font-semibold tabular-nums text-[#142B49]">
              {register.summary.evaluated} / {register.summary.eligible}
            </dd>
          </div>
        </dl>

        {instructions && (
          <div className="border-t border-[#F1F5F9] px-5 py-3.5">
            <p className="text-[12px] font-medium text-[#64748B]">Instructions</p>
            <p className="mt-1 whitespace-pre-wrap break-words text-[13.5px] leading-[21px] text-[#142B49]">
              {instructions}
            </p>
          </div>
        )}

        {assignment.attachmentName && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#F1F5F9] px-5 py-3">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] border border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]">
                <FileText className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="break-all text-[13.5px] font-medium text-[#142B49]">
                  {assignment.attachmentName}
                </p>
                {attachmentSize && (
                  <p className="text-[12px] tabular-nums text-[#64748B]">{attachmentSize}</p>
                )}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {canPreviewAttachment && (
                <Button
                  variant="outline"
                  className="h-9 rounded-[6px] px-3 text-[13px] text-[#142B49]"
                  onClick={() => router.push(`/trainer/assignments/${encodeURIComponent(assignmentId)}/attachment`)}
                >
                  <Eye className="mr-1.5 h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
                  Preview
                </Button>
              )}
              <Button
                variant="outline"
                className="h-9 rounded-[6px] px-3 text-[13px] text-[#142B49]"
                onClick={downloadAttachment}
                isLoading={downloadingFile}
                disabled={downloadingFile}
              >
                {!downloadingFile && <Download className="mr-1.5 h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />}
                Download
              </Button>
            </div>
          </div>
        )}
      </section>

      {/* Marks Register Card */}
      <section id="marks" aria-labelledby="marks-heading" className="scroll-mt-4 overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white">
        <div className="flex flex-col gap-3 border-b border-[#E5E7EB] px-5 py-3.5 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
            <h2 id="marks-heading" className="text-[15.5px] font-semibold text-[#142B49]">Marks register</h2>
            <div className="relative w-full sm:w-[260px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" aria-hidden="true" />
              <label htmlFor="register-search" className="sr-only">
                Search trainees
              </label>
              <Input
                id="register-search"
                type="search"
                placeholder="Search trainee or reg. no."
                className="h-9 rounded-[6px] pl-9 text-[13px]"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                disabled={!hasRoster}
              />
            </div>
            <p className="flex items-center gap-2.5 text-[12.5px] text-[#64748B]" aria-label="Evaluation counts">
              <span>
                <span className="font-semibold tabular-nums text-emerald-700">{register.summary.evaluated}</span> evaluated
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <span className="font-semibold tabular-nums text-[#DE896A]">{register.summary.pending}</span> not evaluated
              </span>
              {dirty.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-[#8C4438]" role="status">
                    {dirty.length} unsaved{invalidCount > 0 ? ` (${invalidCount} invalid)` : ""}
                  </span>
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-9 w-9 rounded-[6px]"
                  aria-label="Refresh register"
                  onClick={() => setTick((n) => n + 1)}
                  disabled={loading || saving}
                >
                  <RefreshCw
                    className={`h-4 w-4 ${loading ? "animate-spin text-[#DE896A] motion-reduce:animate-none" : ""}`}
                    aria-hidden="true"
                  />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Refresh register</TooltipContent>
            </Tooltip>

            {canEvaluate && (
              <Button
                variant="outline"
                className="h-9 rounded-[6px] px-3.5 text-[13px]"
                disabled={isDraft || !hasRoster}
                title={!hasRoster ? "Enroll eligible trainees to upload marks" : undefined}
                onClick={() => setUploadOpen(true)}
              >
                <FileSpreadsheet className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Upload marks
              </Button>
            )}

            {canEvaluate && (
              <Button className="h-9 rounded-[6px] px-3.5 text-[13px]" onClick={save} isLoading={saving} disabled={!canSave}>
                <Save className="mr-1.5 h-4 w-4" aria-hidden="true" />
                {saving ? "Saving..." : "Save marks"}
              </Button>
            )}
          </div>
        </div>

        {isDraft && (
          <p className="border-b border-[#E5E7EB] bg-[#FDF8F6] px-5 py-2 text-[12.5px] text-[#8C4438]">
            Publish this assignment to start recording trainee marks.
          </p>
        )}

        {hasRoster ? (
          <>
            <div className="max-h-[560px] overflow-auto">
              <table className="w-full min-w-[740px] border-collapse">
                <colgroup>
                  <col className="w-[150px]" />
                  <col />
                  <col className="w-[120px]" />
                  <col className="w-[260px]" />
                  <col className="w-[104px]" />
                </colgroup>
                <thead className="sticky top-0 z-10 border-b border-[#E5E7EB] bg-[#F8FAFC]">
                  <tr className="h-[40px] text-[12.5px] font-medium text-[#64748B]">
                    <th scope="col" className="px-4 text-left">Registration no.</th>
                    <th scope="col" className="px-4 text-left">Trainee</th>
                    <th scope="col" className="px-3 text-center">Marks</th>
                    <th scope="col" className="px-4 text-left">Remarks</th>
                    <th scope="col" className="px-4 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {visible.map((r) => {
                    const d = drafts[r.enrollmentId] ?? draftOf(r);
                    const saved = draftOf(r);
                    const changed =
                      Boolean(drafts[r.enrollmentId]) &&
                      d.marks.trim() !== "" &&
                      (d.marks.trim() !== saved.marks || d.remarks.trim() !== saved.remarks.trim());
                    const problem = changed ? marksProblem(d.marks, r.maxMarks) : null;
                    return (
                      <tr
                        key={r.enrollmentId}
                        data-enrollment-row={r.enrollmentId}
                        className={`h-[52px] align-middle transition-colors duration-700 ${highlightId === r.enrollmentId ? "bg-[#FFF1D6]" : changed ? "bg-[#FDF8F6]" : "hover:bg-[#F8FAFC]"}`}
                      >
                        <td className="truncate px-4 text-[13px] tabular-nums text-[#142B49]">
                          {r.registrationNumber || "—"}
                        </td>
                        <td className="px-4 text-[13.5px] font-medium text-[#142B49]" title={r.name}>
                          {r.name}
                        </td>
                        <td className="px-3 text-center">
                          <Input
                            aria-label={`Marks for ${r.name}`}
                            inputMode="decimal"
                            disabled={!editable}
                            value={d.marks}
                            placeholder="—"
                            onChange={(e) => setDraft(r, { marks: e.target.value })}
                            aria-invalid={Boolean(problem)}
                            title={problem ?? undefined}
                            className={`mx-auto h-9 w-[88px] rounded-[6px] text-center text-[13px] tabular-nums ${
                              problem ? "border-red-400" : ""
                            }`}
                          />
                        </td>
                        <td className="px-4">
                          <Input
                            aria-label={`Remarks for ${r.name}`}
                            disabled={!editable}
                            value={d.remarks}
                            maxLength={500}
                            placeholder="Add remarks"
                            onChange={(e) => setDraft(r, { remarks: e.target.value })}
                            className="h-9 w-full rounded-[6px] text-[13px]"
                          />
                        </td>
                        <td className="px-4 text-center">
                          <span
                            className={`inline-flex h-[22px] items-center rounded-[6px] px-2 text-[11.5px] font-medium ${
                              r.status === "EVALUATED" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-[#64748B]"
                            }`}
                            title={
                              r.evaluatedAt
                                ? `Evaluated ${formatDateTime(r.evaluatedAt)}${r.evaluatedBy ? ` by ${r.evaluatedBy}` : ""}`
                                : undefined
                            }
                          >
                            {r.status === "EVALUATED" ? "Evaluated" : "Not evaluated"}
                          </span>
                          {changed && <span className="sr-only"> (unsaved changes)</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {visible.length === 0 && (
                <p className="px-6 py-10 text-center text-[13px] text-[#64748B]">
                  No trainees match your search.
                </p>
              )}
            </div>
            {editable && (
              <p className="border-t border-[#E5E7EB] bg-[#F8FAFC]/50 px-5 py-2 text-[12px] text-[#64748B]">
                Leave marks blank for trainees not yet evaluated (0 is a valid mark).
              </p>
            )}
          </>
        ) : (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <span className="flex h-10 w-10 items-center justify-center rounded-[8px] border border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]">
              <Users className="h-5 w-5" aria-hidden="true" />
            </span>
            <p className="mt-3 text-[14.5px] font-semibold text-[#142B49]">No eligible trainees in this batch</p>
            <p className="mt-1 max-w-md text-[12.5px] text-[#64748B]">
              This batch currently has no trainees with an active or completed enrollment. Template download and marks upload will be available once trainees are enrolled.
            </p>
          </div>
        )}
      </section>

      <MarksUploadDialog
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        assignmentId={assignmentId}
        hasEligibleTrainees={hasRoster}
        onSaved={() => setTick((n) => n + 1)}
        onMissing={() => setTick((n) => n + 1)}
      />

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={(next) => {
          if (!next) setDeleteOpen(false);
        }}
        title="Delete assignment"
        description={`Delete ${assignment.title}? This cannot be undone.`}
        confirmLabel="Delete"
        variant="destructive"
        busy={deleting}
        onConfirm={async () => {
          if (deleting) return;
          setDeleting(true);
          try {
            await mutate("delete", `/assignments/${encodeURIComponent(assignmentId)}`);
            toast.success("Assignment deleted.");
            setDeleteOpen(false);
            router.replace("/trainer/assignments");
          } catch (cause) {
            toast.error(apiErrorMessage(cause, "Could not delete assignment."));
          } finally {
            setDeleting(false);
          }
        }}
      />
    </div>
  );
}
