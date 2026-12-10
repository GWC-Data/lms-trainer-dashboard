"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Loader2, Save, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { cn } from "@/lib/utils";

export const marksProblem = (value: string, max: number): string | null => {
  const text = value.trim();
  if (!text) return "Enter marks";
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return /^\d+\.\d{3,}$/.test(text) ? "At most 2 decimals" : "Enter a number";
  return Number(text) > max ? `Max ${max}` : null;
};

const optionalMarksProblem = (value: string, max: number): string | null => (value.trim() ? marksProblem(value, max) : null);

export const REMARKS_LIMIT = 500;

export interface MarkBase {
  key: string;
  groupId: string;
  enrollmentId: string;
  traineeName: string;
  maxMarks: number;
  savedMarks: number | null;
  savedRemarks: string | null;
  version: number;
}

export interface MarkDraft {
  base: MarkBase;
  marks: string;
  remarks: string;
}

const savedMarksText = (b: MarkBase) => (b.savedMarks === null ? "" : String(b.savedMarks));

export class MarkDraftStore {
  private drafts = new Map<string, MarkDraft>();
  private errors = new Map<string, string>();
  private listeners = new Set<() => void>();
  private count = 0;
  private errorCount = 0;
  private allowed: Set<string> | null = null;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private emit() {
    this.count = this.drafts.size;
    this.errorCount = this.errors.size;
    this.listeners.forEach((l) => l());
  }

  setAllowedGroups(ids: Set<string> | null) {
    this.allowed = ids;
    this.emit();
  }
  isGroupAllowed = (groupId: string): boolean => this.allowed === null || this.allowed.has(groupId);

  getDraft = (key: string): MarkDraft | undefined => this.drafts.get(key);
  getError = (key: string): string | undefined => this.errors.get(key);
  getCount = (): number => this.count;
  getErrorCount = (): number => this.errorCount;
  all(): MarkDraft[] {
    return [...this.drafts.values()];
  }

  edit(base: MarkBase, patch: { marks?: string; remarks?: string }) {
    const current = this.drafts.get(base.key);
    const marks = patch.marks ?? current?.marks ?? savedMarksText(base);
    const remarks = patch.remarks ?? current?.remarks ?? base.savedRemarks ?? "";
    if (marks.trim() === savedMarksText(base) && remarks.trim() === (base.savedRemarks ?? "").trim()) this.drafts.delete(base.key);
    else this.drafts.set(base.key, { base, marks, remarks });
    this.errors.delete(base.key);
    this.emit();
  }

  setErrors(next: Record<string, string>) {
    this.errors = new Map(Object.entries(next));
    this.emit();
  }

  rebase(bases: MarkBase[]) {
    let changed = false;
    for (const base of bases) {
      const draft = this.drafts.get(base.key);
      if (!draft) continue;
      changed = true;
      if (draft.marks.trim() === savedMarksText(base) && draft.remarks.trim() === (base.savedRemarks ?? "").trim()) this.drafts.delete(base.key);
      else this.drafts.set(base.key, { ...draft, base });
    }
    if (changed) this.emit();
  }

  remove(keys: string[]) {
    keys.forEach((k) => {
      this.drafts.delete(k);
      this.errors.delete(k);
    });
    this.emit();
  }

  clear() {
    this.drafts.clear();
    this.errors.clear();
    this.emit();
  }
}

export const useDraft = (store: MarkDraftStore, key: string) => useSyncExternalStore(store.subscribe, () => store.getDraft(key), () => undefined);
export const useDraftError = (store: MarkDraftStore, key: string) => useSyncExternalStore(store.subscribe, () => store.getError(key), () => undefined);
export const useGroupAllowed = (store: MarkDraftStore, groupId: string) => useSyncExternalStore(store.subscribe, () => store.isGroupAllowed(groupId), () => true);
export const useDraftCount = (store: MarkDraftStore) => useSyncExternalStore(store.subscribe, store.getCount, () => 0);

export function useMarkDraftStore(): MarkDraftStore {
  const ref = useRef<MarkDraftStore | null>(null);
  if (!ref.current) ref.current = new MarkDraftStore();
  return ref.current;
}

