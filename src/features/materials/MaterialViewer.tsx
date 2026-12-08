"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  Download,
  ExternalLink,
  File as FileIcon,
  FileText,
  Image as ImageIcon,
  Link2,
  Maximize2,
  Minimize2,
  Presentation,
  RefreshCw,
  Video,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { downloadAuthenticatedFile } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { apiErrorMessage } from "@/lib/apiErrors";
import { cn } from "@/lib/utils";
import { fetchMaterialBlob, materialFilePath } from "@/services/api/moduleViewerApi";
import styles from "./MaterialViewer.module.css";
import { PdfPagesViewer } from "./PdfPagesViewer";

export type MaterialKind = "pdf" | "image" | "text" | "office" | "link" | "missing" | "other";

export const isHttpUrl = (value: unknown): value is string =>
  typeof value === "string" && /^https?:\/\//i.test(value.trim());

export const kindOf = (m: Row): MaterialKind => {
  const mime = String(m.mimeType ?? "").toLowerCase();
  const name = String(m.fileName ?? "").toLowerCase();
  if (m.hasFile !== true) return m.externalUrl ? "link" : "missing";
  if (mime === "application/pdf" || name.endsWith(".pdf")) return "pdf";
  if (mime.startsWith("image/")) return "image";
  if (mime === "text/plain" || name.endsWith(".txt")) return "text";
  if (/msword|officedocument|ms-powerpoint/.test(mime) || /\.(docx?|pptx?)$/.test(name)) {
    return "office";
  }
  return "other";
};

export const kindLabel = (m: Row, kind: MaterialKind): string => {
  if (kind === "pdf") return "PDF";
  if (kind === "image") return "Image";
  if (kind === "text") return "Text";
  if (kind === "link") return "Link";
  const name = String(m.fileName ?? "");
  const ext = name.includes(".") ? name.split(".").pop()!.toUpperCase() : "";
  return ext || String(m.type ?? "File").toLowerCase().replace(/^./, (c) => c.toUpperCase());
};

export const iconFor = (m: Row, kind: MaterialKind) => {
  if (kind === "image") return ImageIcon;
  if (kind === "link") return Link2;
  if (String(m.type ?? "") === "VIDEO") return Video;
  if (
    String(m.type ?? "") === "PRESENTATION" ||
    /ppt/.test(String(m.fileName ?? "").toLowerCase())
  ) {
    return Presentation;
  }
  if (kind === "pdf" || kind === "text" || kind === "office") return FileText;
  return FileIcon;
};

export const formatSize = (bytes: unknown): string => {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n <= 0) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
};

export const materialMetaLine = (m: Row): string => {
  const kind = kindOf(m);
  const label = kindLabel(m, kind);
  const size = formatSize(m.sizeBytes);
  return [label, size].filter(Boolean).join(" · ");
};

interface MaterialBlobState {
  loading: boolean;
  error: string;
  url: string;
  text: string;
}

export interface MaterialAssetController {
  kind: MaterialKind;
  hasFile: boolean;
  link: string;
  previewable: boolean;
  state: MaterialBlobState;
  downloading: boolean;
  isFullscreen: boolean;
  stageRef: React.RefObject<HTMLDivElement>;
  retry: () => void;
  download: () => Promise<void>;
  openInTab: () => void;
  toggleFullscreen: () => void;
}

const IMAGE_ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2];

/**
 * Manages authenticated blob retrieval, blob URL lifecycle, file download, new-tab opening,
 * and fullscreen control for a single learning material.
 */
