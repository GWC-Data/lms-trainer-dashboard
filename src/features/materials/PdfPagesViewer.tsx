"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/utils";

const ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];
/** Documents open at 100%. This is the CSS zoom only: canvas resolution is scaled separately by devicePixelRatio. */
export const DEFAULT_ZOOM = 1;
/** Below this container width (phones) the page is fitted to the width instead, but never above DEFAULT_ZOOM. */
const PHONE_WIDTH = 768;
const PAGE_GAP = 12;
const GUTTER = 24;
/** Pages within this distance of the viewport keep a rendered canvas; others are released. */
const RENDER_MARGIN = "1200px 0px";
const MAX_CANVAS_PIXELS = 16_000_000;

interface PageSize {
  width: number;
  height: number;
}

function PdfPage({
  doc,
  pageNumber,
  scale,
  initialSize,
  scrollRoot,
  registerEl,
  onActive,
}: {
  doc: PDFDocumentProxy;
  pageNumber: number;
  scale: number;
  initialSize: PageSize;
  scrollRoot: HTMLDivElement | null;
  registerEl: (page: number, el: HTMLDivElement | null) => void;
  onActive: (page: number) => void;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState<PageSize>(initialSize);
  const [near, setNear] = useState(false);

  useEffect(() => setSize(initialSize), [initialSize]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    registerEl(pageNumber, el);
    const renderObserver = new IntersectionObserver(
      ([entry]) => setNear(entry.isIntersecting),
      { root: scrollRoot, rootMargin: RENDER_MARGIN }
    );
    // Thin "reading line" near the upper-middle of the viewport decides the current page.
    const activeObserver = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) onActive(pageNumber);
      },
      { root: scrollRoot, rootMargin: "-40% 0px -59% 0px" }
    );
    renderObserver.observe(el);
    activeObserver.observe(el);
    return () => {
      renderObserver.disconnect();
      activeObserver.disconnect();
      registerEl(pageNumber, null);
    };
  }, [pageNumber, scrollRoot, registerEl, onActive]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!near) {
      // Release bitmap memory for pages far from the viewport.
      canvas.width = 0;
      canvas.height = 0;
      return;
    }
    let cancelled = false;
    let task: { promise: Promise<unknown>; cancel: () => void } | null = null;
    (async () => {
      try {
        const page = await doc.getPage(pageNumber);
        if (cancelled) return;
        const base = page.getViewport({ scale: 1 });
        if (Math.abs(base.width - size.width) > 1 || Math.abs(base.height - size.height) > 1) {
          setSize({ width: base.width, height: base.height });
        }
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const cssW = base.width * scale;
        const cssH = base.height * scale;
        const pixelScale = Math.min(dpr, Math.sqrt(MAX_CANVAS_PIXELS / (cssW * cssH)));
        const viewport = page.getViewport({ scale: scale * pixelScale });
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        task = page.render({ canvas, viewport });
        await task.promise;
      } catch {
        // Cancelled renders reject; ignore.
      }
    })();
    return () => {
      cancelled = true;
      task?.cancel();
    };
    // size intentionally excluded: it only corrects placeholder dimensions.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [near, doc, pageNumber, scale]);

  return (
    <div
      ref={wrapRef}
      data-page={pageNumber}
      className="shrink-0 scroll-mt-16 bg-white shadow-sm"
      style={{ width: size.width * scale, height: size.height * scale }}
    >
      <canvas ref={canvasRef} className="block h-full w-full" aria-label={`Page ${pageNumber}`} />
    </div>
  );
}

/**
 * In-layout PDF reader (pdf.js). Pages are normal-flow elements, so the surrounding page scrolls
 * naturally through the whole document; only pages near the viewport hold a rendered canvas.
 */
