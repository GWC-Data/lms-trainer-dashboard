"use client";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { DatePicker } from "@/components/ui/date-picker";
import { TimeInput } from "@/components/ui/time-input";
import { DropdownSelect } from "@/components/ui/Select";
import { Field, FormSection } from "@/components/forms/Field";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogBody, DialogFooter } from "@/components/ui/Dialog";
import { listAll, mutate } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { parseApiError } from "@/lib/apiErrors";
import { dateOnly } from "@/lib/dateOnly";

interface Values { batchId: string; sessionDate: string; startTime: string; endTime: string; topic: string; status: string }
type Errors = Partial<Record<keyof Values | "form", string>>;

const hhmm = (value: unknown) => (/^\d{1,2}:\d{2}/.test(String(value ?? "")) ? String(value).slice(0, 5).padStart(5, "0") : "");

/**
 * Create / edit a class session: POST /attendance/sessions {batchId, sessionDate YYYY-MM-DD, startTime HH:MM,
 * endTime? HH:MM, topic? 1-300} and PUT /attendance/sessions/:id {endTime, topic, status OPEN|CLOSED}.
 * Times are stored exactly as entered (no timezone conversion): the session belongs to a calendar day and a
 * wall-clock time at the institution.
 */
export default function SessionForm({ row, open, onClose }: { row: Row | null; open: boolean; onClose: () => void }) {
  const editing = Boolean(row);
  const [values, setValues] = useState<Values>({ batchId: "", sessionDate: "", startTime: "", endTime: "", topic: "", status: "OPEN" });
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const [batches, setBatches] = useState<Row[]>([]);
  const [loadingBatches, setLoadingBatches] = useState(false);
  const [optionsError, setOptionsError] = useState("");

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setValues(row
      ? { batchId: String(row.batchId ?? ""), sessionDate: dateOnly(row.sessionDate), startTime: hhmm(row.startTime), endTime: hhmm(row.endTime), topic: String(row.topic ?? ""), status: String(row.status ?? "OPEN") }
      : { batchId: "", sessionDate: "", startTime: "", endTime: "", topic: "", status: "OPEN" });
  }, [open, row]);

  useEffect(() => {
    if (!open || editing) return;
    let cancelled = false;
    setLoadingBatches(true);
    listAll("/batches")
      .then((rows) => { if (!cancelled) { setBatches(rows); setOptionsError(""); } })
      .catch((cause) => { if (!cancelled) setOptionsError(parseApiError(cause, "Unable to load your batches.").message); })
      .finally(() => { if (!cancelled) setLoadingBatches(false); });
    return () => { cancelled = true; };
  }, [open, editing]);

  const set = (key: keyof Values) => (value: string) => setValues((prev) => ({ ...prev, [key]: value }));

  const validate = (): Errors => {
    const next: Errors = {};
    if (!editing) {
      if (!values.batchId) next.batchId = "Choose a batch.";
      if (!values.sessionDate) next.sessionDate = "Choose the class date.";
      if (!values.startTime) next.startTime = "Choose a start time.";
    }
    if (values.endTime && values.startTime && values.endTime <= values.startTime) next.endTime = "The end time must be after the start time.";
    if (values.topic.length > 300) next.topic = "Keep the topic within 300 characters.";
    return next;
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    try {
      if (editing) {
        await mutate("put", `/attendance/sessions/${encodeURIComponent(String(row!.id))}`, {
          ...(values.endTime ? { endTime: values.endTime } : {}),
          ...(values.topic.trim() ? { topic: values.topic.trim() } : {}),
          status: values.status,
        });
        toast.success("Class session saved.");
      } else {
        await mutate("post", "/attendance/sessions", {
          batchId: values.batchId, sessionDate: values.sessionDate, startTime: values.startTime,
          ...(values.endTime ? { endTime: values.endTime } : {}),
          ...(values.topic.trim() ? { topic: values.topic.trim() } : {}),
        });
        toast.success("Class session created.");
      }
      onClose();
    } catch (cause) {
      const parsed = parseApiError(cause, "Unable to save this class session.");
      const mapped: Errors = {};
      for (const key of ["batchId", "sessionDate", "startTime", "endTime", "topic", "status"] as const) if (parsed.fieldErrors[key]) mapped[key] = parsed.fieldErrors[key];
      setErrors({ ...mapped, form: parsed.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next && !saving) onClose(); }}>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-[680px] p-0 flex flex-col">
        <form onSubmit={submit} noValidate className="flex flex-col flex-1 overflow-hidden">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit class session" : "Create class session"}</DialogTitle>
            <DialogDescription>{editing ? "Change the end time, topic or whether the session is open for attendance." : "Schedule a class, then take attendance for it."}</DialogDescription>
          </DialogHeader>

          <DialogBody className="space-y-5">
            {errors.form && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">{errors.form}</p>}
            {optionsError && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">{optionsError}</p>}

            <FormSection title="Class">
              {editing ? (
                <div className="space-y-1.5 sm:col-span-2"><p className="text-label text-muted-foreground">Batch</p><p className="text-control font-medium text-foreground">{String(row?.batchName ?? "—")}</p></div>
              ) : (
                <Field
                  id="s-batch"
                  label="Batch"
                  required
                  error={errors.batchId}
                  hint={!loadingBatches && !optionsError && batches.length === 0 ? "No batches are assigned to your trainer profile yet." : undefined}
                  className="sm:col-span-2"
                >
                  {(p) => (
                    <DropdownSelect
                      id={p.id}
                      describedBy={p.describedBy}
                      invalid={p.invalid}
                      disabled={loadingBatches || batches.length === 0}
                      value={values.batchId}
                      onValueChange={set("batchId")}
                      placeholder={loadingBatches ? "Loading batches..." : batches.length === 0 ? "No batches assigned" : "Select a batch"}
                      options={[
                        { value: "", label: loadingBatches ? "Loading batches..." : batches.length === 0 ? "No batches assigned" : "Select a batch" },
                        ...batches.map((batch) => ({ value: String(batch.id), label: `${String(batch.code)} · ${String(batch.name)}` })),
                      ]}
                    />
                  )}
                </Field>
              )}
              <Field id="s-topic" label="Topic" error={errors.topic} className="sm:col-span-2">
                {(p) => <Input id={p.id} aria-describedby={p.describedBy} aria-invalid={p.invalid} error={p.invalid} maxLength={300} value={values.topic} onChange={(e) => set("topic")(e.target.value)} placeholder="What will this class cover?" />}
              </Field>
            </FormSection>

            <FormSection title="Schedule">
              <Field id="s-date" label="Date" required={!editing} error={errors.sessionDate} className="sm:col-span-2">
                {(p) => editing ? <p className="text-control font-medium text-foreground">{values.sessionDate}</p> : <DatePicker id={p.id} describedBy={p.describedBy} invalid={p.invalid} value={values.sessionDate} onChange={set("sessionDate")} placeholder="Select the class date" />}
              </Field>
              <Field id="s-start" label="Start time" required={!editing} error={errors.startTime}>
                {(p) => editing ? <p className="text-control font-medium text-foreground tabular-nums">{values.startTime}</p> : <TimeInput id={p.id} describedBy={p.describedBy} invalid={p.invalid} label="Start time" value={values.startTime} onChange={set("startTime")} />}
              </Field>
              <Field id="s-end" label="End time" error={errors.endTime} hint="Optional">
                {(p) => <TimeInput id={p.id} describedBy={p.describedBy} invalid={p.invalid} label="End time" value={values.endTime} onChange={set("endTime")} />}
              </Field>
            </FormSection>

            {editing && (
              <FormSection title="Status">
                <Field id="s-status" label="Status" error={errors.status} hint="Attendance can only be taken while a session is open." className="sm:col-span-2">
                  {(p) => (
                    <DropdownSelect
                      id={p.id}
                      describedBy={p.describedBy}
                      invalid={p.invalid}
                      value={values.status}
                      onValueChange={set("status")}
                      options={[
                        { value: "OPEN", label: "Open" },
                        { value: "CLOSED", label: "Closed" },
                      ]}
                    />
                  )}
                </Field>
              </FormSection>
            )}
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
            <Button type="submit" isLoading={saving} disabled={saving}>{editing ? "Save changes" : "Create session"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
