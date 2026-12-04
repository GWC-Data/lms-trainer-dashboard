"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Download, ExternalLink, Maximize2, Minimize2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { StatusBadge, humanize } from "@/components/data/StatusBadge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Skeleton } from "@/components/ui/Skeleton";
import {
  MaterialViewer,
  formatSize,
  iconFor,
  kindLabel,
  kindOf,
  useMaterialAsset,
} from "@/features/materials/MaterialViewer";
import { mutate, type Envelope } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { apiErrorMessage, parseApiError } from "@/lib/apiErrors";
import { usePublishCrumbTitle } from "@/lib/crumbTitles";
import { cn } from "@/lib/utils";
import { deduplicatedGet } from "@/services/api/apiClient";
import { getModule } from "@/services/api/moduleViewerApi";
import { useAppSelector } from "@/store/hooks";
import styles from "./MaterialViewer.module.css";

/**
 * Learning material workspace (/trainer/content/documents/[materialId]).
 * Prioritises the inline document reader while keeping material metadata compact and structured.
 * Reuses GET /materials/:id, GET /modules/:id, and the shared MaterialViewer component.
 */
export default function MaterialDetailPage({ materialId }: { materialId: string }) {
  const router = useRouter();
  const authUser = useAppSelector((state) => state.auth.user);
  const currentUserId = String(authUser?.id ?? "");
  const canDelete = (authUser?.permissions ?? []).includes("material:delete");

  const [material, setMaterial] = useState<Row | null>(null);
  const [moduleTitle, setModuleTitle] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; notFound: boolean } | null>(null);
  const [tick, setTick] = useState(0);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const asset = useMaterialAsset(material);
  usePublishCrumbTitle(materialId, material?.title ? String(material.title) : undefined);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setModuleTitle("");
    deduplicatedGet<Envelope<Row>>(`/materials/${encodeURIComponent(materialId)}`)
      .then(async (response) => {
        if (cancelled) return;
        const row = response.data;
        setMaterial(row);
        if (row.courseModuleId) {
          try {
            const mod = await getModule(String(row.courseModuleId));
            if (!cancelled && mod.title) setModuleTitle(String(mod.title));
          } catch {
            /* module title is optional context */
          }
        }
      })
      .catch((cause) => {
        if (cancelled) return;
        const status = (cause as { response?: { status?: number } })?.response?.status;
        setMaterial(null);
        setError({
          message: parseApiError(cause, "The material could not be loaded.").message,
          notFound: status === 404 || status === 400,
        });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [materialId, tick]);

  // Filters on the Materials page are restored when returning (flag read there).
  const back = (
    <Link
      href="/trainer/content/documents"
      onClick={(event) => {
        event.preventDefault();
        try {
          sessionStorage.setItem("trainer.materials.restore", "1");
        } catch {
          /* ignore */
        }
        router.push("/trainer/content/documents");
      }}
      className="group inline-flex w-fit items-center gap-1.5 rounded-[6px] text-[13px] font-medium text-[#8C4438] transition-colors duration-150 hover:text-[#3F1C16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
    >
      <ArrowLeft
        className="h-4 w-4 transition-transform duration-150 group-hover:-translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:transform-none"
        aria-hidden="true"
      />
      Back to materials
    </Link>
  );

  if (loading) {
    return (
      <div
        className={cn(styles.workspaceShell, "flex min-w-0 flex-col gap-4")}
        role="status"
        aria-label="Loading material"
      >
        {back}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-2">
            <Skeleton className="h-7 w-64 rounded-[6px]" />
            <Skeleton className="h-4 w-80 rounded-[6px]" />
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="h-8 w-20 rounded-[6px]" />
            <Skeleton className="h-8 w-24 rounded-[6px]" />
            <Skeleton className="h-8 w-24 rounded-[6px]" />
          </div>
        </div>
        <Skeleton className="h-[68px] w-full rounded-[8px]" />
        <Skeleton className="min-h-[320px] w-full flex-1 rounded-[8px]" />
      </div>
    );
  }

  if (error || !material) {
    return (
      <div className={cn(styles.pageEnter, "space-y-4")}>
        {back}
        <div
          role="alert"
          className="flex flex-col items-center gap-3 rounded-[8px] border border-[#E5E7EB] bg-white px-6 py-12 text-center"
        >
          <p className="text-[15px] font-semibold text-[#142B49]">
            {error?.notFound ? "Material not found" : "The material could not be loaded"}
          </p>
          <p className="max-w-md text-[13px] text-[#64748B]">
            {error?.notFound
              ? "This material does not exist, or it is not part of a course or batch you are assigned to."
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

  const kind = kindOf(material);
  const TypeIcon = iconFor(material, kind);
  const size = formatSize(material.sizeBytes);
  const scope = material.batchId
    ? String(material.batchName ?? "One batch")
    : "All batches of the course";
  const fileType =
    material.hasFile === true
      ? kindLabel(material, kind)
      : material.type
        ? humanize(String(material.type))
        : "";

  const info: Array<{ label: string; value: string; wide?: boolean }> = [
    { label: "Course", value: String(material.courseName ?? ""), wide: true },
    { label: "Module", value: moduleTitle, wide: true },
    { label: "Batch scope", value: scope, wide: true },
    { label: "File type", value: fileType },
    { label: "File size", value: material.hasFile === true ? size : "" },
  ].filter((item) => item.value);

  const canPreviewOpen = asset.previewable;
  const rawTitle = String(material.title ?? "Material");
  const description = material.description ? String(material.description).trim() : "";
  const canDeleteMaterial = Boolean(
    canDelete && material.batchId && String(material.uploadedBy ?? "") === currentUserId
  );

  return (
    <div className={cn(styles.pageEnter, styles.workspaceShell, "flex min-w-0 flex-col gap-2.5 pb-2 lg:pb-0")}>
      {/* Compact Page Header */}
      <div className="flex shrink-0 flex-col gap-1.5">
        {back}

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
                {rawTitle}
              </h1>
              {material.status ? <StatusBadge status={material.status} showDot /> : null}
            </div>
            {description ? (
              <p className="mt-0.5 max-w-3xl line-clamp-2 whitespace-pre-wrap break-words text-[12.5px] font-normal leading-[1.45] text-[#64748B]" title={description}>
                {description}
              </p>
            ) : null}
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {canPreviewOpen && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={asset.openInTab}
                  disabled={!asset.state.url}
                  className="h-8 gap-1.5 rounded-[6px] px-2.5 text-[13px] text-[#142B49]"
                  title="Open in new tab"
                >
                  <ExternalLink className="h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
                  <span>Open</span>
                </Button>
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
              </>
            )}

            {asset.link && (
              <Button
                asChild
                variant={asset.hasFile ? "outline" : "default"}
                size="sm"
                className="h-8 gap-1.5 rounded-[6px] px-3 text-[13px]"
              >
                <a href={asset.link} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Open</span>
                </a>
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

            {canDeleteMaterial && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setDeleteOpen(true)}
                className="h-8 gap-1.5 rounded-[6px] border-red-200 px-3 text-[13px] text-red-600 hover:border-red-300 hover:bg-red-50 hover:text-red-700"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Delete</span>
              </Button>
            )}
          </div>
        </header>
      </div>

      {/* Compact Structured Metadata Strip */}
      {info.length > 0 && (
        <dl className="grid shrink-0 grid-cols-2 gap-x-6 gap-y-1.5 rounded-[8px] border border-[#E5E7EB] bg-white px-4 py-2 sm:grid-cols-3 lg:flex lg:flex-wrap lg:items-center lg:justify-between lg:gap-x-8 lg:gap-y-1.5">
          {info.map(({ label, value, wide }) => (
            <div
              key={label}
              className={cn(
                "min-w-0",
                wide ? "lg:min-w-[140px] lg:flex-[1.25_1_0%]" : "lg:min-w-[84px] lg:flex-[0.65_0_auto]"
              )}
            >
              <dt className="text-[11.5px] font-normal leading-4 text-[#64748B]">{label}</dt>
              <dd
                className="truncate text-[13px] font-medium leading-[18px] text-[#142B49]"
                title={value}
              >
                {value}
              </dd>
            </div>
          ))}
        </dl>
      )}

      {/* Full-Remaining-Height Document Reading Workspace */}
      <section
        aria-label={rawTitle}
        className="flex min-w-0 flex-col overflow-clip rounded-[8px] border border-[#E5E7EB] bg-white"
        data-kind={kind}
      >
        <MaterialViewer material={material} asset={asset} hideTitle hideHeaderActions />
      </section>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={(next) => {
          if (!next) setDeleteOpen(false);
        }}
        title="Delete material"
        description={`Delete ${rawTitle}? This cannot be undone.`}
        confirmLabel="Delete"
        variant="destructive"
        busy={deleting}
        onConfirm={async () => {
          if (deleting) return;
          setDeleting(true);
          try {
            await mutate("delete", `/materials/${encodeURIComponent(materialId)}`);
            toast.success("Material deleted.");
            setDeleteOpen(false);
            router.replace("/trainer/content/documents");
          } catch (cause) {
            toast.error(apiErrorMessage(cause, "Could not delete material."));
          } finally {
            setDeleting(false);
          }
        }}
      />
    </div>
  );
}
