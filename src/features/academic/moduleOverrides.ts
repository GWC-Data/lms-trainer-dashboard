import { mutate } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";

/**
 * Module overrides ("copy on edit"). A SHARED module (no batch) is the admin's curriculum. A trainer never edits it:
 * the change is copied per batch (POST /modules/:id/customize), or the module is hidden for chosen batches
 * (/hide), and either can be undone (/reset). Materials of a shared module can be hidden per batch too.
 */

export interface BatchRef {
  batchId: string;
  batchName: string;
  /** Filled for batches the trainer can see (GET /batches); lets two same-named batches in different institutions be told apart. */
  institutionId?: string;
  institutionName?: string;
}

export const SHARED_TOOLTIP = "Shared curriculum — your changes apply only to the batches you choose";
export const ADMIN_UPDATED_TEXT = "Admin has updated the original module since you customised it.";
export const ORIGINAL_REMOVED_TEXT = "Admin removed the original module. This batch still has your customised copy.";

export const isSharedModule = (mod: Row): boolean => !mod.batchId;
export const isCustomisedCopy = (mod: Row): boolean => Boolean(mod.isCustom);
export const isTrainerCreated = (mod: Row): boolean => Boolean(mod.batchId) && !mod.isCustom;

export const toBatchRefs = (value: unknown): BatchRef[] =>
  Array.isArray(value)
    ? value
        .map((entry) => entry as Row)
        .filter((entry) => entry && entry.batchId)
        .map((entry) => ({ batchId: String(entry.batchId), batchName: String(entry.batchName ?? "Batch") }))
    : [];

export type ModuleBadgeKind = "admin" | "customised" | "trainer";
export const moduleBadgeKind = (mod: Row): ModuleBadgeKind =>
  isSharedModule(mod) ? "admin" : isCustomisedCopy(mod) ? "customised" : "trainer";

/** Batches where this row can be reset: where a shared module is customised or hidden, or the copy's own batch. */
export const resettableBatches = (mod: Row): BatchRef[] => {
  if (isCustomisedCopy(mod) && mod.batchId) return [{ batchId: String(mod.batchId), batchName: String(mod.batchName ?? "Batch") }];
  const merged = new Map<string, BatchRef>();
  for (const ref of [...toBatchRefs(mod.customisedBatches), ...toBatchRefs(mod.hiddenBatches)]) merged.set(ref.batchId, ref);
  return Array.from(merged.values());
};

const moduleUrl = (moduleId: string, action: string) => `/modules/${encodeURIComponent(moduleId)}/${action}`;
const materialUrl = (materialId: string, action: string) => `/materials/${encodeURIComponent(materialId)}/${action}`;

export const customizeModule = (
  moduleId: string,
  body: { batchIds: string[]; title: string; description: string; sequence: number }
) => mutate("post", moduleUrl(moduleId, "customize"), body);
export const hideModule = (moduleId: string, batchIds: string[]) => mutate("post", moduleUrl(moduleId, "hide"), { batchIds });
export const resetModule = (moduleId: string, batchIds: string[]) => mutate("post", moduleUrl(moduleId, "reset"), { batchIds });
export const hideMaterial = (materialId: string, batchIds: string[]) => mutate("post", materialUrl(materialId, "hide"), { batchIds });
export const unhideMaterial = (materialId: string, batchIds: string[]) => mutate("post", materialUrl(materialId, "unhide"), { batchIds });
