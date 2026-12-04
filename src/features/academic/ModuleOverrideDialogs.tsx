"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { AlertCircle, Info } from "lucide-react";
import { toast } from "sonner";
import { FormField } from "@/components/forms/FormField";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/textarea";
import { listAll } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { apiErrorMessage, parseApiError } from "@/lib/apiErrors";
import { isBatchSelectable } from "@/lib/batchStatus";
import { customizeModule, hideModule, resetModule, type BatchRef } from "./moduleOverrides";

/** The trainer's own batches of one course that can still be changed (not completed / cancelled). */
export function useCourseBatches(courseId: string, enabled = true): { batches: BatchRef[]; loading: boolean } {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!enabled || !courseId) return;
    let cancelled = false;
    setLoading(true);
    listAll("/batches")
      .then((list) => {
        if (!cancelled) setRows(list);
      })
      .catch(() => {
        if (!cancelled) setRows([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [courseId, enabled]);
  const batches = useMemo(
    () =>
      rows
        .filter((b) => String(b.courseId ?? "") === courseId && isBatchSelectable(b))
        .map((b) => ({ batchId: String(b.id), batchName: String(b.name ?? "Batch") }))
        .sort((a, b) => a.batchName.localeCompare(b.batchName)),
    [rows, courseId]
  );
  return { batches, loading };
}

function BatchChecklist({
  batches,
  selected,
  onChange,
  disabled,
  label,
}: {
  batches: BatchRef[];
  selected: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
  label: string;
}) {
  const toggle = (id: string, on: boolean) => onChange(on ? [...selected, id] : selected.filter((x) => x !== id));
  const all = batches.length > 0 && selected.length === batches.length;
  return (
    <fieldset className="min-w-0 space-y-1.5" disabled={disabled}>
      <legend className="flex w-full items-baseline justify-between gap-2 text-[13px] font-medium text-[#142B49]">
        <span>{label}</span>
        <span className="text-[12px] font-medium tabular-nums text-[#64748B]">
          {selected.length} of {batches.length} selected
        </span>
      </legend>
      <div className="max-h-56 divide-y divide-[#F1F5F9] overflow-y-auto rounded-[6px] border border-[#E5E7EB] bg-white">
        {batches.length > 1 && (
          <label className="flex cursor-pointer items-center gap-2.5 bg-[#F8FAFC] px-3 py-2.5 text-[13px] font-medium text-[#142B49] max-sm:min-h-11">
            <Checkbox
              checked={all}
              indeterminate={!all && selected.length > 0}
              onCheckedChange={(on) => onChange(on ? batches.map((b) => b.batchId) : [])}
              aria-label="Select all batches"
            />
            Select all
          </label>
        )}
        {batches.map((b) => (
          <label
            key={b.batchId}
            className="flex cursor-pointer items-center gap-2.5 px-3 py-2.5 text-[14px] text-[#141413] max-sm:min-h-11"
          >
            <Checkbox
              checked={selected.includes(b.batchId)}
              onCheckedChange={(on) => toggle(b.batchId, on)}
              aria-label={b.batchName}
            />
            <span className="min-w-0 break-words">{b.batchName}</span>
          </label>
        ))}
        {batches.length === 0 && <p className="px-3 py-3 text-[13px] text-[#64748B]">No batches available.</p>}
      </div>
    </fieldset>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div role="note" className="flex items-start gap-2 rounded-[6px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5 text-[13px] leading-5 text-[#475569]">
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
      <span>{children}</span>
    </div>
  );
}

const dialogClass = "flex max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-[520px] flex-col overflow-hidden rounded-[8px] bg-white p-0 sm:w-[calc(100%-2rem)]";
const headerClass = "shrink-0 space-y-0 border-b border-[#E5E7EB] px-5 py-4 pr-12";
const bodyClass = "min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4";
const footerClass = "shrink-0 gap-2 border-t border-[#E5E7EB] px-5 py-3";

/** Preselect every batch (default) and keep the selection valid when the list changes. */
function useSelection(open: boolean, batches: BatchRef[], initial?: string[]) {
  const key = batches.map((b) => b.batchId).join(",");
  const [selected, setSelected] = useState<string[]>([]);
  useEffect(() => {
    if (open) setSelected(initial?.length ? initial : batches.map((b) => b.batchId));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, key]);
  return [selected, setSelected] as const;
}

export interface OverrideDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The shared module (or a copy / hidden row for reset). */
  module: Row;
  /** Candidate batches; for reset these are the batches that can be reset. */
  batches: BatchRef[];
  loading?: boolean;
  onDone: () => void;
}

type FormErrors = Partial<Record<"title" | "description" | "sequence" | "batches" | "form", string>>;

/** Edit a shared module: step 1 choose batches, step 2 the same fields as the module edit form. */
export function CustomizeModuleDialog({ open, onOpenChange, module, batches, loading, onDone }: OverrideDialogProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [selected, setSelected] = useSelection(open, batches);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [sequence, setSequence] = useState("1");
  const [errors, setErrors] = useState<FormErrors>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setTitle(String(module.title ?? ""));
    setDescription(String(module.description ?? ""));
    setSequence(module.sequence != null ? String(Number(module.sequence)) : "1");
    setErrors({});
  }, [open, module]);

  const validate = (): FormErrors => {
    const next: FormErrors = {};
    const t = title.trim();
    if (t.length < 2) next.title = "Enter a module title of at least 2 characters.";
    else if (t.length > 200) next.title = "Keep the title within 200 characters.";
    const seq = Number(sequence.trim());
    if (!sequence.trim() || !Number.isInteger(seq) || seq < 1 || seq > 999) next.sequence = "Enter a positive whole number between 1 and 999.";
    if (description.length > 2000) next.description = "Keep the description within 2000 characters.";
    return next;
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const found = validate();
    if (Object.keys(found).length) return setErrors(found);
    setSaving(true);
    try {
      await customizeModule(String(module.id), {
        batchIds: selected,
        title: title.trim(),
        description: description.trim(),
        sequence: Number(sequence.trim()),
      });
      toast.success(`Module customised for ${selected.length} ${selected.length === 1 ? "batch" : "batches"}`);
      onOpenChange(false);
      onDone();
    } catch (cause) {
      const parsed = parseApiError(cause, "Could not customise this module.");
      const message = apiErrorMessage(cause, "Could not customise this module.");
      toast.error(message);
      setErrors({
        ...(parsed.fieldErrors.title ? { title: parsed.fieldErrors.title } : {}),
        ...(parsed.fieldErrors.sequence ? { sequence: parsed.fieldErrors.sequence } : {}),
        ...(parsed.fieldErrors.description ? { description: parsed.fieldErrors.description } : {}),
        form: message,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!saving) onOpenChange(next); }}>
      <DialogContent className={dialogClass}>
        <DialogHeader className={headerClass}>
          <DialogTitle className="text-[16px] font-semibold leading-6 text-[#142B49]">Edit shared module</DialogTitle>
          <DialogDescription className="text-[12px] leading-4 text-[#64748B]">
            Step {step} of 2 · {String(module.title ?? "Module")}
          </DialogDescription>
        </DialogHeader>
        {step === 1 ? (
          <>
            <DialogBody className={bodyClass}>
              <Notice>This module is shared by your admin. Your changes will apply only to the batches you select.</Notice>
              {loading ? (
                <p className="text-[13px] text-[#64748B]">Loading your batches…</p>
              ) : (
                <BatchChecklist label="Apply to batches" batches={batches} selected={selected} onChange={setSelected} />
              )}
            </DialogBody>
            <DialogFooter className={footerClass}>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button type="button" disabled={selected.length === 0} onClick={() => setStep(2)}>Continue</Button>
            </DialogFooter>
          </>
        ) : (
          <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
            <DialogBody className={bodyClass}>
              {errors.form && (
                <div role="alert" className="flex items-start gap-2 rounded-[6px] border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] text-red-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{errors.form}</span>
                </div>
              )}
              <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_120px]">
                <FormField id="ovr-title" label="Module title" required error={errors.title}>
                  {(p) => (
                    <Input id={p.id} aria-describedby={p.describedBy} aria-invalid={p.invalid} error={p.invalid} maxLength={200} disabled={saving} value={title} onChange={(e) => setTitle(e.target.value)} />
                  )}
                </FormField>
                <FormField id="ovr-seq" label="Sequence" required error={errors.sequence}>
                  {(p) => (
                    <Input id={p.id} aria-describedby={p.describedBy} aria-invalid={p.invalid} error={p.invalid} type="number" min={1} max={999} step={1} inputMode="numeric" disabled={saving} value={sequence} onChange={(e) => setSequence(e.target.value)} />
                  )}
                </FormField>
              </div>
              <FormField id="ovr-desc" label="Description" error={errors.description} hint="Optional summary shown to trainees in the module overview.">
                {(p) => (
                  <Textarea id={p.id} aria-describedby={p.describedBy} aria-invalid={p.invalid} rows={4} maxLength={2000} disabled={saving} value={description} onChange={(e) => setDescription(e.target.value)} />
                )}
              </FormField>
              <p className="text-[12px] text-[#64748B]">
                Applies to: {batches.filter((b) => selected.includes(b.batchId)).map((b) => b.batchName).join(", ")}
              </p>
            </DialogBody>
            <DialogFooter className={footerClass}>
              <Button type="button" variant="outline" disabled={saving} onClick={() => setStep(1)}>Back</Button>
              <Button type="submit" isLoading={saving} disabled={saving}>Save changes</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Remove a shared module for chosen batches only. */
export function HideModuleDialog({ open, onOpenChange, module, batches, loading, onDone }: OverrideDialogProps) {
  const [selected, setSelected] = useSelection(open, batches);
  const [busy, setBusy] = useState(false);
  const confirm = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await hideModule(String(module.id), selected);
      toast.success(`Module removed for ${selected.length} ${selected.length === 1 ? "batch" : "batches"}`);
      onOpenChange(false);
      onDone();
    } catch (cause) {
      toast.error(apiErrorMessage(cause, "Could not remove this module."));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!busy) onOpenChange(next); }}>
      <DialogContent className={dialogClass}>
        <DialogHeader className={headerClass}>
          <DialogTitle className="text-[16px] font-semibold leading-6 text-[#142B49]">Remove module</DialogTitle>
          <DialogDescription className="text-[12px] leading-4 text-[#64748B]">{String(module.title ?? "Module")}</DialogDescription>
        </DialogHeader>
        <DialogBody className={bodyClass}>
          <Notice>Hidden only for the selected batches. Other batches and colleges are not affected.</Notice>
          {loading ? (
            <p className="text-[13px] text-[#64748B]">Loading your batches…</p>
          ) : (
            <BatchChecklist label="Remove for batches" batches={batches} selected={selected} onChange={setSelected} disabled={busy} />
          )}
        </DialogBody>
        <DialogFooter className={footerClass}>
          <Button type="button" variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button type="button" variant="destructive" isLoading={busy} disabled={busy || selected.length === 0} onClick={confirm}>Remove</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Reset to the admin version for the batches where this module is customised or hidden. */