export function PdfPagesViewer({
  url,
  title,
  contained = false,
}: {
  url: string;
  title: string;
  /** When true, constrains height to the parent container and scrolls pages inside with a visible scrollbar. */
  contained?: boolean;
}) {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [error, setError] = useState("");
  const [baseSize, setBaseSize] = useState<PageSize | null>(null);
  const [zoom, setZoom] = useState<number | null>(null); // null = the default zoom (100%, fit-to-width capped at 100% on phones)
  const [containerWidth, setContainerWidth] = useState(0);
  const [current, setCurrent] = useState(1);
  const [draft, setDraft] = useState("1");
  const [scrollRoot, setScrollRoot] = useState<HTMLDivElement | null>(null);
  const pageEls = useRef(new Map<number, HTMLDivElement>());

  useEffect(() => {
    let cancelled = false;
    let destroy: (() => void) | undefined;
    setDoc(null);
    setError("");
    setBaseSize(null);
    setCurrent(1);
    setDraft("1");
    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL(
          "pdfjs-dist/build/pdf.worker.min.mjs",
          import.meta.url
        ).toString();
        const task = pdfjs.getDocument({ url });
        destroy = () => void task.destroy();
        const loaded = await task.promise;
        if (cancelled) return;
        const first = await loaded.getPage(1);
        const vp = first.getViewport({ scale: 1 });
        if (cancelled) return;
        setBaseSize({ width: vp.width, height: vp.height });
        setDoc(loaded);
      } catch (cause) {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : "This PDF could not be rendered.");
        }
      }
    })();
    return () => {
      cancelled = true;
      destroy?.();
    };
  }, [url]);

  useEffect(() => {
    const el = scrollRoot;
    if (!el) return;
    const update = () => setContainerWidth(el.clientWidth);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [scrollRoot]);

  const fitScale = useMemo(() => {
    if (!baseSize || containerWidth <= 0) return 1;
    return Math.max(0.2, (containerWidth - GUTTER) / baseSize.width);
  }, [baseSize, containerWidth]);
  const defaultScale = containerWidth > 0 && containerWidth < PHONE_WIDTH ? Math.min(DEFAULT_ZOOM, fitScale) : DEFAULT_ZOOM;
  const scale = zoom ?? defaultScale;

  const registerEl = useCallback((page: number, el: HTMLDivElement | null) => {
    if (el) pageEls.current.set(page, el);
    else pageEls.current.delete(page);
  }, []);
  const onActive = useCallback((page: number) => {
    setCurrent(page);
    setDraft(String(page));
  }, []);

  const goTo = (value: string) => {
    if (!doc) return;
    const n = Math.min(doc.numPages, Math.max(1, Math.floor(Number(value)) || current));
    setDraft(String(n));
    pageEls.current.get(n)?.scrollIntoView({ block: "start" });
  };

  const step = (dir: -1 | 1) => {
    const base = scale;
    const next =
      dir < 0
        ? [...ZOOM_STEPS].reverse().find((s) => s < base - 0.01) ?? ZOOM_STEPS[0]
        : ZOOM_STEPS.find((s) => s > base + 0.01) ?? ZOOM_STEPS[ZOOM_STEPS.length - 1];
    setZoom(next);
  };

  if (error) {
    return (
      <div role="alert" className="px-6 py-10 text-center text-[13px] text-[#64748B]">
        This PDF could not be rendered. {error}
      </div>
    );
  }

  if (!doc || !baseSize) {
    return (
      <div className="p-4 sm:p-5" role="status" aria-label="Loading document preview">
        <Skeleton className="mx-auto h-[420px] w-full max-w-3xl rounded-[6px]" />
      </div>
    );
  }

  return (
    <div className={cn("flex min-w-0 flex-col", contained && "h-full min-h-0")} aria-label={title}>
      <div className="sticky top-0 z-10 flex min-h-[42px] shrink-0 items-center justify-between gap-3 border-b border-[#E5E7EB] bg-white/95 px-3 py-1.5 backdrop-blur-sm sm:px-4">
        <div className="flex items-center gap-1.5 text-[13px] text-[#64748B]">
          <input
            value={draft}
            inputMode="numeric"
            aria-label="Page number"
            onChange={(e) => setDraft(e.target.value.replace(/\D/g, ""))}
            onKeyDown={(e) => {
              if (e.key === "Enter") goTo(draft);
            }}
            onBlur={() => setDraft(String(current))}
            className="h-7 w-12 rounded-[6px] border border-[#E5E7EB] bg-white text-center text-[13px] tabular-nums text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6E40]/40"
          />
          <span className="tabular-nums">/ {doc.numPages}</span>
        </div>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => step(-1)}
            aria-label="Zoom out"
            className="h-7 w-7 text-[#64748B]"
          >
            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setZoom(null)}
            title="Reset zoom to 100%"
            className="h-7 min-w-[52px] px-2 text-[13px] font-medium tabular-nums text-[#0F172A]"
          >
            {Math.round(scale * 100)}%
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => step(1)}
            aria-label="Zoom in"
            className="h-7 w-7 text-[#64748B]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>
      </div>

      <div
        ref={setScrollRoot}
        className={cn(
          "bg-[#F1F5F9] py-3",
          contained ? "min-h-0 flex-1 overflow-auto [scrollbar-width:thin]" : "overflow-x-auto"
        )}
      >
        <div
          className={cn("mx-auto flex flex-col items-center")}
          style={{
            gap: PAGE_GAP,
            width: Math.max(containerWidth, baseSize.width * scale + GUTTER),
          }}
        >
          {Array.from({ length: doc.numPages }, (_, i) => (
            <PdfPage
              key={i + 1}
              doc={doc}
              pageNumber={i + 1}
              scale={scale}
              initialSize={baseSize}
              scrollRoot={contained ? scrollRoot : null}
              registerEl={registerEl}
              onActive={onActive}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
