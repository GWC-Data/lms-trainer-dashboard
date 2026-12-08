"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Download, Maximize2, Minimize2 } from "lucide-react";
import { toast } from "sonner";
import { StatusBadge } from "@/components/data/StatusBadge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Skeleton } from "@/components/ui/Skeleton";
import { MaterialViewer, formatSize, iconFor, kindLabel, kindOf, useMaterialAsset } from "@/features/materials/MaterialViewer";
import viewerStyles from "@/features/materials/MaterialViewer.module.css";
import type { Row } from "@/features/workspace/resources";
import { REMARKS_LIMIT, marksProblem } from "@/features/assignments/inlineMarks";
import { apiErrorMessage, parseApiError } from "@/lib/apiErrors";
import { useLeaveGuard } from "@/lib/confirmDiscard";
import { useAppSelector } from "@/store/hooks";
import { usePublishCrumbTitle } from "@/lib/crumbTitles";
import { cn } from "@/lib/utils";
import { apiClient } from "@/services/api/apiClient";
import {
  getProject,
  getProjectMarksRegister,
  projectFilePath,
  projectStatusCode,
  projectTitle,
  saveProjectMarks,
  type ProjectRecord,
  type ProjectRegisterRow,
} from "@/services/api/projectsApi";
import { safeInternalPath } from "@/lib/safeInternalPath";
import { formatSubmittedAt } from "./format";

const BACK = "/trainer/projects";

/** Back target passed by the Submissions tab (it carries the tab and its filters). Only Projects pages are honoured. */
const safeBack = (value: string | null): string | null => safeInternalPath(value, [BACK]);

/**
 * Marks and remarks for this one trainee on the assigned project they answered: the same PUT /project-assignments/:id/marks
 * as the register, with the row's version as expectedVersion. Plain (unlinked) submissions have nothing to mark.
 */
