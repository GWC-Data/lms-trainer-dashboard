"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Field } from "@/components/forms/Field";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/textarea";
import { apiErrorMessage, parseApiError } from "@/lib/apiErrors";
import { emitDataChanged } from "@/lib/dataEvents";
import { clearProjectEvaluation, saveProjectEvaluation, type AssignmentTrainee } from "@/services/api/projectsApi";

const REMARKS_MAX = 1000;

/**
 * Marks for one submission: 0..max with two decimals, optional remarks, Save / Clear. A resubmission by the trainee
 * replaces the submission and its marks, which is why the dialog says so.
 */
export function ProjectEvaluationDialog({
  open,
  onOpenChange,
  assignmentId,
  maxMarks,
  trainee,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  assignmentId: string;
  maxMarks: number;
  trainee: AssignmentTrainee | null;
  onSaved: () => void;
}) {
  const [marks, setMarks] = useState("");
  const [remarks, setRemarks] = useState("");
  const [error, setError] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [busy, setBusy] = useState<"save" | "clear" | null>(null);

  useEffect(() => {
    if (!open || !trainee) return;
    setMarks(trainee.marks === null || trainee.marks === undefined ? "" : String(trainee.marks));
    setRemarks(trainee.remarks ?? "");
    setError("");
    setFieldError("");
  }, [open, trainee]);

  const hasMarks = trainee?.marks !== null && trainee?.marks !== undefined;

  const validate = (): number | null => {
    const text = marks.trim();
    if (!text) {
      setFieldError("Enter the marks.");
      return null;
    }
    const n = Number(text);
    if (!Number.isFinite(n) || n < 0 || n > maxMarks) {
      setFieldError(`Enter a number between 0 and ${maxMarks}.`);
      return null;
    }
    if (!/^\d+(\.\d{1,2})?$/.test(text)) {
      setFieldError("Use at most 2 decimal places.");
      return null;
    }
    setFieldError("");
    return n;
  };

  const save = async () => {
    if (!trainee?.submissionId || busy) return;
    const value = validate();
    if (value === null) return;
    setBusy("save");
    setError("");
    try {
      await saveProjectEvaluation(assignmentId, trainee.submissionId, { marks: value, remarks: remarks.trim() || undefined });
      emitDataChanged("/project-assignments");
      toast.success("Marks saved.");
      onSaved();
      onOpenChange(false);
    } catch (cause) {
      const parsed = parseApiError(cause);
      setFieldError(parsed.fieldErrors.marks ?? "");
      setError(apiErrorMessage(cause, "The marks could not be saved."));
    } finally {
      setBusy(null);
    }
  };

  const clear = async () => {
    if (!trainee?.submissionId || busy) return;
    setBusy("clear");
    setError("");
    try {
      await clearProjectEvaluation(assignmentId, trainee.submissionId);
      emitDataChanged("/project-assignments");
      toast.success("Marks cleared.");
      onSaved();
      onOpenChange(false);
    } catch (cause) {
      setError(apiErrorMessage(cause, "The marks could not be cleared."));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!busy) onOpenChange(next); }}>
      <DialogContent className="max-w-[460px] max-sm:left-0 max-sm:top-0 max-sm:h-[100dvh] max-sm:max-h-[100dvh] max-sm:w-full max-sm:max-w-full max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none max-sm:border-0">
        <DialogHeader>
          <DialogTitle>Marks</DialogTitle>
          <DialogDescription>
            {trainee?.traineeName || "Trainee"}
            {trainee?.registrationNumber ? ` · ${trainee.registrationNumber}` : ""}
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex min-h-0 flex-1 flex-col"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <DialogBody>
            {error && (
              <p role="alert" className="rounded-[6px] border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700">
                {error}
              </p>
            )}
            <Field id="pe-marks" label={`Marks (0 to ${maxMarks})`} required error={fieldError}>
              {(p) => (
                <Input
                  id={p.id}
                  className="h-11"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={maxMarks}
                  step="0.01"
                  value={marks}
                  onChange={(e) => setMarks(e.target.value)}
                  invalid={p.invalid}
                  describedBy={p.describedBy}
                  autoFocus
                />
              )}
            </Field>
            <Field id="pe-remarks" label="Remarks">
              {(p) => (
                <>
                  <Textarea id={p.id} rows={4} maxLength={REMARKS_MAX} value={remarks} onChange={(e) => setRemarks(e.target.value)} describedBy={p.describedBy} />
                  <p className="text-right text-[12px] tabular-nums text-[#64748B]">
                    {remarks.length} / {REMARKS_MAX}
                  </p>
                </>
              )}
            </Field>
            <p className="text-[12px] text-[#64748B]">If the trainee submits again, their new upload replaces this one and the marks are removed, so it has to be marked again.</p>
          </DialogBody>
          <DialogFooter>
            {hasMarks && (
              <Button type="button" variant="outline" onClick={() => void clear()} isLoading={busy === "clear"} disabled={Boolean(busy)} className="sm:mr-auto">
                Clear marks
              </Button>
            )}
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={Boolean(busy)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={busy === "save"} disabled={Boolean(busy)}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