export function useMaterialAsset(
  material: Row | null,
  options?: {
    enabled?: boolean;
    /** Optional custom loader for non-material attachments (e.g. assignments). */
    customFetchBlob?: (signal: AbortSignal) => Promise<{ blob: Blob; contentType: string }>;
    /** Optional custom download API path for non-material attachments. */
    customDownloadPath?: string;
  }
): MaterialAssetController {
  const enabled = options?.enabled ?? true;
  const customFetchRef = useRef(options?.customFetchBlob);
  customFetchRef.current = options?.customFetchBlob;
  const customDownloadPath = options?.customDownloadPath;

  const id = material?.id ? String(material.id) : "";
  const kind: MaterialKind = material ? kindOf(material) : "missing";
  const previewable = Boolean(material && (kind === "pdf" || kind === "image" || kind === "text"));

  const [state, setState] = useState<MaterialBlobState>({
    loading: enabled && previewable,
    error: "",
    url: "",
    text: "",
  });
  const [tick, setTick] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(document.fullscreenElement === stageRef.current);
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  // One fetch per selected material; the Blob URL is released when the selection changes or unmounts.
  useEffect(() => {
    if (!enabled || !id || !previewable) {
      setState({ loading: false, error: "", url: "", text: "" });
      return;
    }
    const controller = new AbortController();
    let objectUrl = "";
    setState({ loading: true, error: "", url: "", text: "" });
    const fetcher = customFetchRef.current
      ? customFetchRef.current(controller.signal)
      : fetchMaterialBlob(id, controller.signal);
    fetcher
      .then(async ({ blob, contentType }) => {
        if (controller.signal.aborted) return;
        const typed = blob.type ? blob : new Blob([blob], { type: contentType });
        objectUrl = URL.createObjectURL(typed);
        if (kind === "text") {
          setState({ loading: false, error: "", url: objectUrl, text: await blob.text() });
          return;
        }
        setState({ loading: false, error: "", url: objectUrl, text: "" });
      })
      .catch((cause) => {
        if (controller.signal.aborted) return;
        setState({
          loading: false,
          error: apiErrorMessage(cause, "This file could not be loaded."),
          url: "",
          text: "",
        });
      });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [enabled, id, kind, previewable, tick]);

  const download = useCallback(async () => {
    if (!material || !id || downloading) return;
    setDownloading(true);
    try {
      await downloadAuthenticatedFile(
        customDownloadPath ?? materialFilePath(id, true),
        String(material.fileName ?? "material")
      );
    } catch (cause) {
      toast.error("The file could not be downloaded", { description: apiErrorMessage(cause) });
    } finally {
      setDownloading(false);
    }
  }, [customDownloadPath, downloading, id, material]);

  const openInTab = useCallback(() => {
    if (state.url) window.open(state.url, "_blank", "noopener,noreferrer");
  }, [state.url]);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement === stageRef.current) {
      void document.exitFullscreen?.().catch(() => undefined);
      return;
    }
    void stageRef.current?.requestFullscreen?.().catch(() => undefined);
  }, []);

  const retry = useCallback(() => setTick((n) => n + 1), []);

  const hasFile = material?.hasFile === true;
  const link = material && isHttpUrl(material.externalUrl) ? String(material.externalUrl).trim() : "";

  return {
    kind,
    hasFile,
    link,
    previewable,
    state,
    downloading,
    isFullscreen,
    stageRef,
    retry,
    download,
    openInTab,
    toggleFullscreen,
  };
}

/**
 * Shared inline document/media reader used by both Module Details and Material Details.
 * Supports PDFs, images (with Fit / zoom controls), plain text, external links, and safe download fallbacks.
 */