function SubmissionMarksCard({ project, onDirty }: { project: ProjectRecord; onDirty: (dirty: boolean) => void }) {
  const assignmentId = project.assignmentId ?? "";
  const canEvaluate = String(useAppSelector((state) => state.auth.user?.role) ?? "").toUpperCase() === "TRAINER";
  const [row, setRow] = useState<ProjectRegisterRow | null>(null);
  const [maxMarks, setMaxMarks] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [marks, setMarks] = useState("");
  const [remarks, setRemarks] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError("");
    getProjectMarksRegister(assignmentId, controller.signal)
      .then((register) => {
        if (controller.signal.aborted) return;
        const found = register.rows.find((r) => r.submissionId === project.id) ?? null;
        setRow(found);
        setMaxMarks(register.assignment.maxMarks);
        setMarks(found?.obtainedMarks == null ? "" : String(found.obtainedMarks));
        setRemarks(found?.remarks ?? "");
      })
      .catch((cause) => {
        if (!controller.signal.aborted) setLoadError(apiErrorMessage(cause, "The marks could not be loaded."));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [assignmentId, project.id, tick]);

  const savedMarks = row?.obtainedMarks == null ? "" : String(row.obtainedMarks);
  const savedRemarks = row?.remarks ?? "";
  const changed = marks.trim() !== savedMarks || remarks.trim() !== savedRemarks.trim();
  const problem = maxMarks === null ? "This project is not graded" : marks.trim() === "" ? null : marksProblem(marks, maxMarks);
  const canSave = canEvaluate && row !== null && maxMarks !== null && changed && marks.trim() !== "" && !problem && !saving;
  useEffect(() => onDirty(changed), [changed, onDirty]);

  const save = async () => {
    if (!canSave || !row) return;
    setSaving(true);
    setSaveError("");
    try {
      await saveProjectMarks(assignmentId, [{ enrollmentId: row.enrollmentId, obtainedMarks: Number(marks), remarks: remarks.trim() || null, expectedVersion: row.version }], "MANUAL");
      toast.success("Marks saved");
      setTick((n) => n + 1);
    } catch (cause) {
      const status = (cause as { response?: { status?: number } })?.response?.status;
      setSaveError(status === 409 ? "Changed by someone else. Reloaded the latest marks, review and save again." : apiErrorMessage(cause, "Marks could not be saved."));
      if (status === 409) setTick((n) => n + 1);
    } finally {
      setSaving(false);
    }
  };

  if (loading && !row) return <div className="h-[72px] shrink-0 animate-pulse rounded-[8px] border border-[#E5E7EB] bg-[#F8FAFC]" aria-label="Loading marks" />;
  if (loadError && !row) {
    return (
      <section aria-label="Marks" className="flex shrink-0 items-center justify-between gap-3 rounded-[8px] border border-[#E5E7EB] bg-white px-4 py-3">
        <p role="alert" className="text-[13px] text-[#64748B]">{loadError}</p>
        <Button type="button" variant="outline" size="sm" onClick={() => setTick((n) => n + 1)}>Try again</Button>
      </section>
    );
  }
  if (!row) return null;

  const editable = canEvaluate && maxMarks !== null;
  return (
    <section aria-label="Marks and remarks" className="shrink-0 rounded-[8px] border border-[#E5E7EB] bg-white px-4 py-3">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
        <div className="flex items-center gap-2 lg:w-[210px] lg:shrink-0">
          <div>
            <label htmlFor="submission-marks" className="block text-[11.5px] leading-4 text-[#64748B]">
              {maxMarks === null ? "Marks" : `Marks (max ${maxMarks})`}
            </label>
            <Input
              id="submission-marks"
              inputMode="decimal"
              value={marks}
              disabled={!editable || saving}
              placeholder="—"
              aria-invalid={Boolean(problem && changed)}
              onChange={(e) => setMarks(e.target.value)}
              className={`mt-0.5 h-9 w-[96px] rounded-[6px] text-center text-[13px] tabular-nums ${problem && changed ? "border-red-400" : ""}`}
            />
          </div>
          <StatusBadge status={row.status} label={row.status === "PENDING" ? "Awaiting evaluation" : undefined} className="mt-4" />
        </div>
        <div className="min-w-0 flex-1">
          <label htmlFor="submission-remarks" className="block text-[11.5px] leading-4 text-[#64748B]">Remarks</label>
          <Input
            id="submission-remarks"
            value={remarks}
            maxLength={REMARKS_LIMIT}
            disabled={!editable || saving}
            placeholder="Add remarks"
            onChange={(e) => setRemarks(e.target.value)}
            className="mt-0.5 h-9 w-full rounded-[6px] text-[13px]"
          />
        </div>
        {canEvaluate && (
          <Button type="button" className="h-9 rounded-[6px] px-4 text-[13px]" onClick={() => void save()} isLoading={saving} disabled={!canSave}>
            {saving ? "Saving..." : "Save marks"}
          </Button>
        )}
      </div>
      {problem && changed && <p role="alert" className="mt-1.5 text-[12px] text-red-600">{problem}</p>}
      {!problem && marks.trim() === "" && changed && <p className="mt-1.5 text-[12px] text-[#64748B]">Enter marks to save.</p>}
      {saveError && <p role="alert" className="mt-1.5 text-[12px] text-red-600">{saveError}</p>}
      {maxMarks === null && <p className="mt-1.5 text-[12px] text-[#8C4438]">This project has no maximum marks, so it is not graded.</p>}
    </section>
  );
}

/**
 * /trainer/projects/[projectId]. The record comes from the scoped GET /projects/:id (so a direct link or a refresh
 * works), and the document is streamed through GET /projects/:id/file only when it is previewed or downloaded.
 * PDFs render in the shared viewer; Word files are offered as a download.
 */
export default function ProjectDetailPage({ projectId }: { projectId: string }) {
  const [project, setProject] = useState<ProjectRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; notFound: boolean } | null>(null);
  const [tick, setTick] = useState(0);
  const [back, setBack] = useState<string | null>(null);
  const { setDirty, leave } = useLeaveGuard();
  useEffect(() => setBack(safeBack(new URLSearchParams(window.location.search).get("back"))), []);

  usePublishCrumbTitle(projectId, project ? projectTitle(project) : undefined);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    getProject(projectId, controller.signal)
      .then((record) => {
        if (!controller.signal.aborted) setProject(record);
      })
      .catch((cause) => {
        if (controller.signal.aborted) return;
        const status = projectStatusCode(cause);
        setProject(null);
        setError({ message: parseApiError(cause, "The project could not be loaded.").message, notFound: status === 404 || status === 400 });
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [projectId, tick]);

  const adapter = useMemo<Row | null>(() => {
    if (!project) return null;
    return {
      id: project.id,
      title: project.fileName,
      hasFile: true,
      fileName: project.fileName,
      mimeType: project.mimeType,
      sizeBytes: project.sizeBytes,
      type: "DOCUMENT",
    };
  }, [project]);

  const fetchBlob = useCallback(
    async (signal: AbortSignal) => {
      const response = await apiClient.get<Blob>(projectFilePath(projectId, false), { responseType: "blob", signal });
      const contentType = (response.headers?.["content-type"] as string | undefined) || project?.mimeType || "application/octet-stream";
      return { blob: response.data, contentType };
    },
    [projectId, project?.mimeType]
  );

  const asset = useMaterialAsset(adapter, { customFetchBlob: fetchBlob, customDownloadPath: projectFilePath(projectId, true) });

  const backLink = (
    <Link
      href={back ?? BACK}
      onClick={(event) => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0) return;
        event.preventDefault();
        void leave(back ?? BACK);
      }}
      className="group inline-flex w-fit items-center gap-1.5 rounded-[6px] text-[13px] font-medium text-[#8C4438] transition-colors duration-150 hover:text-[#3F1C16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
    >
      <ArrowLeft className="h-4 w-4 transition-transform duration-150 group-hover:-translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:transform-none" aria-hidden="true" />
      {back ? "Back to submissions" : "Back to projects"}
    </Link>
  );

  if (loading) {
    return (
      <div className={cn(viewerStyles.workspaceShell, "flex min-w-0 flex-col gap-4")} role="status" aria-label="Loading project">
        {backLink}
        <Skeleton className="h-12 w-72 rounded-[6px]" />
        <Skeleton className="h-[88px] w-full rounded-[8px]" />
        <Skeleton className="min-h-[360px] w-full flex-1 rounded-[8px]" />
      </div>
    );
  }

  if (error || !project || !adapter) {
    return (
      <div className={cn(viewerStyles.pageEnter, "space-y-4")}>
        {backLink}
        <div role="alert" className="flex flex-col items-center gap-3 rounded-[8px] border border-[#E5E7EB] bg-white px-6 py-12 text-center">
          <p className="text-[15px] font-semibold text-[#142B49]">{error?.notFound ? "Project not found" : "The project could not be loaded"}</p>
          <p className="max-w-md text-[13px] text-[#64748B]">
            {error?.notFound ? "This submission does not exist, or it is not from a batch you are assigned to." : error?.message}
          </p>
          {!error?.notFound && (
            <Button type="button" variant="outline" size="sm" onClick={() => setTick((n) => n + 1)}>
              Try again
            </Button>
          )}
        </div>
      </div>
    );
  }

  const kind = kindOf(adapter);
  const TypeIcon = iconFor(adapter, kind);
  const title = projectTitle(project);

  const metaItems: Array<{ label: string; value: string }> = [
    { label: "Trainee", value: project.traineeName ?? "" },
    { label: "Registration no.", value: project.registrationNumber ?? "" },
    { label: "Institution", value: project.institutionName },
    { label: "Course", value: project.courseName },
    { label: "Batch", value: project.batchName },
    { label: "Submitted on", value: formatSubmittedAt(project.createdAt) },
    { label: "File type", value: kindLabel(adapter, kind) },
    { label: "File size", value: formatSize(project.sizeBytes) },
  ].filter((item) => Boolean(item.value));

  return (
    <div className={cn(viewerStyles.pageEnter, viewerStyles.workspaceShell, "flex min-w-0 flex-col gap-2.5 pb-2 lg:pb-0")}>
      <div className="flex shrink-0 flex-col gap-1.5">
        {backLink}
        <header className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] border border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]" aria-hidden="true">
                <TypeIcon className="h-4 w-4" />
              </span>
              <h1 className="min-w-0 break-words text-[20px] font-semibold leading-[26px] tracking-[-0.015em] text-[#142B49] sm:text-[22px] sm:leading-[28px]">{title}</h1>
            </div>
            <p className="mt-0.5 break-words text-[12.5px] leading-4 text-[#64748B]">{project.fileName}</p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {asset.previewable && (
              <Button type="button" variant="outline" size="sm" onClick={asset.toggleFullscreen} disabled={!asset.state.url} className="h-8 gap-1.5 rounded-[6px] px-2.5 text-[13px] text-[#142B49]">
                {asset.isFullscreen ? <Minimize2 className="h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" /> : <Maximize2 className="h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />}
                <span>{asset.isFullscreen ? "Exit" : "Fullscreen"}</span>
              </Button>
            )}
            {asset.hasFile && (
              <Button type="button" size="sm" onClick={asset.download} isLoading={asset.downloading} disabled={asset.downloading} className="h-8 gap-1.5 rounded-[6px] px-3 text-[13px]">
                {!asset.downloading && <Download className="h-3.5 w-3.5" aria-hidden="true" />}
                <span>Download</span>
              </Button>
            )}
          </div>
        </header>
      </div>

      <dl className="grid shrink-0 grid-cols-2 gap-x-6 gap-y-2 rounded-[8px] border border-[#E5E7EB] bg-white px-4 py-2.5 sm:grid-cols-4">
        {metaItems.map((item) => (
          <div key={item.label} className="min-w-0">
            <dt className="text-[11.5px] font-normal leading-4 text-[#64748B]">{item.label}</dt>
            <dd className="truncate text-[13px] font-medium leading-[18px] text-[#142B49]" title={item.value}>
              {item.value}
            </dd>
          </div>
        ))}
      </dl>

      {project.assignmentId && <SubmissionMarksCard project={project} onDirty={setDirty} />}

      <section aria-label={project.fileName} className="flex min-w-0 flex-col overflow-clip rounded-[8px] border border-[#E5E7EB] bg-white" data-kind={kind}>
        <MaterialViewer material={adapter} asset={asset} hideTitle hideHeaderActions />
      </section>
    </div>
  );
}