export function MarksInputCell({
  store,
  base,
  editable,
  reason,
}: {
  store: MarkDraftStore;
  base: MarkBase | null;
  editable: boolean;
  reason?: string;
}) {
  const key = base?.key ?? "";
  const draft = useDraft(store, key);
  const serverError = useDraftError(store, key);
  const allowed = useGroupAllowed(store, base?.groupId ?? "");
  if (!base) return <span className="text-[13px] text-[#64748B]">—</span>;
  editable = editable && allowed;
  reason = reason ?? (!allowed ? "Marks can be entered only for published assignments on active or planned batches" : undefined);

  const value = draft ? draft.marks : savedMarksText(base);
  const problem = draft ? marksProblem(draft.marks, base.maxMarks) : null;
  const message = serverError ?? problem;
  const max = String(Math.round(base.maxMarks * 100) / 100);

  if (!editable) {
    return (
      <span className="text-[13px] tabular-nums text-[#142B49]" title={reason}>
        {base.savedMarks === null ? "—" : String(base.savedMarks)} / {max}
      </span>
    );
  }
  return (
    <div className="flex min-w-0 items-center gap-1.5" title={message ?? undefined}>
      <Input
        aria-label={`Marks for ${base.traineeName}`}
        aria-invalid={Boolean(message)}
        inputMode="decimal"
        value={value}
        placeholder="—"
        onChange={(e) => store.edit(base, { marks: e.target.value })}
        className={cn(
          "h-8 w-[68px] rounded-[6px] px-2 text-center text-[13px] tabular-nums",
          draft && "border-[#DE896A] bg-[#FDF8F6]",
          message && "border-red-400 bg-red-50"
        )}
      />
      <span className="shrink-0 text-[12.5px] tabular-nums text-[#64748B]">/ {max}</span>
      {message && <span className="sr-only" role="alert">{message}</span>}
    </div>
  );
}

export function RemarksInputCell({ store, base, editable }: { store: MarkDraftStore; base: MarkBase | null; editable: boolean }) {
  const key = base?.key ?? "";
  const draft = useDraft(store, key);
  const serverError = useDraftError(store, key);
  const allowed = useGroupAllowed(store, base?.groupId ?? "");
  if (!base) return <span className="text-[13px] text-[#64748B]">—</span>;
  editable = editable && allowed;
  const value = draft ? draft.remarks : base.savedRemarks ?? "";
  if (!editable) return <span className="block truncate text-[13px] text-[#64748B]">{base.savedRemarks || "—"}</span>;
  return (
    <div className="min-w-0 flex-1">
      <Input
        aria-label={`Remarks for ${base.traineeName}`}
        value={value}
        maxLength={REMARKS_LIMIT}
        placeholder="Add remarks"
        onChange={(e) => store.edit(base, { remarks: e.target.value })}
        className={cn("h-8 w-full rounded-[6px] px-2 text-[13px]", draft && "border-[#DE896A] bg-[#FDF8F6]")}
      />
      {serverError && (
        <p role="alert" className="mt-0.5 truncate text-[11.5px] font-medium text-red-600" title={serverError}>
          {serverError}
        </p>
      )}
    </div>
  );
}

export function EditedMarker({ store, rowKey }: { store: MarkDraftStore; rowKey: string }) {
  const draft = useDraft(store, rowKey);
  if (!draft) return null;
  return <span aria-label="Unsaved changes" title="Unsaved changes" className="mr-1.5 inline-block h-2 w-2 shrink-0 rounded-full bg-[#DE896A]" />;
}

export function UnsavedMarksBar({
  store,
  saving,
  onSave,
  onDiscard,
}: {
  store: MarkDraftStore;
  saving: boolean;
  onSave: () => void;
  onDiscard: () => void;
}) {
  const count = useDraftCount(store);
  const invalid = useSyncExternalStore(
    store.subscribe,
    () => store.all().filter((d) => marksProblem(d.marks, d.base.maxMarks) || d.remarks.length > REMARKS_LIMIT).length,
    () => 0
  );
  if (count === 0) return null;
  return (
    <div className="sticky bottom-3 z-30 flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[#F5D0C5] bg-white px-4 py-2.5 shadow-[0_8px_24px_-8px_rgba(20,43,73,0.25)]" role="region" aria-label="Unsaved marks">
      <p className="text-[13px] font-medium text-[#142B49]" role="status" aria-live="polite">
        {count} unsaved change{count === 1 ? "" : "s"}
        {invalid > 0 && <span className="ml-2 font-normal text-red-600">· {invalid} need{invalid === 1 ? "s" : ""} fixing</span>}
      </p>
      <div className="flex items-center gap-2">
        <Button type="button" variant="outline" onClick={onDiscard} disabled={saving} className="h-9 px-3.5 text-[13px]">
          <Undo2 className="mr-1.5 h-4 w-4" aria-hidden="true" />
          Discard
        </Button>
        <Button type="button" onClick={onSave} disabled={saving || invalid > 0} className="h-9 px-4 text-[13px] font-medium">
          {saving ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Save className="mr-1.5 h-4 w-4" aria-hidden="true" />}
          {saving ? "Saving…" : "Save marks"}
        </Button>
      </div>
    </div>
  );
}