export function MaterialViewer({
  material,
  hideTitle = false,
  hideHeaderActions = false,
  leadingAction,
  asset: externalAsset,
  scrollInside = false,
}: {
  material: Row;
  hideTitle?: boolean;
  /** When true, Open / Fullscreen / Download live in the parent page header to avoid duplicate actions. */
  hideHeaderActions?: boolean;
  leadingAction?: ReactNode;
  asset?: MaterialAssetController;
  /** Keep PDFs inside a bounded viewport-height scroll container with a visible scrollbar (used beside sticky panels). */
  scrollInside?: boolean;
}) {
  const internalAsset = useMaterialAsset(material, { enabled: !externalAsset });
  const asset = externalAsset ?? internalAsset;
  const { kind, hasFile, link, state, downloading, isFullscreen, stageRef } = asset;

  // Image renderer zoom state (null = fit cleanly within the viewport).
  const [imageZoom, setImageZoom] = useState<number | null>(null);
  const [imageNaturalWidth, setImageNaturalWidth] = useState<number>(0);

  useEffect(() => {
    setImageZoom(null);
    setImageNaturalWidth(0);
  }, [material.id]);

  const description = material.description ? String(material.description) : "";
  const size = formatSize(material.sizeBytes);
  const Glyph = iconFor(material, kind);
  const displayFileName =
    material.fileName && kind !== "link"
      ? String(material.fileName)
      : link || String(material.title ?? "Document");

  const stepImageZoom = (direction: -1 | 1) => {
    setImageZoom((current) => {
      const baseline = current ?? 1;
      if (direction < 0) {
        const prev = [...IMAGE_ZOOM_STEPS].reverse().find((s) => s < baseline - 0.01);
        return prev ?? IMAGE_ZOOM_STEPS[0];
      }
      const next = IMAGE_ZOOM_STEPS.find((s) => s > baseline + 0.01);
      return next ?? IMAGE_ZOOM_STEPS[IMAGE_ZOOM_STEPS.length - 1];
    });
  };

  const fallback = (title: string, hint: string) => (
    <div
      className={cn(
        styles.viewerFade,
        "flex h-full min-h-[260px] flex-col items-center justify-center gap-2.5 bg-white px-6 py-10 text-center"
      )}
    >
      <span className="flex h-11 w-11 items-center justify-center rounded-[8px] border border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]">
        <Glyph className="h-[22px] w-[22px]" aria-hidden="true" />
      </span>
      <p className="text-[14.5px] font-semibold text-[#142B49]">{title}</p>
      <p className="max-w-md text-[13px] leading-relaxed text-[#64748B]">{hint}</p>
    </div>
  );

  return (
    <div className={cn("flex min-w-0 flex-col", scrollInside && "lg:h-full lg:min-h-0")}>
      {/* Compact viewer bar: 40–44px height when acting as a workspace strip, or full module-pane header */}
      {hideHeaderActions ? (
        <div className="flex min-h-[42px] shrink-0 items-center justify-between gap-3 border-b border-[#E5E7EB] bg-white px-4 py-1.5">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {leadingAction}
            <Glyph className="h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
            <Tooltip>
              <TooltipTrigger asChild>
                <span
                  tabIndex={0}
                  className="truncate text-[13px] font-medium text-[#142B49] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] rounded-[4px]"
                >
                  {displayFileName}
                </span>
              </TooltipTrigger>
              <TooltipContent className="max-w-md break-all">{displayFileName}</TooltipContent>
            </Tooltip>
          </div>

          <div className="flex shrink-0 items-center gap-1 text-[13px]">
            {kind === "image" && state.url ? (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => stepImageZoom(-1)}
                  disabled={imageZoom !== null && imageZoom <= IMAGE_ZOOM_STEPS[0]}
                  aria-label="Zoom out"
                  className="h-7 w-7 text-[#64748B] hover:text-[#142B49]"
                >
                  <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setImageZoom(null)}
                  className="h-7 px-2 text-[13px] font-medium tabular-nums text-[#142B49]"
                  title="Reset to fit"
                >
                  {imageZoom === null ? "Fit" : `${Math.round(imageZoom * 100)}%`}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => stepImageZoom(1)}
                  disabled={
                    imageZoom !== null &&
                    imageZoom >= IMAGE_ZOOM_STEPS[IMAGE_ZOOM_STEPS.length - 1]
                  }
                  aria-label="Zoom in"
                  className="h-7 w-7 text-[#64748B] hover:text-[#142B49]"
                >
                  <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </>
            ) : kind === "pdf" && !state.loading && !state.error ? (
              <span className="hidden text-[12px] font-normal text-[#64748B] sm:inline">
                Continuous scroll
              </span>
            ) : kind === "text" && !state.loading && !state.error ? (
              <span className="text-[12px] font-normal text-[#64748B]">Plain text</span>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E5E7EB] bg-white px-4 py-3 sm:px-5">
          <div className="flex min-w-0 flex-1 items-start gap-2.5">
            {leadingAction}
            <div className="min-w-0 flex-1">
              {!hideTitle && (
                <h2 className="break-words text-[15px] font-semibold leading-[22px] text-[#142B49]">
                  {String(material.title ?? "Untitled material")}
                </h2>
              )}
              <p className="mt-0.5 truncate text-[12px] font-normal text-[#64748B]">
                {kindLabel(material, kind)}
                {size ? ` · ${size}` : ""}
                {material.fileName && kind !== "link" ? ` · ${String(material.fileName)}` : ""}
              </p>
              {description && !hideTitle && (
                <p className="mt-1 whitespace-pre-wrap break-words text-[13px] leading-[1.55] text-[#475569]">
                  {description}
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {(kind === "pdf" || kind === "image" || kind === "text") && state.url && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={asset.openInTab}
                  className="h-8 gap-1.5 px-2.5 text-[12.5px]"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  Open in new tab
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={asset.toggleFullscreen}
                  className="h-8 gap-1.5 px-2.5 text-[12.5px]"
                >
                  <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Fullscreen
                </Button>
              </>
            )}
            {link && (
              <Button asChild variant="outline" size="sm" className="h-8 gap-1.5 px-2.5 text-[12.5px]">
                <a href={link} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  Open link
                </a>
              </Button>
            )}
            {hasFile && (
              <Button
                type="button"
                size="sm"
                onClick={asset.download}
                isLoading={downloading}
                disabled={downloading}
                className="h-8 gap-1.5 px-3 text-[12.5px]"
              >
                {!downloading && <Download className="h-3.5 w-3.5" aria-hidden="true" />}
                Download
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Document Viewport */}
      <div
        ref={stageRef}
        className={cn(
          "relative flex min-w-0 flex-col",
          kind === "pdf"
            ? isFullscreen
              ? "h-screen w-screen overflow-hidden bg-[#F1F5F9]"
              : scrollInside
                ? "h-[68dvh] min-h-[340px] overflow-hidden bg-[#F1F5F9] lg:h-auto lg:min-h-0 lg:flex-1"
                : "bg-[#F1F5F9]"
            : cn(
                "overflow-hidden",
                isFullscreen
                  ? "h-screen w-screen bg-[#F1F5F9]"
                  : scrollInside
                    ? "h-[68dvh] min-h-[340px] bg-[#F8FAFC] lg:h-auto lg:min-h-0 lg:flex-1"
                    : "h-[calc(100dvh-16rem)] min-h-[420px] bg-[#F8FAFC]"
              )
        )}
      >
        {isFullscreen && (
          <div className="pointer-events-none fixed left-1/2 top-2 z-50 flex -translate-x-1/2 justify-center">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={asset.toggleFullscreen}
              className="pointer-events-auto h-9 gap-1.5 rounded-full border-[#CBD5E1] bg-white px-4 text-[13px] font-medium text-[#142B49] shadow-md hover:bg-[#F8FAFC]"
            >
              <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
              Exit fullscreen
            </Button>
          </div>
        )}

        {state.loading ? (
          <div
            className="flex h-full flex-col gap-3 p-4 sm:p-5"
            role="status"
            aria-label="Loading document preview"
          >
            <div className="flex items-center justify-between gap-4">
              <Skeleton className="h-4 w-48 rounded-[6px]" />
              <Skeleton className="h-4 w-24 rounded-[6px]" />
            </div>
            <Skeleton className="min-h-[340px] w-full flex-1 rounded-[8px]" />
          </div>
        ) : state.error ? (
          <div
            role="alert"
            className={cn(
              styles.viewerFade,
              "flex h-full min-h-[260px] flex-col items-center justify-center gap-3 bg-white px-6 py-10 text-center"
            )}
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-[8px] border border-red-200 bg-red-50 text-red-600">
              <Glyph className="h-5 w-5" aria-hidden="true" />
            </span>
            <p className="text-[14.5px] font-semibold text-[#142B49]">
              Document preview could not be loaded
            </p>
            <p className="max-w-md text-[13px] text-[#64748B]">{state.error}</p>
            <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={asset.retry}>
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                Try again
              </Button>
            </div>
          </div>
        ) : kind === "pdf" && state.url ? (
          <PdfPagesViewer
            key={state.url}
            url={state.url}
            title={String(material.title ?? "Document")}
            contained={scrollInside || isFullscreen}
          />
        ) : kind === "image" && state.url ? (
          <div className={cn(styles.viewerFade, "h-full w-full overflow-auto bg-[#F8FAFC] p-4 sm:p-6")}>
            <div className="grid min-h-full min-w-full place-items-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={state.url}
                alt={String(material.title ?? "Learning material")}
                onLoad={(event) => setImageNaturalWidth(event.currentTarget.naturalWidth)}
                style={
                  imageZoom !== null && imageNaturalWidth > 0
                    ? { width: `${Math.round(imageNaturalWidth * imageZoom)}px`, maxWidth: "none" }
                    : undefined
                }
                className={cn(
                  "rounded-[6px] bg-white object-contain shadow-sm",
                  imageZoom === null ? "max-h-full max-w-full" : "h-auto"
                )}
              />
            </div>
          </div>
        ) : kind === "text" ? (
          <div className={cn(styles.viewerFade, "h-full w-full overflow-auto bg-white px-5 py-4 sm:px-8 sm:py-6")}>
            <pre className="mx-auto max-w-4xl whitespace-pre-wrap break-words font-mono text-[13px] leading-[1.65] text-[#142B49]">
              {state.text || "This text file is empty."}
            </pre>
          </div>
        ) : kind === "link" ? (
          fallback(
            "External learning material",
            link
              ? "This material links to an external resource. Use Open above to view it in a new tab."
              : "This material has no valid web link."
          )
        ) : kind === "office" ? (
          fallback(
            "Preview is not available for this format",
            "Word and PowerPoint files cannot be previewed inline in the browser. Use Download above to open the file on your device."
          )
        ) : kind === "missing" ? (
          fallback("No file attached", "This material has no uploaded file or external link.")
        ) : (
          fallback(
            "Preview is not available for this format",
            "This file type cannot be displayed inline. Use Download above to open the file on your device."
          )
        )}
      </div>
    </div>
  );
}
