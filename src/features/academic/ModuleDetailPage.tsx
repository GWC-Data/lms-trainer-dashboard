"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ChevronDown, FileText, LayoutList, PanelLeftClose, PanelLeftOpen, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { StatusBadge } from "@/components/data/StatusBadge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Skeleton } from "@/components/ui/Skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  MaterialViewer,
  formatSize,
  iconFor,
  kindLabel,
  kindOf,
  materialMetaLine,
} from "@/features/materials/MaterialViewer";
import { mutate } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { useElementWidth } from "@/hooks/useElementWidth";
import { apiErrorMessage, parseApiError } from "@/lib/apiErrors";
import { usePublishCrumbTitle } from "@/lib/crumbTitles";
import { cn } from "@/lib/utils";
import { getModule, listModuleMaterials } from "@/services/api/moduleViewerApi";
import { useAppSelector } from "@/store/hooks";
import styles from "./ModuleDetailPage.module.css";

export { MaterialViewer, formatSize, kindOf };

/**
 * Trainer module workspace: one container with the module contents on the left and the selected content (overview or
 * a learning material, read inline) on the right. The page itself scrolls; nothing here has a fixed height.
 */

const OVERVIEW = "overview";
const LIST_PATH = "/trainer/content/modules";

const navItem =
  "flex w-full items-start gap-2.5 rounded-[6px] px-2.5 py-2 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] max-sm:min-h-11";

function BackLink() {
  return (
    <Link
      href={LIST_PATH}
      className="inline-flex items-center gap-1.5 rounded-[6px] text-[13px] font-medium text-[#64748B] transition-colors duration-150 hover:text-[#142B49] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] max-sm:min-h-11"
    >
      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
      Back to Modules
    </Link>
  );
}

