"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Download, Maximize2, Minimize2 } from "lucide-react";
import { StatusBadge } from "@/components/data/StatusBadge";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import {
  MaterialViewer,
  formatSize,
  iconFor,
  kindLabel,
  kindOf,
  useMaterialAsset,
} from "@/features/materials/MaterialViewer";
import viewerStyles from "@/features/materials/MaterialViewer.module.css";
import type { Row } from "@/features/workspace/resources";
import { parseApiError } from "@/lib/apiErrors";
import { usePublishCrumbTitle } from "@/lib/crumbTitles";
import { cn } from "@/lib/utils";
import { apiClient } from "@/services/api/apiClient";
import { attachmentPath, getAssignment, type AssignmentRecord } from "@/services/api/assignmentsApi";

/**
 * Inline assignment attachment preview workspace (/trainer/assignments/[assignmentId]/attachment).
 * Reuses the shared MaterialViewer & workspace layout so trainers can read attachments directly in the portal.
 */
export default function AssignmentAttachmentPage({ assignmentId }: { assignmentId: string }) {
  const [assignment, setAssignment] = useState<AssignmentRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; notFound: boolean } | null>(null);
  const [tick, setTick] = useState(0);

  usePublishCrumbTitle(assignmentId, assignment?.title);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    getAssignment(assignmentId, controller.signal)
      .then((record) => {
        if (!controller.signal.aborted) setAssignment(record);
      })
      .catch((cause) => {
        if (controller.signal.aborted) return;
        const status = (cause as { response?: { status?: number } })?.response?.status;
        setAssignment(null);
        setError({
          message: parseApiError(cause, "The assignment could not be loaded.").message,
          notFound: status === 404 || status === 400,
        });
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [assignmentId, tick]);

  const materialAdapter = useMemo<Row | null>(() => {
    if (!assignment) return null;
    return {
      id: assignment.id,
      title: assignment.attachmentName || assignment.title,
      hasFile: Boolean(assignment.attachmentName),
      fileName: assignment.attachmentName ?? undefined,
      mimeType: assignment.attachmentMimeType ?? undefined,
      sizeBytes: assignment.attachmentSizeBytes ?? undefined,
      type: "DOCUMENT",
    };
  }, [assignment]);

  const fetchAttachmentBlob = useCallback(
    async (signal: AbortSignal) => {
      const response = await apiClient.get<Blob>(attachmentPath(assignmentId, false), {
        responseType: "blob",
        signal,
      });
      const contentType =
        (response.headers?.["content-type"] as string | undefined) ||
        assignment?.attachmentMimeType ||
        "application/octet-stream";
      return { blob: response.data, contentType };
    },
    [assignmentId, assignment?.attachmentMimeType]
  );

  const asset = useMaterialAsset(materialAdapter, {
    customFetchBlob: fetchAttachmentBlob,
    customDownloadPath: attachmentPath(assignmentId, true),
  });

  const backHref = `/trainer/assignments/${encodeURIComponent(assignmentId)}`;
  const backLink = (
    <Link
      href={backHref}
      className="group inline-flex w-fit items-center gap-1.5 rounded-[6px] text-[13px] font-medium text-[#8C4438] transition-colors duration-150 hover:text-[#3F1C16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
    >
      <ArrowLeft
        className="h-4 w-4 transition-transform duration-150 group-hover:-translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:transform-none"
        aria-hidden="true"
      />
      Back to assignment
    </Link>
  );

  if (loading) {
    return (
      <div
        className={cn(viewerStyles.workspaceShell, "flex min-w-0 flex-col gap-4")}
        role="status"
        aria-label="Loading assignment attachment"
      >
        {backLink}
        <Skeleton className="h-12 w-72 rounded-[6px]" />
        <Skeleton className="h-[64px] w-full rounded-[8px]" />
        <Skeleton className="min-h-[360px] w-full flex-1 rounded-[8px]" />
      </div>
    );
  }

  if (error || !assignment || !materialAdapter) {
    return (
      <div className={cn(viewerStyles.pageEnter, "space-y-4")}>
        {backLink}
        <div
          role="alert"
          className="flex flex-col items-center gap-3 rounded-[8px] border border-[#E5E7EB] bg-white px-6 py-12 text-center"
        >
          <p className="text-[15px] font-semibold text-[#142B49]">
            {error?.notFound ? "Assignment not found" : "The attachment could not be loaded"}
          </p>
          <p className="max-w-md text-[13px] text-[#64748B]">
            {error?.notFound
              ? "This assignment does not exist, or it is not part of a batch you are assigned to."
              : error?.message}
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

  const kind = kindOf(materialAdapter);
  const TypeIcon = iconFor(materialAdapter, kind);
  const size = formatSize(assignment.attachmentSizeBytes);
  const fileType = assignment.attachmentName ? kindLabel(materialAdapter, kind) : "";

  const metaItems: Array<{ label: string; value: string }> = [
    { label: "Course", value: assignment.courseName },
    { label: "Batch", value: assignment.batchName },
    { label: "File type", value: fileType },
    { label: "File size", value: size },
  ].filter((item) => Boolean(item.value));

  return (
    <div className={cn(viewerStyles.pageEnter, viewerStyles.workspaceShell, "flex min-w-0 flex-col gap-2.5 pb-2 lg:pb-0")}>
      <div className="flex shrink-0 flex-col gap-1.5">
        {backLink}

        <header className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] border border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]"
                aria-hidden="true"
              >
                <TypeIcon className="h-4 w-4" />
              </span>
              <h1 className="min-w-0 break-words text-[20px] font-semibold leading-[26px] tracking-[-0.015em] text-[#142B49] sm:text-[22px] sm:leading-[28px]">
                {assignment.title}
              </h1>
              <StatusBadge status={assignment.status} showDot />
            </div>
            {assignment.institutionName && (
              <p className="mt-0.5 text-[12.5px] leading-4 text-[#64748B] break-words">
                {assignment.institutionName}
              </p>
            )}
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {asset.previewable && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={asset.toggleFullscreen}
                disabled={!asset.state.url}
                className="h-8 gap-1.5 rounded-[6px] px-2.5 text-[13px] text-[#142B49]"
              >
                {asset.isFullscreen ? (
                  <Minimize2 className="h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
                )}
                <span>{asset.isFullscreen ? "Exit" : "Fullscreen"}</span>
              </Button>
            )}

            {asset.hasFile && (
              <Button
                type="button"
                size="sm"
                onClick={asset.download}
                isLoading={asset.downloading}
                disabled={asset.downloading}
                className="h-8 gap-1.5 rounded-[6px] px-3 text-[13px]"
              >
                {!asset.downloading && <Download className="h-3.5 w-3.5" aria-hidden="true" />}
                <span>Download</span>
              </Button>
            )}
          </div>
        </header>
      </div>

      {metaItems.length > 0 && (
        <dl className="grid shrink-0 grid-cols-2 gap-x-6 gap-y-1.5 rounded-[8px] border border-[#E5E7EB] bg-white px-4 py-2 sm:grid-cols-4">
          {metaItems.map((item) => (
            <div key={item.label} className="min-w-0">
              <dt className="text-[11.5px] font-normal leading-4 text-[#64748B]">{item.label}</dt>
              <dd className="truncate text-[13px] font-medium leading-[18px] text-[#142B49]" title={item.value}>
                {item.value}
              </dd>
            </div>
          ))}
        </dl>
      )}

      <section
        aria-label={assignment.attachmentName || assignment.title}
        className="flex min-w-0 flex-col overflow-clip rounded-[8px] border border-[#E5E7EB] bg-white"
        data-kind={kind}
      >
        <MaterialViewer material={materialAdapter} asset={asset} hideTitle hideHeaderActions />
      </section>
    </div>
  );
}
