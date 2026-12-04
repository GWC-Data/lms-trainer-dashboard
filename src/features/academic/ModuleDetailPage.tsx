"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, BookOpen, Clock, ExternalLink, FileText, ListOrdered, Pencil, Trash2, User } from "lucide-react";
import { toast } from "sonner";
import { StatusBadge } from "@/components/data/StatusBadge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Skeleton } from "@/components/ui/Skeleton";
import {
  MaterialViewer,
  formatSize,
  iconFor,
  kindLabel,
  kindOf,
} from "@/features/materials/MaterialViewer";
import { mutate } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { apiErrorMessage, parseApiError } from "@/lib/apiErrors";
import { usePublishCrumbTitle } from "@/lib/crumbTitles";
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
  const [tick, setTick] = useState(0);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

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
  const canDeleteModule = Boolean(canDelete && isOwnBatchModule);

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
                    index > 0 ? "min-[900px]:border-l min-[900px]:border-[#EEF0F3]" : ""
                  } ${index % 2 === 1 ? "border-l border-[#EEF0F3] min-[900px]:border-l" : ""} ${
                    index >= 2 ? "border-t border-[#EEF0F3] min-[900px]:border-t-0" : ""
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
                    <dd className="mt-0.5 break-words text-[14px] font-semibold leading-5 text-[#1F2937]">{value}</dd>
                    {note && <p className="text-[11.5px] leading-4 text-[#64748B]">{note}</p>}
                  </div>
                </div>
              ))}
            </dl>
          </section>

          <section aria-labelledby="mod-about" className={card}>
            <h2 id="mod-about" className="text-[16px] font-semibold leading-6 text-[#1F2937]">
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
              <h2 id="mod-materials" className="text-[16px] font-semibold leading-6 text-[#1F2937]">
                Learning materials
              </h2>
              <span className="text-[12px] tabular-nums text-[#64748B]">
                {materials.length} {materials.length === 1 ? "resource" : "resources"}
              </span>
            </div>

            {materialsError && (
              <p role="alert" className="mt-3 text-[13px] text-destructive">
                {materialsError}{" "}
                <button type="button" className="font-medium underline" onClick={() => setTick((n) => n + 1)}>
                  Retry
                </button>
              </p>
            )}

            {materials.length > 0 ? (
              <ul className="mt-2 divide-y divide-[#EEF0F3]">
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
                        <span className="block break-words text-[14px] font-medium leading-5 text-[#1F2937]">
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
          </section>
        </>
      )}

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
