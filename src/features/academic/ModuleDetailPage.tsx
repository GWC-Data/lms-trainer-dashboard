"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  FileText,
  LayoutList,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { StatusBadge } from "@/components/data/StatusBadge";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  MaterialViewer,
  formatSize,
  iconFor,
  kindOf,
  materialMetaLine,
} from "@/features/materials/MaterialViewer";
import type { Row } from "@/features/workspace/resources";
import { apiErrorMessage, parseApiError } from "@/lib/apiErrors";
import { usePublishCrumbTitle } from "@/lib/crumbTitles";
import { cn } from "@/lib/utils";
import { getModule, listModuleMaterials } from "@/services/api/moduleViewerApi";
import viewerStyles from "@/features/materials/MaterialViewer.module.css";
import styles from "./ModuleDetailPage.module.css";

export { MaterialViewer, formatSize, kindOf };

/**
 * Trainer module viewer: module details plus the learning materials the trainer is authorised to see.
 * Supports reading materials inline (PDF, image, text, links, and download fallback).
 */

const OVERVIEW = "overview";

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function ModuleDetailPage({ moduleId }: { moduleId: string }) {
  const [mod, setModule] = useState<Row | null>(null);
  const [materials, setMaterials] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; notFound: boolean } | null>(null);
  const [materialsError, setMaterialsError] = useState("");
  const [selected, setSelected] = useState(OVERVIEW);
  const [navOpen, setNavOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [tick, setTick] = useState(0);

  usePublishCrumbTitle(moduleId, mod?.title ? String(mod.title) : undefined);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setMaterialsError("");
    setSelected(OVERVIEW);

    getModule(moduleId)
      .then(async (row) => {
        if (cancelled) return;
        setModule(row);
        try {
          const list = await listModuleMaterials(moduleId);
          if (!cancelled) setMaterials(list);
        } catch (cause) {
          if (!cancelled) {
            setMaterials([]);
            setMaterialsError(
              apiErrorMessage(cause, "The learning materials could not be loaded.")
            );
          }
        }
      })
      .catch((cause) => {
        if (cancelled) return;
        const parsed = parseApiError(cause, "The module could not be loaded.");
        const status = (cause as { response?: { status?: number } })?.response?.status;
        setModule(null);
        setError({ message: parsed.message, notFound: status === 404 || status === 400 });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [moduleId, tick]);

  const active = useMemo(
    () => materials.find((m) => String(m.id) === selected) ?? null,
    [materials, selected]
  );

  const choose = useCallback((next: string) => {
    setSelected(next);
    setNavOpen(false);
  }, []);

  const back = (
    <Link
      href="/trainer/content/modules"
      className="group inline-flex items-center gap-1.5 rounded-[6px] text-[13px] font-medium text-[#8C4438] transition-colors duration-150 hover:text-[#3F1C16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
    >
      <ArrowLeft
        className="h-4 w-4 transition-transform duration-150 group-hover:-translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:transform-none"
        aria-hidden="true"
      />
      Back to modules
    </Link>
  );

  if (loading) {
    return (
      <div className="space-y-3.5" role="status" aria-label="Loading module">
        {back}
        <div className="space-y-2">
          <Skeleton className="h-7 w-60 rounded-[6px]" />
          <Skeleton className="h-4 w-44 rounded-[6px]" />
        </div>
        <div className="grid gap-4 lg:grid-cols-[248px_minmax(0,1fr)]">
          <Skeleton className="h-40 w-full rounded-[8px]" />
          <Skeleton className="h-64 w-full rounded-[8px]" />
        </div>
      </div>
    );
  }

  if (error || !mod) {
    return (
      <div className="space-y-3.5">
        {back}
        <div
          role="alert"
          className="flex flex-col items-center gap-3 rounded-[8px] border border-[#E5E7EB] bg-white px-6 py-12 text-center"
        >
          <p className="text-[15px] font-medium text-[#142B49]">
            {error?.notFound ? "Module not found" : "The module could not be loaded"}
          </p>
          <p className="max-w-md text-[12.5px] text-[#64748B]">
            {error?.notFound
              ? "This module does not exist, or it is not part of a course you are assigned to."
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

  const description = mod.description ? String(mod.description).trim() : "";
  const duration =
    mod.durationHours == null || mod.durationHours === ""
      ? ""
      : `${Number(mod.durationHours)} ${Number(mod.durationHours) === 1 ? "hr" : "hrs"}`;

  const info: Array<[string, string]> = [
    ["Course", String(mod.courseName ?? "")],
    ["Visible to", mod.batchId ? `Batch ${String(mod.batchName ?? "")}`.trim() : "All batches (shared curriculum)"],
    ["Sequence", mod.sequence != null ? `Module ${Number(mod.sequence)}` : ""],
    ["Duration", duration],
    ["Learning materials", String(materials.length)],
  ].filter(([, value]) => value) as Array<[string, string]>;

  const showContentsButton = sidebarCollapsed ? (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setSidebarCollapsed(false)}
          className="hidden h-8 shrink-0 gap-1.5 px-2.5 text-[12.5px] lg:inline-flex"
          aria-label="Show module contents"
        >
          <PanelLeftOpen className="h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
          <span>Contents</span>
        </Button>
      </TooltipTrigger>
      <TooltipContent>Show module contents</TooltipContent>
    </Tooltip>
  ) : null;

  return (
    <div
      className={cn(
        "flex min-w-0 flex-col",
        active ? cn(viewerStyles.workspaceShell, "gap-2.5 pb-2 lg:pb-0") : "gap-3.5 pb-6"
      )}
    >
      <div className="shrink-0">{back}</div>

      {/* Compact Module Header */}
      <header className="min-w-0 shrink-0">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="min-w-0 break-words text-[20px] font-semibold leading-[26px] tracking-[-0.015em] text-[#142B49] sm:text-[22px] sm:leading-[28px]">
            {String(mod.title ?? "Module")}
          </h1>
          {mod.status != null && <StatusBadge status={mod.status} showDot />}
        </div>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12.5px] font-normal text-[#64748B]">
          {mod.courseName ? <span>{String(mod.courseName)}</span> : null}
          {mod.batchId ? <span>· {String(mod.batchName ?? "Batch")}</span> : null}
          {mod.sequence != null && <span>· Module {Number(mod.sequence)}</span>}
          {duration && <span>· {duration}</span>}
        </p>
      </header>

      {/* Content Navigation + Reading / Overview Workspace */}
      <div
        className={cn(
          "grid min-w-0 gap-3.5",
          active ? "min-h-0 flex-1 items-stretch" : "items-start",
          sidebarCollapsed ? "lg:grid-cols-1" : "lg:grid-cols-[248px_minmax(0,1fr)]"
        )}
      >
        {/* Left Module Contents Panel */}
        <aside
          aria-label="Module contents"
          className={cn(
            "flex min-h-0 min-w-0 flex-col rounded-[8px] border border-[#E5E7EB] bg-white",
            active ? "self-start lg:self-stretch" : "self-start",
            sidebarCollapsed && "lg:hidden"
          )}
        >
          {/* Mobile/Tablet Accordion Trigger */}
          <button
            type="button"
            onClick={() => setNavOpen((v) => !v)}
            aria-expanded={navOpen}
            className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left lg:hidden"
          >
            <span className="min-w-0 truncate text-[13px] font-semibold text-[#142B49]">
              Module contents · {active ? String(active.title ?? "Material") : "Module overview"}
            </span>
            <ChevronDown
              className={cn(
                "h-4 w-4 shrink-0 text-[#64748B] transition-transform duration-150 motion-reduce:transition-none",
                navOpen && "rotate-180"
              )}
              aria-hidden="true"
            />
          </button>

          <div className={cn("min-h-0 flex-1 flex-col lg:flex", navOpen ? "flex" : "hidden")}>
            <div className="hidden items-center justify-between gap-2 border-b border-[#F1F5F9] px-3.5 py-2.5 lg:flex">
              <div className="flex min-w-0 items-center gap-2">
                <h2 className="truncate text-[14px] font-semibold text-[#142B49]">
                  Module contents
                </h2>
                <span className="shrink-0 rounded-[5px] bg-[#F8FAFC] px-1.5 py-0.5 text-[11.5px] font-medium tabular-nums text-[#64748B]">
                  {materials.length}
                </span>
              </div>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => setSidebarCollapsed(true)}
                    aria-label="Collapse module contents"
                    className="h-7 w-7 shrink-0 text-[#64748B] hover:bg-[#FDF3F0] hover:text-[#8C4438]"
                  >
                    <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Collapse contents</TooltipContent>
              </Tooltip>
            </div>

            <nav className="max-h-[45vh] min-h-0 flex-1 space-y-1 overflow-y-auto p-2 lg:max-h-none [scrollbar-width:thin]">
              <button
                type="button"
                onClick={() => choose(OVERVIEW)}
                aria-current={selected === OVERVIEW ? "true" : undefined}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-[6px] px-2.5 py-2 text-left text-[13px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]",
                  selected === OVERVIEW
                    ? "bg-[#FDF3F0] text-[#8C4438]"
                    : "text-[#142B49] hover:bg-[#F8FAFC]"
                )}
              >
                <LayoutList
                  className={cn(
                    "h-4 w-4 shrink-0",
                    selected === OVERVIEW ? "text-[#DE896A]" : "text-[#64748B]"
                  )}
                  aria-hidden="true"
                />
                <span>Module overview</span>
              </button>

              {materials.map((m) => {
                const kind = kindOf(m);
                const Glyph = iconFor(m, kind);
                const on = String(m.id) === selected;
                const meta = materialMetaLine(m);
                return (
                  <button
                    key={String(m.id)}
                    type="button"
                    onClick={() => choose(String(m.id))}
                    aria-current={on ? "true" : undefined}
                    className={cn(
                      "flex w-full items-start gap-2.5 rounded-[6px] px-2.5 py-2 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]",
                      on
                        ? "bg-[#FDF3F0] text-[#8C4438]"
                        : "text-[#142B49] hover:bg-[#F8FAFC]"
                    )}
                  >
                    <Glyph
                      className={cn(
                        "mt-0.5 h-4 w-4 shrink-0",
                        on ? "text-[#DE896A]" : "text-[#64748B]"
                      )}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-[13px] font-medium leading-[18px]">
                        {String(m.title ?? "Untitled material")}
                      </span>
                      {meta && (
                        <span className="mt-0.5 block truncate text-[11.5px] font-normal leading-4 text-[#64748B]">
                          {meta}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}

              {materialsError && (
                <p role="alert" className="px-2.5 py-2 text-[12px] text-destructive">
                  {materialsError}{" "}
                  <button
                    type="button"
                    className="font-medium underline"
                    onClick={() => setTick((n) => n + 1)}
                  >
                    Retry
                  </button>
                </p>
              )}
              {!materialsError && materials.length === 0 && (
                <p className="px-2.5 py-2 text-[12px] text-[#64748B]">
                  No learning materials added yet.
                </p>
              )}
            </nav>
          </div>
        </aside>

        {/* Right Workspace: Inline Document Viewer OR Compact Overview + Materials List */}
        {active ? (
          <section
            aria-label={String(active.title ?? "Learning material")}
            className={cn(
              styles.panelFade,
              "flex min-w-0 flex-col overflow-clip rounded-[8px] border border-[#E5E7EB] bg-white"
            )}
          >
            <MaterialViewer
              key={String(active.id)}
              material={active}
              leadingAction={showContentsButton}
            />
          </section>
        ) : (
          <div className={cn(styles.panelFade, "min-w-0 space-y-4")}>
            {/* Compact Overview Card */}
            <section
              aria-label="Module overview"
              className="rounded-[8px] border border-[#E5E7EB] bg-white p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  {showContentsButton}
                  <h2 className="text-[16px] font-semibold leading-[22px] text-[#142B49]">
                    Module overview
                  </h2>
                </div>
              </div>

              {description ? (
                <p className="mt-2.5 whitespace-pre-wrap break-words text-[13.5px] leading-[1.65] text-[#475569]">
                  {description}
                </p>
              ) : (
                <p className="mt-2 text-[13px] text-[#64748B]">
                  No description provided for this module.
                </p>
              )}

              <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-[#F1F5F9] pt-4 sm:grid-cols-4">
                {info.map(([label, value]) => (
                  <div key={label} className="min-w-0">
                    <dt className="text-[12px] font-normal text-[#64748B]">{label}</dt>
                    <dd className="mt-0.5 break-words text-[13.5px] font-medium text-[#142B49]">
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>

            {/* Module Learning Materials List */}
            <section
              aria-label="Learning materials"
              className="overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F1F5F9] px-5 py-3.5">
                <div className="flex items-baseline gap-2">
                  <h2 className="text-[16px] font-semibold leading-[22px] text-[#142B49]">
                    Learning materials
                  </h2>
                  <span className="text-[12px] font-normal tabular-nums text-[#64748B]">
                    {materials.length} {materials.length === 1 ? "item" : "items"}
                  </span>
                </div>
              </div>

              {materials.length > 0 ? (
                <ul className="divide-y divide-[#F1F5F9]">
                  {materials.map((m) => {
                    const kind = kindOf(m);
                    const Glyph = iconFor(m, kind);
                    const meta = materialMetaLine(m);
                    return (
                      <li
                        key={String(m.id)}
                        className="flex items-center justify-between gap-3 px-5 py-3 transition-colors duration-150 hover:bg-[#FAFAFA]"
                      >
                        <button
                          type="button"
                          onClick={() => choose(String(m.id))}
                          className="group flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] rounded-[6px]"
                        >
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] bg-[#FDF3F0] text-[#DE896A]">
                            <Glyph className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[14px] font-medium leading-5 text-[#142B49] transition-colors duration-150 group-hover:text-[#8C4438]">
                              {String(m.title ?? "Untitled material")}
                            </span>
                            {meta && (
                              <span className="mt-0.5 block truncate text-[12px] font-normal text-[#64748B]">
                                {meta}
                                {m.fileName && kind !== "link" ? ` · ${String(m.fileName)}` : ""}
                              </span>
                            )}
                          </span>
                        </button>

                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => choose(String(m.id))}
                          className="group h-8 shrink-0 px-2.5 text-[12.5px] font-medium text-[#8C4438] hover:bg-[#FDF3F0] hover:text-[#3F1C16]"
                        >
                          <span>Open</span>
                          <ArrowRight
                            className="ml-1 h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none"
                            aria-hidden="true"
                          />
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="flex flex-col items-center px-6 py-10 text-center">
                  <span className="flex h-11 w-11 items-center justify-center rounded-[8px] bg-[#FDF3F0] text-[#DE896A]">
                    <FileText className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <p className="mt-3 text-[14px] font-medium text-[#142B49]">
                    No learning materials yet
                  </p>
                  <p className="mt-1 max-w-sm text-[12.5px] text-[#64748B]">
                    No materials have been attached to this module yet.
                  </p>
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