export default function ModuleDetailPage({ moduleId }: { moduleId: string }) {
  const router = useRouter();
  const authUser = useAppSelector((state) => state.auth.user);
  const currentUserId = String(authUser?.id ?? "");
  const permissions = authUser?.permissions ?? [];
  const canUpdate = permissions.includes("module:update");
  const canDelete = permissions.includes("module:delete");

  const [mod, setModule] = useState<Row | null>(null);
  const [materials, setMaterials] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; notFound: boolean } | null>(null);
  const [materialsError, setMaterialsError] = useState("");
  const [selected, setSelected] = useState(OVERVIEW);
  const [navOpen, setNavOpen] = useState(false); // stacked (mobile) layout only
  const [navCollapsed, setNavCollapsed] = useState(false); // split layout only
  const [tick, setTick] = useState(0);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [workspaceRef, width] = useElementWidth<HTMLDivElement>();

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
            setMaterialsError(apiErrorMessage(cause, "The learning materials could not be loaded."));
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

  const active = useMemo(() => materials.find((m) => String(m.id) === selected) ?? null, [materials, selected]);

  const choose = useCallback((next: string) => {
    setSelected(next);
    setNavOpen(false);
  }, []);

  if (loading) {
    return (
      <div className="space-y-4" role="status" aria-label="Loading module">
        <BackLink />
        <div className="space-y-2">
          <Skeleton className="h-8 w-64 rounded-[6px]" />
          <Skeleton className="h-4 w-80 max-w-full rounded-[6px]" />
        </div>
        <Skeleton className="h-72 w-full rounded-[8px]" />
      </div>
    );
  }

  if (error || !mod) {
    return (
      <div className="space-y-4">
        <BackLink />
        <div
          role="alert"
          className="flex flex-col items-center gap-3 rounded-[8px] border border-[#E5E7EB] bg-white px-6 py-12 text-center"
        >
          <p className="text-[16px] font-semibold text-[#142B49]">
            {error?.notFound ? "Module not found" : "The module could not be loaded"}
          </p>
          <p className="max-w-md text-[13px] text-[#64748B]">
            {error?.notFound
              ? "This module does not exist, or it is not part of a course you are assigned to."
              : error?.message}
          </p>
          {!error?.notFound && (
            <Button type="button" variant="outline" onClick={() => setTick((n) => n + 1)}>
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
  const materialCount = `${materials.length} ${materials.length === 1 ? "material" : "materials"}`;
  const isOwnBatchModule = Boolean(mod.batchId && String(mod.createdBy ?? "") === currentUserId);
  const canEditModule = Boolean(canUpdate && isOwnBatchModule);
  const canDeleteModule = Boolean(canDelete && isOwnBatchModule);

  const info: Array<[string, string]> = [
    ["Course", String(mod.courseName ?? "")],
    ["Visible to", mod.batchId ? `Batch ${String(mod.batchName ?? "")}`.trim() : "All batches (shared curriculum)"],
    ["Sequence", mod.sequence != null ? `Module ${Number(mod.sequence)}` : ""],
    ["Duration", duration],
    ["Learning materials", String(materials.length)],
  ].filter(([, value]) => value) as Array<[string, string]>;

  // Layout follows the width of the content area (viewport minus sidebar), not the viewport.
  const split = width >= 640;
  const navWidth = width >= 960 ? 260 : 224;
  const navHidden = split && navCollapsed;

  const showContentsButton = navHidden ? (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setNavCollapsed(false)}
          className="shrink-0 gap-1.5"
          aria-label="Show module contents"
        >
          <PanelLeftOpen className="h-4 w-4 text-[#64748B]" aria-hidden="true" />
          Contents
        </Button>
      </TooltipTrigger>
      <TooltipContent>Show module contents</TooltipContent>
    </Tooltip>
  ) : null;

  const navList = (
    <nav aria-label="Module contents" className="space-y-1 p-2">
      <button
        type="button"
        onClick={() => choose(OVERVIEW)}
        aria-current={selected === OVERVIEW ? "true" : undefined}
        className={cn(
          navItem,
          "items-center text-[14px] font-medium",
          selected === OVERVIEW ? "bg-[#FDF3F0] text-[#8C4438]" : "text-[#142B49] hover:bg-[#F8FAFC]"
        )}
      >
        <LayoutList
          className={cn("h-4 w-4 shrink-0", selected === OVERVIEW ? "text-[#DE896A]" : "text-[#64748B]")}
          aria-hidden="true"
        />
        <span>Overview</span>
      </button>

      <p className="px-2.5 pb-0.5 pt-3 text-[12px] font-medium text-[#64748B]">
        Learning materials <span className="tabular-nums">({materials.length})</span>
      </p>

      {materials.map((m) => {
        const Glyph = iconFor(m, kindOf(m));
        const on = String(m.id) === selected;
        const meta = materialMetaLine(m);
        return (
          <button
            key={String(m.id)}
            type="button"
            onClick={() => choose(String(m.id))}
            aria-current={on ? "true" : undefined}
            className={cn(navItem, on ? "bg-[#FDF3F0] text-[#8C4438]" : "text-[#142B49] hover:bg-[#F8FAFC]")}
          >
            <Glyph className={cn("mt-0.5 h-4 w-4 shrink-0", on ? "text-[#DE896A]" : "text-[#64748B]")} aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block break-words text-[14px] font-medium leading-5">
                {String(m.title ?? "Untitled material")}
              </span>
              {meta && <span className="block truncate text-[12px] font-normal leading-4 text-[#64748B]">{meta}</span>}
            </span>
          </button>
        );
      })}

      {materialsError && (
        <p role="alert" className="px-2.5 py-2 text-[12px] text-destructive">
          {materialsError}{" "}
          <button type="button" className="font-medium underline" onClick={() => setTick((n) => n + 1)}>
            Retry
          </button>
        </p>
      )}
      {!materialsError && materials.length === 0 && (
        <p className="px-2.5 py-2 text-[13px] text-[#64748B]">No learning materials added yet.</p>
      )}
    </nav>
  );

  return (
    <div className="flex min-w-0 flex-col gap-4 pb-6">
      <div className="space-y-2">
        <BackLink />
        <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h1 className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
              <span className="min-w-0 break-words text-[24px] font-semibold leading-8 tracking-[-0.015em] text-[#0F172A]">
                {String(mod.title ?? "Module")}
              </span>
              {mod.status != null && <StatusBadge status={mod.status} showDot />}
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] leading-5 text-[#64748B]">
              {mod.courseName ? <span>{String(mod.courseName)}</span> : null}
              {mod.batchId ? <span>· {String(mod.batchName ?? "Batch")}</span> : null}
              {mod.sequence != null && <span>· Module {Number(mod.sequence)}</span>}
              {duration && <span>· {duration}</span>}
              <span>· {materialCount}</span>
            </p>
          </div>
          {(canEditModule || canDeleteModule) && (
            <div className="flex shrink-0 items-center gap-2">
              {canEditModule && (
                <Button asChild variant="outline" className="h-9 gap-1.5 rounded-[6px] px-3.5 text-[13px]">
                  <Link href={`/trainer/content/modules/${encodeURIComponent(moduleId)}/edit`}>
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    Edit
                  </Link>
                </Button>
              )}
              {canDeleteModule && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDeleteOpen(true)}
                  className="h-9 shrink-0 gap-1.5 rounded-[6px] border-red-200 px-3.5 text-[13px] text-red-600 hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Delete
                </Button>
              )}
            </div>
          )}
        </header>
      </div>

      {/* One workspace: contents | selected content, separated by a divider */}
      <div ref={workspaceRef} className="min-w-0 rounded-[8px] border border-[#E5E7EB] bg-white [overflow-x:clip]">
        <div
          className="grid min-w-0"
          style={{ gridTemplateColumns: split && !navHidden ? `${navWidth}px minmax(0, 1fr)` : "minmax(0, 1fr)" }}
        >
          {!navHidden && (
            <div className={cn("min-w-0", split ? "border-r border-[#E5E7EB]" : "border-b border-[#E5E7EB]")}>
              {split ? (
                <div className="sticky top-0 max-h-[calc(100dvh-9rem)] overflow-y-auto overscroll-contain [scrollbar-width:thin]">
                  <div className="flex items-center justify-between gap-2 px-4 pb-0 pt-3">
                    <h2 className="text-[13px] font-semibold text-[#142B49]">Module contents</h2>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => setNavCollapsed(true)}
                          aria-label="Collapse module contents"
                          className="h-8 w-8 text-[#64748B] hover:text-[#8C4438]"
                        >
                          <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>Collapse contents</TooltipContent>
                    </Tooltip>
                  </div>
                  {navList}
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setNavOpen((v) => !v)}
                    aria-expanded={navOpen}
                    className="flex min-h-11 w-full items-center justify-between gap-2 px-4 py-2 text-left"
                  >
                    <span className="min-w-0 truncate text-[14px] font-medium text-[#142B49]">
                      Module contents · {active ? String(active.title ?? "Material") : "Overview"}
                    </span>
                    <ChevronDown
                      className={cn(
                        "h-4 w-4 shrink-0 text-[#64748B] transition-transform duration-150 motion-reduce:transition-none",
                        navOpen && "rotate-180"
                      )}
                      aria-hidden="true"
                    />
                  </button>
                  {navOpen && <div className="max-h-[50vh] overflow-y-auto border-t border-[#F1F5F9]">{navList}</div>}
                </>
              )}
            </div>
          )}

          {/* Selected content */}
          <div className={cn(styles.panelFade, "min-w-0")}>
            {active ? (
              <MaterialViewer key={String(active.id)} material={active} leadingAction={showContentsButton} />
            ) : (
              <div className="space-y-6 p-5">
                <section aria-label="Module overview" className="space-y-4">
                  <div className="flex items-center gap-3">
                    {showContentsButton}
                    <h2 className="text-[16px] font-semibold leading-6 text-[#0F172A]">Module overview</h2>
                  </div>

                  <dl className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-x-6 gap-y-4">
                    {info.map(([label, value]) => (
                      <div key={label} className="min-w-0">
                        <dt className="text-[12px] font-normal text-[#64748B]">{label}</dt>
                        <dd className="mt-0.5 break-words text-[14px] font-medium leading-5 text-[#141413]">{value}</dd>
                      </div>
                    ))}
                  </dl>

                  <div className="border-t border-[#F1F5F9] pt-4">
                    <h3 className="text-[13px] font-medium text-[#142B49]">Description</h3>
                    {description ? (
                      <p className="mt-1.5 whitespace-pre-wrap break-words text-[14px] leading-6 text-[#475569]">{description}</p>
                    ) : (
                      <p className="mt-1.5 text-[13px] text-[#64748B]">No description provided for this module.</p>
                    )}
                  </div>
                </section>

                <section aria-label="Learning materials" className="space-y-3">
                  <div className="flex items-baseline gap-2">
                    <h2 className="text-[16px] font-semibold leading-6 text-[#0F172A]">Learning materials</h2>
                    <span className="text-[12px] tabular-nums text-[#64748B]">
                      {materials.length} {materials.length === 1 ? "item" : "items"}
                    </span>
                  </div>

                  {materials.length > 0 ? (
                    <ul className="space-y-2">
                      {materials.map((m) => {
                        const kind = kindOf(m);
                        const Glyph = iconFor(m, kind);
                        const detail = [
                          kindLabel(m, kind),
                          formatSize(m.sizeBytes),
                          m.fileName && kind !== "link" ? String(m.fileName) : "",
                        ]
                          .filter(Boolean)
                          .join(" · ");
                        return (
                          <li
                            key={String(m.id)}
                            className="flex flex-wrap items-center gap-3 rounded-[6px] border border-[#E5E7EB] px-3 py-2.5 transition-colors duration-150 hover:bg-[#F8FAFC]"
                          >
                            <span
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] bg-[#FDF3F0] text-[#DE896A]"
                              aria-hidden="true"
                            >
                              <Glyph className="h-4 w-4" />
                            </span>
                            <button
                              type="button"
                              onClick={() => choose(String(m.id))}
                              className="min-w-0 flex-1 basis-40 rounded-[6px] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
                            >
                              <span className="block truncate text-[14px] font-medium leading-5 text-[#141413]">
                                {String(m.title ?? "Untitled material")}
                              </span>
                              {detail && <span className="block truncate text-[12px] leading-4 text-[#64748B]">{detail}</span>}
                            </button>
                            <Button type="button" variant="outline" onClick={() => choose(String(m.id))} className="shrink-0">
                              Open
                            </Button>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <div className="flex flex-col items-center rounded-[6px] border border-dashed border-[#CBD5E1] px-6 py-8 text-center">
                      <span className="flex h-9 w-9 items-center justify-center rounded-[6px] bg-[#FDF3F0] text-[#DE896A]">
                        <FileText className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <p className="mt-2 text-[14px] font-medium text-[#142B49]">No learning materials yet</p>
                      <p className="mt-0.5 max-w-sm text-[13px] text-[#64748B]">
                        No materials have been attached to this module yet.
                      </p>
                    </div>
                  )}
                </section>
              </div>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={(next) => {
          if (!next) setDeleteOpen(false);
        }}
        title="Delete module"
        description={`Delete ${String(mod.title ?? "module")}? This cannot be undone.`}
        confirmLabel="Delete"
        variant="destructive"
        busy={deleting}
        onConfirm={async () => {
          if (deleting) return;
          setDeleting(true);
          try {
            await mutate("delete", `/modules/${encodeURIComponent(moduleId)}`);
            toast.success("Module deleted.");
            setDeleteOpen(false);
            router.replace(LIST_PATH);
          } catch (cause) {
            toast.error(apiErrorMessage(cause, "Could not delete module."));
          } finally {
            setDeleting(false);
          }
        }}
      />
    </div>
  );
}