export async function saveDraftGroups(
  store: MarkDraftStore,
  save: (groupId: string, entries: Array<{ enrollmentId: string; obtainedMarks: number; remarks: string | null; expectedVersion: number }>) => Promise<{ saved: number }>
): Promise<{ saved: number; failedRows: number }> {
  const groups = new Map<string, MarkDraft[]>();
  for (const d of store.all()) groups.set(d.base.groupId, [...(groups.get(d.base.groupId) ?? []), d]);

  let saved = 0;
  let failedRows = 0;
  const errors: Record<string, string> = {};
  for (const [groupId, drafts] of groups) {
    try {
      const result = await save(
        groupId,
        drafts.map((d) => ({
          enrollmentId: d.base.enrollmentId,
          obtainedMarks: Number(d.marks),
          remarks: d.remarks.trim() || null,
          expectedVersion: d.base.version,
        }))
      );
      saved += result.saved || drafts.length;
      store.remove(drafts.map((d) => d.base.key));
    } catch (cause) {
      const response = (cause as { response?: { status?: number; data?: { message?: string; error?: { details?: Array<{ field?: string; message?: string }> } } } })?.response;
      const details = response?.data?.error?.details ?? [];
      const byEnrollment = new Map(details.filter((x) => x.field).map((x) => [String(x.field).toLowerCase(), String(x.message ?? "")]));
      const fallback =
        response?.status === 409
          ? "Changed by someone else. Refresh and try again."
          : response?.data?.message || "These marks could not be saved.";
      for (const d of drafts) {
        errors[d.base.key] = byEnrollment.get(d.base.enrollmentId.toLowerCase()) || (byEnrollment.size > 0 ? "Not saved (another row in this group has a problem)." : fallback);
      }
      failedRows += drafts.length;
    }
  }
  store.setErrors(errors);
  return { saved, failedRows };
}

export interface RegisterEntry {
  enrollmentId: string;
  obtainedMarks: number | null;
  remarks: string | null;
  version: number;
}

interface RegisterDraft<R> {
  row: R;
  marks: string;
  remarks: string;
}

const savedText = (row: RegisterEntry) => ({ marks: row.obtainedMarks === null ? "" : String(row.obtainedMarks), remarks: row.remarks ?? "" });

export function useRegisterDrafts<R extends RegisterEntry>(maxOf: (row: R) => number | null, markable: (row: R) => boolean = () => true) {
  const [drafts, setDrafts] = useState<Record<string, RegisterDraft<R>>>({});
  const isChanged = (draft: RegisterDraft<R> | undefined): draft is RegisterDraft<R> => {
    if (!draft || !markable(draft.row) || draft.marks.trim() === "") return false;
    const saved = savedText(draft.row);
    return draft.marks.trim() !== saved.marks || draft.remarks.trim() !== saved.remarks.trim();
  };
  const problemOf = (draft: RegisterDraft<R>): string | null => {
    const max = maxOf(draft.row);
    return max === null ? "Not graded" : optionalMarksProblem(draft.marks, max);
  };
  const dirty = Object.values(drafts).filter(isChanged);
  const invalidCount = dirty.filter((draft) => problemOf(draft)).length;
  const valueOf = (row: R) => drafts[row.enrollmentId] ?? { row, ...savedText(row) };
  const changed = (row: R) => isChanged(drafts[row.enrollmentId]);
  const problem = (row: R) => {
    const draft = drafts[row.enrollmentId];
    return isChanged(draft) ? problemOf(draft) : null;
  };
  const edit = (row: R, patch: { marks?: string; remarks?: string }) =>
    setDrafts((prev) => ({ ...prev, [row.enrollmentId]: { ...(prev[row.enrollmentId] ?? { row, ...savedText(row) }), ...patch } }));
  const entries = () =>
    dirty.map((draft) => ({
      enrollmentId: draft.row.enrollmentId,
      obtainedMarks: Number(draft.marks),
      remarks: draft.remarks.trim() || null,
      expectedVersion: draft.row.version,
    }));
  return { dirtyCount: dirty.length, invalidCount, valueOf, changed, problem, edit, entries, clear: () => setDrafts({}) };
}

export function useRegisterHighlight(rows: readonly { enrollmentId: string }[], ready: boolean): string | null {
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const done = useRef(false);
  useEffect(() => {
    if (!ready || done.current) return;
    done.current = true;
    if (window.location.hash === "#marks") document.getElementById("marks")?.scrollIntoView({ block: "start" });
    const id = new URLSearchParams(window.location.search).get("enrollmentId");
    if (id && rows.some((row) => row.enrollmentId === id)) setHighlightId(id);
  }, [rows, ready]);
  useEffect(() => {
    if (!highlightId) return;
    const scroll = window.setTimeout(() => document.querySelector(`[data-enrollment-row="${highlightId}"]`)?.scrollIntoView({ block: "center" }), 120);
    const clear = window.setTimeout(() => setHighlightId(null), 3200);
    return () => {
      window.clearTimeout(scroll);
      window.clearTimeout(clear);
    };
  }, [highlightId]);
  return highlightId;
}
