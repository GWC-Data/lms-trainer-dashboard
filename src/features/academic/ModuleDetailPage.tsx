"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { safeFromPath } from "@/features/detail/rowLinks";
import { AlertTriangle, ArrowLeft, BookOpen, ChevronDown, Clock, ExternalLink, EyeOff, FileText, ListOrdered, Lock, Pencil, Plus, RotateCcw, Trash2, Undo2, User } from "lucide-react";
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
} from "@/features/materials/MaterialViewer";
import { listAll, mutate } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { apiErrorMessage, parseApiError } from "@/lib/apiErrors";
import { usePublishCrumbTitle } from "@/lib/crumbTitles";
import { getModule, listModuleMaterials } from "@/services/api/moduleViewerApi";
import { useAppSelector } from "@/store/hooks";
import { CustomizeModuleDialog, HideModuleDialog, ResetModuleDialog, useCourseBatches } from "./ModuleOverrideDialogs";
import ModuleMaterialUploadDialog from "./ModuleMaterialUploadDialog";
import {
  ADMIN_UPDATED_TEXT,
  ORIGINAL_REMOVED_TEXT,
  SHARED_TOOLTIP,
  hideMaterial,
  isCustomisedCopy,
  isSharedModule,
  resettableBatches,
  unhideMaterial,
} from "./moduleOverrides";
import styles from "./ModuleDetailPage.module.css";

export { MaterialViewer, formatSize, kindOf };

/**
 * Trainer module workspace: one container with the module contents on the left and the selected content (overview or
 * a learning material, read inline) on the right. The page itself scrolls; nothing here has a fixed height.
 */

const OVERVIEW = "overview";
const LIST_PATH = "/trainer/content/modules";