export function ResetModuleDialog({ open, onOpenChange, module, batches, onDone }: OverrideDialogProps) {
  const [selected, setSelected] = useSelection(open, batches);
  const [busy, setBusy] = useState(false);
  const confirm = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await resetModule(String(module.id), selected);
      toast.success("Module reset to the admin version");
      onOpenChange(false);
      onDone();
    } catch (cause) {
      toast.error(apiErrorMessage(cause, "Could not reset this module."));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!busy) onOpenChange(next); }}>
      <DialogContent className={dialogClass}>
        <DialogHeader className={headerClass}>
          <DialogTitle className="text-[16px] font-semibold leading-6 text-[#142B49]">Reset to admin version</DialogTitle>
          <DialogDescription className="text-[12px] leading-4 text-[#64748B]">{String(module.title ?? "Module")}</DialogDescription>
        </DialogHeader>
        <DialogBody className={bodyClass}>
          <ul className="list-disc space-y-1 pl-5 text-[13px] leading-5 text-[#475569]">
            <li>Your customised copy is removed and the latest admin version is shown again.</li>
            <li>Admin materials you hid for the batch are restored.</li>
            <li>Materials you added yourself are kept.</li>
          </ul>
          <BatchChecklist label="Reset for batches" batches={batches} selected={selected} onChange={setSelected} disabled={busy} />
        </DialogBody>
        <DialogFooter className={footerClass}>
          <Button type="button" variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button type="button" isLoading={busy} disabled={busy || selected.length === 0} onClick={confirm}>Reset</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
