"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Download, FileSpreadsheet, RefreshCw, Save, Search, Users } from "lucide-react";
import { toast } from "sonner";
import { StatusBadge } from "@/components/data/StatusBadge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Skeleton } from "@/components/ui/Skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useRegisterDrafts, useRegisterHighlight } from "@/features/assignments/inlineMarks";
import { MarksUploadDialog, type MarksSource } from "@/features/assignments/MarksUploadDialog";
import { downloadAuthenticatedFile } from "@/features/workspace/api";
import { usePageQuery } from "@/hooks/usePageQuery";
import { apiErrorMessage } from "@/lib/apiErrors";
import { previewProjectMarks, projectFilePath, projectMarksTemplatePath, saveProjectMarks } from "@/services/api/projectsApi";
import { PROJECTS_PAGE, type ProjectRegisterRow, type ProjectRegisterSummary } from "@/services/pages/projects";
import { useAppSelector } from "@/store/hooks";
import { DateTimeCell } from "./DateTimeCell";

const STATUS_LABEL: Record<ProjectRegisterRow["status"], string> = { EVALUATED: "Evaluated", PENDING: "Awaiting evaluation", NOT_SUBMITTED: "Not submitted" };

export function ProjectMarksRegisterCard({ assignmentId, maxMarks }: { assignmentId: string; maxMarks: number | null }) {
  const authUser = useAppSelector((state) => state.auth.user);
  const canEvaluate = String(authUser?.role ?? "").toUpperCase() === "TRAINER";
  const register = usePageQuery<ProjectRegisterRow, ProjectRegisterSummary>(PROJECTS_PAGE, {
    params: { view: "register", id: assignmentId },
    paged: false,
    syncUrl: false,
  });
  const rows = register.rows;
  const summary = register.summary;
  const max = maxMarks;
  const graded = max !== null;
  const drafts = useRegisterDrafts<ProjectRegisterRow>(() => max, (row) => Boolean(row.submissionId));
  const highlightId = useRegisterHighlight(rows, Boolean(summary) && !register.loading);
  const [saving, setSaving] = useState(false);
  const saveLock = useRef(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);

  const refresh = () => {
    drafts.clear();
    register.reload();
  };

  const canSave = canEvaluate && graded && drafts.dirtyCount > 0 && drafts.invalidCount === 0 && !saving;

  const save = async () => {
    if (!canSave || saveLock.current) return;
    saveLock.current = true;
    setSaving(true);
    try {
      const result = await saveProjectMarks(assignmentId, drafts.entries());
      toast.success(`Saved marks for ${result.saved} trainee${result.saved === 1 ? "" : "s"}`);
      drafts.clear();
    } catch (cause) {
      const status = (cause as { response?: { status?: number } })?.response?.status;
      toast.error(status === 409 ? "Marks were changed by someone else" : "Marks could not be saved", { description: apiErrorMessage(cause, "Nothing was saved.") });
      if (status === 409 || status === 404) refresh();
    } finally {
      saveLock.current = false;
      setSaving(false);
    }
  };

  const download = async (r: ProjectRegisterRow) => {
    if (!r.submissionId || downloading) return;
    setDownloading(r.submissionId);
    try {
      await downloadAuthenticatedFile(projectFilePath(r.submissionId, true), r.fileName ?? "project");
    } catch (cause) {
      toast.error(apiErrorMessage(cause, "The document could not be downloaded."));
    } finally {
      setDownloading(null);
    }
  };

  const source: MarksSource = useMemo(
    () => ({
      templatePath: projectMarksTemplatePath(assignmentId),
      preview: (file) => previewProjectMarks(assignmentId, file),
      save: (entries) => saveProjectMarks(assignmentId, entries, "EXCEL"),
      noun: "project",
    }),
    [assignmentId]
  );

  if (!summary && register.loading) {
    return <Skeleton id="marks" className="h-64 w-full rounded-[8px]" />;
  }
  if (!summary) {
    return (
      <section id="marks" className="rounded-[8px] border border-[#E5E7EB] bg-white px-6 py-10 text-center">
        <p role="alert" className="text-[13px] text-[#64748B]">{register.error || "The marks register could not be loaded."}</p>
        <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => register.reload()}>
          Try again
        </Button>
      </section>
    );
  }

  const hasRoster = summary.eligible > 0;
  const editable = canEvaluate && graded;

  return (
    <section id="marks" aria-labelledby="marks-heading" className="scroll-mt-4 overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white">
      <div className="flex flex-col gap-3 border-b border-[#E5E7EB] px-5 py-3.5 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
          <h2 id="marks-heading" className="text-[15.5px] font-semibold text-[#142B49]">Marks register</h2>
          <div className="relative w-full sm:w-[260px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" aria-hidden="true" />
            <label htmlFor="project-register-search" className="sr-only">
              Search trainees
            </label>
            <Input
              id="project-register-search"
              type="search"
              placeholder="Search trainee or reg. no."
              className="h-9 rounded-[6px] pl-9 text-[13px]"
              value={register.searchInput}
              onChange={(e) => register.setSearchInput(e.target.value)}
              disabled={!hasRoster}
            />
          </div>
          <p className="flex flex-wrap items-center gap-2.5 text-[12.5px] text-[#64748B]" aria-label="Evaluation counts">
            <span>
              <span className="font-semibold tabular-nums text-emerald-700">{summary.evaluated}</span> evaluated
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <span className="font-semibold tabular-nums text-[#DE896A]">{summary.pending}</span> awaiting evaluation
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <span className="font-semibold tabular-nums text-[#64748B]">{summary.notSubmitted}</span> not submitted
            </span>
            {drafts.dirtyCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-[#8C4438]" role="status">
                  {drafts.dirtyCount} unsaved{drafts.invalidCount > 0 ? ` (${drafts.invalidCount} invalid)` : ""}
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="outline" size="icon" className="h-9 w-9 rounded-[6px]" aria-label="Refresh register" onClick={refresh} disabled={register.loading || saving}>
                <RefreshCw className={`h-4 w-4 ${register.loading ? "animate-spin text-[#DE896A] motion-reduce:animate-none" : ""}`} aria-hidden="true" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Refresh register</TooltipContent>
          </Tooltip>

          {canEvaluate && (
            <Button
              variant="outline"
              className="h-9 rounded-[6px] px-3.5 text-[13px]"
              disabled={!graded || summary.submitted === 0}
              title={!graded ? "Set maximum marks on the project to grade it" : summary.submitted === 0 ? "No trainee has submitted yet" : undefined}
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

      {!graded && (
        <p className="border-b border-[#E5E7EB] bg-[#FDF8F6] px-5 py-2 text-[12.5px] text-[#8C4438]">
          This project has no maximum marks, so it is not graded. Edit the project and set maximum marks to record marks.
        </p>
      )}

      {hasRoster ? (
        <>
          <div className="max-h-[560px] overflow-auto">
            <table className="w-full min-w-[900px] border-collapse">
              <colgroup>
                <col className="w-[130px]" />
                <col className="w-[190px]" />
                <col />
                <col className="w-[104px]" />
                <col className="w-[210px]" />
                <col className="w-[120px]" />
                <col className="w-[110px]" />
              </colgroup>
              <thead className="sticky top-0 z-10 border-b border-[#E5E7EB] bg-[#F8FAFC]">
                <tr className="h-[40px] text-[12.5px] font-medium text-[#64748B]">
                  <th scope="col" className="px-4 text-left">Registration no.</th>
                  <th scope="col" className="px-4 text-left">Trainee</th>
                  <th scope="col" className="px-4 text-left">Submission</th>
                  <th scope="col" className="px-3 text-center">{graded ? `Marks (max ${max})` : "Marks"}</th>
                  <th scope="col" className="px-4 text-left">Remarks</th>
                  <th scope="col" className="px-4 text-center">Status</th>
                  <th scope="col" className="px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {rows.map((r) => {
                  const d = drafts.valueOf(r);
                  const changed = drafts.changed(r);
                  const problem = drafts.problem(r);
                  const canMark = editable && Boolean(r.submissionId);
                  return (
                    <tr
                      key={r.enrollmentId}
                      data-enrollment-row={r.enrollmentId}
                      className={`h-[56px] align-middle transition-colors duration-700 ${highlightId === r.enrollmentId ? "bg-[#FFF1D6]" : changed ? "bg-[#FDF8F6]" : "hover:bg-[#F8FAFC]"}`}
                    >
                      <td className="truncate px-4 text-[13px] tabular-nums text-[#142B49]">{r.registrationNumber || "—"}</td>
                      <td className="px-4">
                        <p className="truncate text-[13.5px] font-medium text-[#142B49]" title={r.name}>{r.name}</p>
                        <p className="mt-0.5 truncate text-[12px] text-[#64748B]">{r.batchName}</p>
                      </td>
                      <td className="px-4">
                        {r.submissionId ? (
                          <div className="min-w-0 leading-tight">
                            <p className="truncate text-[13px] text-[#142B49]" title={r.fileName ?? undefined}>{r.fileName ?? "Submission"}</p>
                            <div className="mt-0.5 flex items-center gap-1.5">
                              <DateTimeCell value={r.submittedAt} />
                              {r.isLate && <StatusBadge status="LATE" />}
                            </div>
                          </div>
                        ) : (
                          <span className="text-[13px] text-[#64748B]">Not submitted</span>
                        )}
                      </td>
                      <td className="px-3 text-center">
                        <Input
                          aria-label={`Marks for ${r.name}`}
                          inputMode="decimal"
                          disabled={!canMark}
                          value={d.marks}
                          placeholder="—"
                          onChange={(e) => drafts.edit(r, { marks: e.target.value })}
                          aria-invalid={Boolean(problem)}
                          title={!r.submissionId ? "Only trainees who have submitted can be marked" : (problem ?? undefined)}
                          className={`mx-auto h-9 w-[88px] rounded-[6px] text-center text-[13px] tabular-nums ${problem ? "border-red-400" : ""}`}
                        />
                      </td>
                      <td className="px-4">
                        <Input
                          aria-label={`Remarks for ${r.name}`}
                          disabled={!canMark}
                          value={d.remarks}
                          maxLength={500}
                          placeholder="Add remarks"
                          onChange={(e) => drafts.edit(r, { remarks: e.target.value })}
                          className="h-9 w-full rounded-[6px] text-[13px]"
                        />
                      </td>
                      <td className="px-4 text-center">
                        <span
                          className={`inline-flex h-[22px] items-center whitespace-nowrap rounded-[6px] px-2 text-[11.5px] font-medium ${
                            r.status === "EVALUATED" ? "bg-emerald-50 text-emerald-700" : r.status === "PENDING" ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-[#64748B]"
                          }`}
                          title={r.evaluatedAt ? `Evaluated ${new Date(r.evaluatedAt).toLocaleString("en-GB")}${r.evaluatedBy ? ` by ${r.evaluatedBy}` : ""}` : undefined}
                        >
                          {STATUS_LABEL[r.status]}
                        </span>
                        {changed && <span className="sr-only"> (unsaved changes)</span>}
                      </td>
                      <td className="px-4">
                        {r.submissionId ? (
                          <div className="flex items-center justify-end gap-1">
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 rounded-[6px] text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#142B49]"
                                  aria-label={`Download ${r.fileName ?? "submission"}`}
                                  disabled={downloading === r.submissionId}
                                  onClick={() => void download(r)}
                                >
                                  <Download className="h-4 w-4" aria-hidden="true" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>Download</TooltipContent>
                            </Tooltip>
                            <Button asChild variant="ghost" size="sm" className="group h-[30px] rounded-[6px] px-2.5 text-[12.5px] font-medium text-[#8C4438] hover:bg-[#FDF3F0]">
                              <Link href={`/trainer/projects/${encodeURIComponent(r.submissionId)}`} aria-label={`View submission by ${r.name}`}>
                                <span>View</span>
                                <ArrowRight className="ml-1 h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
                              </Link>
                            </Button>
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {rows.length === 0 && !register.loading && <p className="px-6 py-10 text-center text-[13px] text-[#64748B]">No trainees match your search.</p>}
          </div>
          {editable && (
            <p className="border-t border-[#E5E7EB] bg-[#F8FAFC]/50 px-5 py-2 text-[12px] text-[#64748B]">
              Leave marks blank for trainees not yet evaluated (0 is a valid mark). Only trainees who have submitted can be marked.
            </p>
          )}
        </>
      ) : (
        <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
          <span className="flex h-10 w-10 items-center justify-center rounded-[8px] border border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]">
            <Users className="h-5 w-5" aria-hidden="true" />
          </span>
          <p className="mt-3 text-[14.5px] font-semibold text-[#142B49]">No trainees in these batches</p>
          <p className="mt-1 max-w-md text-[12.5px] text-[#64748B]">Trainees appear here once they are enrolled in the assigned batches.</p>
        </div>
      )}

      <MarksUploadDialog
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        assignmentId={assignmentId}
        source={source}
        hasEligibleTrainees={summary.submitted > 0}
        onSaved={() => drafts.clear()}
        onMissing={refresh}
      />
    </section>
  );
}