function BackLink() {
  // Opened from the course page (?from=/trainer/courses/<id>)? Go back there; otherwise the modules list.
  const from = safeFromPath(useSearchParams().get("from"));
  const label = from?.startsWith("/trainer/courses/") ? "Back to Course" : "Back to Modules";
  return (
    <Link
      href={from ?? LIST_PATH}
      className="inline-flex items-center gap-1.5 rounded-[6px] text-[13px] font-medium text-[#64748B] transition-colors duration-150 hover:text-[#142B49] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] max-sm:min-h-11"
    >
      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
      {label}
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
  const [tick, setTick] = useState(0);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [hiddenMaterials, setHiddenMaterials] = useState<Row[]>([]);
  const [hiddenOpen, setHiddenOpen] = useState(false);
  const [overrideDialog, setOverrideDialog] = useState<"edit" | "hide" | "reset" | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [materialAction, setMaterialAction] = useState<{ kind: "hide" | "delete"; material: Row } | null>(null);
  const [materialBusy, setMaterialBusy] = useState(false);
  const [restoringId, setRestoringId] = useState("");
  const canUpdateMaterial = permissions.includes("material:update");
  const canDeleteMaterial = permissions.includes("material:delete");
  const canCreateMaterial = permissions.includes("material:create");
  const courseBatches = useCourseBatches(String(mod?.courseId ?? ""), Boolean(mod) && isSharedModule(mod ?? {}));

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
          // Shared materials the trainer removed for this batch, kept for the "Hidden for this batch" Restore list.
          const hidden = row.isCustom
            ? await listAll("/materials", { moduleId, status: "ACTIVE", includeHidden: "true" }).catch(() => [])
            : [];
          if (!cancelled) {
            setMaterials(list);
            setHiddenMaterials(hidden);
          }
        } catch (cause) {
          if (!cancelled) {
            setMaterials([]);
            setHiddenMaterials([]);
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
  const hours = mod.durationHours == null || mod.durationHours === "" ? null : Number(mod.durationHours);
  const duration = hours == null ? "Not set" : `${hours} ${hours === 1 ? "hour" : "hours"}`;
  const isOwnBatchModule = Boolean(mod.batchId && String(mod.createdBy ?? "") === currentUserId);
  const canEditModule = Boolean(canUpdate && isOwnBatchModule);
  const shared = isSharedModule(mod);
  const copy = isCustomisedCopy(mod);
  const canDeleteModule = Boolean(canDelete && isOwnBatchModule && !copy);
  const canCustomise = Boolean(canUpdate && shared);
  const canRemoveForBatch = Boolean(canDelete && (shared || (copy && mod.batchId)));
  const resetBatches = resettableBatches(mod);
  const canReset = Boolean(canUpdate && resetBatches.length > 0);
  const originalGone = Boolean(mod.originalArchived);
  const afterOverride = () => {
    setOverrideDialog(null);
    if (copy) router.replace(LIST_PATH);
    else setTick((n) => n + 1);
  };

  const stats: Array<{ label: string; value: string; note?: string; icon: typeof User }> = [
    { label: "Module sequence", value: mod.sequence != null ? `Module ${Number(mod.sequence)}` : "—", icon: ListOrdered },
    { label: "Duration", value: duration, icon: Clock },
    {
      label: "Learning materials",
      value: `${materials.length} ${materials.length === 1 ? "resource" : "resources"}`,
      icon: BookOpen,
    },
    {
      label: "Visibility",
      value: mod.batchId ? String(mod.batchName ?? "Assigned batch") : "All batches",
      note: mod.batchId ? "Batch module" : "Shared curriculum",
      icon: User,
    },
  ];

  const card = "min-w-0 rounded-[8px] border border-[#E5E7EB] bg-white p-5 max-sm:p-4";

  return (
    <div className={`${styles.pageEnter} flex min-w-0 flex-col gap-4 pb-6`}>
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
            {mod.courseName ? <p className="mt-1 text-[13px] leading-5 text-[#64748B]">{String(mod.courseName)}</p> : null}
          </div>
          {(canEditModule || canDeleteModule || canCustomise || canRemoveForBatch || canReset) && (
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {shared && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="inline-flex h-9 items-center gap-1 rounded-[6px] border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 text-[12.5px] text-[#475569]">
                      <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                      Shared
                    </span>
                  </TooltipTrigger>
                  <TooltipContent>{SHARED_TOOLTIP}</TooltipContent>
                </Tooltip>
              )}
              {canCustomise && (
                <Button type="button" variant="outline" onClick={() => setOverrideDialog("edit")} className="h-9 gap-1.5 rounded-[6px] px-3.5 text-[13px] max-sm:min-h-11">
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  Edit
                </Button>
              )}
              {canRemoveForBatch && (
                <Button type="button" variant="outline" onClick={() => setOverrideDialog("hide")} className="h-9 gap-1.5 rounded-[6px] border-red-200 px-3.5 text-[13px] text-red-600 hover:border-red-300 hover:bg-red-50 hover:text-red-700 max-sm:min-h-11">
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Remove
                </Button>
              )}
              {canReset && (
                originalGone ? (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span tabIndex={0} className="inline-flex">
                        <Button type="button" variant="outline" disabled className="h-9 gap-1.5 rounded-[6px] px-3.5 text-[13px] max-sm:min-h-11">
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          Reset to admin version
                        </Button>
                      </span>
                    </TooltipTrigger>
                    <TooltipContent>The admin removed the original module, so there is nothing to reset to.</TooltipContent>
                  </Tooltip>
                ) : (
                  <Button type="button" variant="outline" onClick={() => setOverrideDialog("reset")} className="h-9 gap-1.5 rounded-[6px] px-3.5 text-[13px] max-sm:min-h-11">
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Reset to admin version
                  </Button>
                )
              )}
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

      {copy && (mod.adminUpdatedSinceCopy || originalGone) && (
        <div role="status" className="flex flex-wrap items-start gap-2 rounded-[8px] border border-[#F5D0C5] bg-[#FDF3F0] px-4 py-3 text-[13px] leading-5 text-[#8C4438]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#DE896A]" aria-hidden="true" />
          <div className="min-w-0 flex-1 space-y-1">
            {originalGone ? (
              <p>{ORIGINAL_REMOVED_TEXT}</p>
            ) : (
              <p>{ADMIN_UPDATED_TEXT}</p>
            )}
          </div>
          {!originalGone && canReset && (
            <Button type="button" size="sm" variant="outline" onClick={() => setOverrideDialog("reset")} className="gap-1.5 max-sm:min-h-11">
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset to admin version
            </Button>
          )}
        </div>
      )}

      {active ? (
        /* A selected material is read inline; "Back to module" returns to the overview below. */
        <div className={`${styles.panelFade} min-w-0 overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white`}>
          <MaterialViewer
            key={String(active.id)}
            material={active}
            leadingAction={
              <Button type="button" variant="outline" size="sm" onClick={() => choose(OVERVIEW)} className="shrink-0 gap-1.5">
                <ArrowLeft className="h-4 w-4 text-[#64748B]" aria-hidden="true" />
                Back to module
              </Button>
            }
          />
        </div>
      ) : (
        <>
          {/* Module information strip */}
          <section aria-label="Module information" className="min-w-0 rounded-[8px] border border-[#E5E7EB] bg-white">
            <dl className="grid grid-cols-2 min-[900px]:grid-cols-4">
              {stats.map(({ label, value, note, icon: Icon }, index) => (
                <div
                  key={label}
                  className={`flex min-w-0 items-center gap-3 px-5 py-4 max-sm:px-4 ${
                    index > 0 ? "min-[900px]:border-l min-[900px]:border-[#F1F5F9]" : ""
                  } ${index % 2 === 1 ? "border-l border-[#F1F5F9] min-[900px]:border-l" : ""} ${
                    index >= 2 ? "border-t border-[#F1F5F9] min-[900px]:border-t-0" : ""
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] bg-[#FDF3F0] text-[#DE896A]"
                  >
                    <Icon className="h-[18px] w-[18px]" />
                  </span>
                  <div className="min-w-0">
                    <dt className="text-[12px] leading-4 text-[#64748B]">{label}</dt>
                    <dd className="mt-0.5 break-words text-[14px] font-semibold leading-5 text-[#142B49]">{value}</dd>
                    {note && <p className="text-[11.5px] leading-4 text-[#64748B]">{note}</p>}
                  </div>
                </div>
              ))}
            </dl>
          </section>

          <section aria-labelledby="mod-about" className={card}>
            <h2 id="mod-about" className="text-[16px] font-semibold leading-6 text-[#142B49]">
              About this module
            </h2>
            {description ? (
              <p className="mt-1.5 whitespace-pre-wrap break-words text-[14px] leading-6 text-[#475569]">{description}</p>
            ) : (
              <p className="mt-1.5 text-[13px] text-[#64748B]">No description provided for this module.</p>
            )}
          </section>

          <section aria-labelledby="mod-materials" className={card}>
            <div className="flex items-baseline gap-2">
              <h2 id="mod-materials" className="text-[16px] font-semibold leading-6 text-[#142B49]">
                Learning materials
              </h2>
              <span className="text-[12px] tabular-nums text-[#64748B]">
                {materials.length} {materials.length === 1 ? "resource" : "resources"}
              </span>
              {mod.batchId && canCreateMaterial && mod.status !== "ARCHIVED" ? (
                <Button type="button" size="sm" variant="outline" onClick={() => setUploadOpen(true)} className="ml-auto gap-1.5 max-sm:min-h-11">
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add material
                </Button>
              ) : null}
            </div>
            {shared && canUpdateMaterial && (
              <p className="mt-1 text-[12px] text-[#64748B]">
                To remove a shared material for a batch, customise this module for that batch first.
              </p>
            )}

            {materialsError && (
              <p role="alert" className="mt-3 text-[13px] text-destructive">
                {materialsError}{" "}
                <button type="button" className="font-medium underline" onClick={() => setTick((n) => n + 1)}>
                  Retry
                </button>
              </p>
            )}

            {materials.length > 0 ? (
              <ul className="mt-2 divide-y divide-[#F1F5F9]">
                {materials.map((m) => {
                  const kind = kindOf(m);
                  const Glyph = iconFor(m, kind);
                  const detail = [kindLabel(m, kind), formatSize(m.sizeBytes), m.fileName && kind !== "link" ? String(m.fileName) : ""]
                    .filter(Boolean)
                    .join(" · ");
                  return (
                    <li
                      key={String(m.id)}
                      className="flex flex-wrap items-center gap-3 py-3 transition-colors duration-150 first:pt-2 last:pb-0 motion-reduce:transition-none"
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
                        <span className="block break-words text-[14px] font-medium leading-5 text-[#142B49]">
                          {String(m.title ?? "Untitled material")}
                        </span>
                        {detail && <span className="block truncate text-[12px] leading-4 text-[#64748B]">{detail}</span>}
                      </button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => choose(String(m.id))}
                        className="shrink-0 gap-1.5 rounded-[6px] max-sm:min-h-11"
                      >
                        Open
                        {kind === "link" && <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />}
                      </Button>
                      {copy && Boolean(m.canHide) && canUpdateMaterial && (
                        <Button type="button" variant="outline" onClick={() => setMaterialAction({ kind: "hide", material: m })} className="shrink-0 gap-1.5 rounded-[6px] max-sm:min-h-11">
                          <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                          Remove from this batch
                        </Button>
                      )}
                      {Boolean(m.batchId) && Boolean(m.canDelete ?? true) && canDeleteMaterial && Boolean(mod.batchId) && (
                        <Button type="button" variant="outline" onClick={() => setMaterialAction({ kind: "delete", material: m })} className="shrink-0 gap-1.5 rounded-[6px] border-red-200 text-red-600 hover:border-red-300 hover:bg-red-50 hover:text-red-700 max-sm:min-h-11">
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Delete
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              !materialsError && (
                <div className="mt-3 flex flex-col items-center rounded-[6px] border border-dashed border-[#CBD5E1] px-6 py-8 text-center">
                  <span className="flex h-9 w-9 items-center justify-center rounded-[6px] bg-[#FDF3F0] text-[#DE896A]">
                    <FileText className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <p className="mt-2 text-[14px] font-medium text-[#142B49]">No learning materials yet</p>
                  <p className="mt-0.5 max-w-sm text-[13px] text-[#64748B]">No materials have been attached to this module yet.</p>
                </div>
              )
            )}

            {copy && hiddenMaterials.length > 0 && (
              <div className="mt-4 border-t border-[#F1F5F9] pt-3">
                <button
                  type="button"
                  aria-expanded={hiddenOpen}
                  onClick={() => setHiddenOpen((open) => !open)}
                  className="flex w-full items-center gap-1.5 rounded-[6px] text-left text-[13px] font-medium text-[#475569] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] max-sm:min-h-11"
                >
                  <ChevronDown className={`h-4 w-4 transition-transform duration-150 motion-reduce:transition-none ${hiddenOpen ? "" : "-rotate-90"}`} aria-hidden="true" />
                  Hidden for this batch ({hiddenMaterials.length})
                </button>
                {hiddenOpen && (
                  <ul className="mt-1 divide-y divide-[#F1F5F9]">
                    {hiddenMaterials.map((m) => (
                      <li key={String(m.id)} className="flex flex-wrap items-center gap-3 py-2.5">
                        <span className="min-w-0 flex-1 basis-40 break-words text-[13.5px] text-[#475569]">{String(m.title ?? "Untitled material")}</span>
                        {canUpdateMaterial && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            isLoading={restoringId === String(m.id)}
                            disabled={Boolean(restoringId)}
                            onClick={async () => {
                              setRestoringId(String(m.id));
                              try {
                                await unhideMaterial(String(m.id), [String(mod.batchId)]);
                                toast.success("Material restored for this batch.");
                                setTick((n) => n + 1);
                              } catch (cause) {
                                toast.error(apiErrorMessage(cause, "Could not restore this material."));
                              } finally {
                                setRestoringId("");
                              }
                            }}
                            className="shrink-0 gap-1.5 max-sm:min-h-11"
                          >
                            <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Restore
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </section>
        </>
      )}

      <CustomizeModuleDialog open={overrideDialog === "edit"} onOpenChange={(next) => !next && setOverrideDialog(null)} module={mod} batches={courseBatches.batches} loading={courseBatches.loading} onDone={afterOverride} />
      <HideModuleDialog
        open={overrideDialog === "hide"}
        onOpenChange={(next) => !next && setOverrideDialog(null)}
        module={mod}
        batches={copy ? resetBatches : courseBatches.batches}
        loading={!copy && courseBatches.loading}
        onDone={afterOverride}
      />
      <ResetModuleDialog open={overrideDialog === "reset"} onOpenChange={(next) => !next && setOverrideDialog(null)} module={mod} batches={resetBatches} onDone={afterOverride} />

      {Boolean(mod.batchId) && (
        <ModuleMaterialUploadDialog
          open={uploadOpen}
          onClose={() => setUploadOpen(false)}
          onCreated={() => {
            toast.success("Material added to this batch.");
            setTick((n) => n + 1);
          }}
          moduleId={moduleId}
          moduleTitle={String(mod.title ?? "Module")}
          moduleSequence={mod.sequence != null ? Number(mod.sequence) : undefined}
          courseId={String(mod.courseId ?? "")}
          courseName={String(mod.courseName ?? "")}
          batchId={String(mod.batchId)}
        />
      )}

      <ConfirmDialog
        open={materialAction !== null}
        onOpenChange={(next) => {
          if (!next) setMaterialAction(null);
        }}
        title={materialAction?.kind === "hide" ? "Remove from this batch" : "Delete material"}
        description={
          materialAction?.kind === "hide"
            ? `Hide ${String(materialAction.material.title ?? "this material")} for ${String(mod.batchName ?? "this batch")} only. The admin's file is not deleted, and you can restore it later.`
            : `Delete ${String(materialAction?.material.title ?? "this material")}? This cannot be undone.`
        }
        confirmLabel={materialAction?.kind === "hide" ? "Remove from this batch" : "Delete"}
        variant="destructive"
        busy={materialBusy}
        onConfirm={async () => {
          if (!materialAction || materialBusy) return;
          setMaterialBusy(true);
          try {
            const id = String(materialAction.material.id);
            if (materialAction.kind === "hide") {
              await hideMaterial(id, [String(mod.batchId)]);
              toast.success("Material removed from this batch.");
            } else {
              await mutate("delete", `/materials/${encodeURIComponent(id)}`);
              toast.success("Material deleted.");
            }
            setMaterialAction(null);
            setTick((n) => n + 1);
          } catch (cause) {
            toast.error(apiErrorMessage(cause, "Could not update this material."));
          } finally {
            setMaterialBusy(false);
          }
        }}
      />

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
