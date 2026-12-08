"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { CalendarPlus, Clock } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/label";
import { DatePicker } from "@/components/ui/date-picker";
import { TimeInput, formatTime12 } from "@/components/ui/time-input";
import { DropdownSelect } from "@/components/ui/Select";
import { Field } from "@/components/forms/Field";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/Dialog";
import { listAll, mutate } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { parseApiError } from "@/lib/apiErrors";
import { isBatchEligibleForNewContent } from "@/lib/batchStatus";
import { dateOnly, formatDateOnly } from "@/lib/dateOnly";
import { cn } from "@/lib/utils";
import styles from "./SessionForm.module.css";

interface Values {
  batchId: string;
  sessionDate: string;
  startTime: string;
  endTime: string;
  topic: string;
  status: string;
}
type Errors = Partial<Record<keyof Values | "form", string>>;

const hhmm = (value: unknown) =>
  /^\d{1,2}:\d{2}/.test(String(value ?? "")) ? String(value).slice(0, 5).padStart(5, "0") : "";

const toMinutes = (hhmmStr: string): number | null => {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmmStr);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
};

const formatDuration = (startHHMM: string, endHHMM: string): string | null => {
  const start = toMinutes(startHHMM);
  const end = toMinutes(endHHMM);
  if (start === null || end === null || end <= start) return null;
  const diff = end - start;
  const hrs = Math.floor(diff / 60);
  const mins = diff % 60;
  if (hrs > 0 && mins > 0) {
    return `${hrs} ${hrs === 1 ? "hr" : "hrs"} ${mins} ${mins === 1 ? "min" : "mins"}`;
  }
  if (hrs > 0) return `${hrs} ${hrs === 1 ? "hr" : "hrs"}`;
  return `${mins} ${mins === 1 ? "min" : "mins"}`;
};

/**
 * Create / edit a class session: POST /attendance/sessions {batchId, sessionDate YYYY-MM-DD, startTime HH:MM,
 * endTime? HH:MM, topic? 1-300} and PUT /attendance/sessions/:id {endTime, topic, status OPEN|CLOSED}.
 * Times are stored exactly as entered (no timezone conversion): the session belongs to a calendar day and a
 * wall-clock time at the institution.
 */
export default function SessionForm({
  row,
  open,
  onClose,
}: {
  row: Row | null;
  open: boolean;
  onClose: () => void;
}) {
  const editing = Boolean(row);
  const [values, setValues] = useState<Values>({
    batchId: "",
    sessionDate: "",
    startTime: "",
    endTime: "",
    topic: "",
    status: "OPEN",
  });
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const [batches, setBatches] = useState<Row[]>([]);
  const [loadingBatches, setLoadingBatches] = useState(false);
  const [optionsError, setOptionsError] = useState("");

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setValues(
      row
        ? {
            batchId: String(row.batchId ?? ""),
            sessionDate: dateOnly(row.sessionDate),
            startTime: hhmm(row.startTime),
            endTime: hhmm(row.endTime),
            topic: String(row.topic ?? ""),
            status: String(row.status ?? "OPEN"),
          }
        : {
            batchId: "",
            sessionDate: "",
            startTime: "",
            endTime: "",
            topic: "",
            status: "OPEN",
          }
    );
  }, [open, row]);

  useEffect(() => {
    if (!open || editing) return;
    let cancelled = false;
    setLoadingBatches(true);
    listAll("/batches")
      .then((rows) => {
        if (!cancelled) {
          setBatches(rows.filter(isBatchEligibleForNewContent));
          setOptionsError("");
        }
      })
      .catch((cause) => {
        if (!cancelled) {
          setOptionsError(parseApiError(cause, "Unable to load your batches.").message);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingBatches(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, editing]);

  const set = (key: keyof Values) => (value: string) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => {
      if (!prev[key] && !prev.form) return prev;
      const next = { ...prev };
      delete next[key];
      if (key === "startTime" || key === "endTime") delete next.endTime;
      delete next.form;
      return next;
    });
  };

  const validate = (): Errors => {
    const next: Errors = {};
    if (!editing) {
      if (!values.batchId) next.batchId = "Choose a batch.";
      if (!values.sessionDate) next.sessionDate = "Choose the class date.";
      if (!values.startTime) next.startTime = "Choose a start time.";
    }
    if (values.endTime && values.startTime && values.endTime <= values.startTime) {
      next.endTime = "The end time must be after the start time.";
    }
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
          batchId: values.batchId,
          sessionDate: values.sessionDate,
          startTime: values.startTime,
          ...(values.endTime ? { endTime: values.endTime } : {}),
          ...(values.topic.trim() ? { topic: values.topic.trim() } : {}),
        });
        toast.success("Class session created.");
      }
      onClose();
    } catch (cause) {
      const parsed = parseApiError(cause, "Unable to save this class session.");
      const mapped: Errors = {};
      for (const key of ["batchId", "sessionDate", "startTime", "endTime", "topic", "status"] as const) {
        if (parsed.fieldErrors[key]) mapped[key] = parsed.fieldErrors[key];
      }
      setErrors({ ...mapped, form: parsed.message });
    } finally {
      setSaving(false);
    }
  };

  const durationLabel = useMemo(
    () => formatDuration(values.startTime, values.endTime),
    [values.startTime, values.endTime]
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !saving) onClose();
      }}
    >
      <DialogContent
        className={cn(
          styles.dialogEnter,
          "flex max-h-[92dvh] w-[calc(100%-1rem)] max-w-[580px] flex-col overflow-hidden rounded-[10px] p-0 sm:max-h-[90dvh] sm:w-[calc(100%-2rem)]"
        )}
      >
        <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {/* Header */}
          <DialogHeader className="shrink-0 border-b border-[#E5E7EB] bg-white px-4 py-3.5 pr-12 sm:px-5 sm:py-4">
            <div className="flex items-start gap-2.5">
              <span
                aria-hidden="true"
                className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#FDF3F0] text-[#DE896A]"
              >
                <CalendarPlus className="h-[18px] w-[18px] stroke-[1.75]" />
              </span>
              <div className="min-w-0">
                <DialogTitle className="text-[18px] font-semibold leading-[24px] tracking-tight text-[#142B49]">
                  {editing ? "Edit class session" : "Create class session"}
                </DialogTitle>
                <DialogDescription className="mt-0.5 text-[12.5px] font-normal leading-4 text-[#64748B]">
                  {editing
                    ? "Change the end time, topic, or whether the session is open for attendance."
                    : "Schedule a class, then take attendance for it."}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {/* Body (scrolls only when viewport height constrains content) */}
          <DialogBody className="min-h-0 flex-1 space-y-3.5 px-4 py-3.5 sm:px-5 sm:py-4">
            {errors.form && (
              <p
                role="alert"
                className="rounded-[6px] border border-destructive/30 bg-destructive/5 px-3 py-2 text-[13px] text-destructive"
              >
                {errors.form}
              </p>
            )}
            {optionsError && (
              <p
                role="alert"
                className="rounded-[6px] border border-destructive/30 bg-destructive/5 px-3 py-2 text-[13px] text-destructive"
              >
                {optionsError}
              </p>
            )}

            {/* Section 1: Session details */}
            <fieldset className="space-y-3">
              <legend className="text-[15.5px] font-semibold leading-[20px] tracking-tight text-[#142B49]">
                Session details
              </legend>

              {editing ? (
                <div className="space-y-1.5">
                  <p className="text-[12.5px] font-medium leading-[18px] text-[#64748B]">Batch</p>
                  <p className="flex h-9 items-center truncate rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-[13px] font-normal text-[#142B49] max-sm:min-h-11">
                    {String(row?.batchName ?? "—")}
                  </p>
                </div>
              ) : (
                <Field
                  id="s-batch"
                  label="Batch"
                  required
                  error={errors.batchId}
                  hint={
                    !loadingBatches && !optionsError && batches.length === 0
                      ? "No batches are assigned to your trainer profile yet."
                      : undefined
                  }
                >
                  {(p) => (
                    <DropdownSelect
                      id={p.id}
                      describedBy={p.describedBy}
                      invalid={p.invalid}
                      disabled={loadingBatches || batches.length === 0}
                      value={values.batchId}
                      onValueChange={set("batchId")}
                      className="h-9 text-[13px] max-sm:min-h-11"
                      placeholder={
                        loadingBatches
                          ? "Loading batches..."
                          : batches.length === 0
                          ? "No batches assigned"
                          : "Select a batch"
                      }
                      options={[
                        {
                          value: "",
                          label: loadingBatches
                            ? "Loading batches..."
                            : batches.length === 0
                            ? "No batches assigned"
                            : "Select a batch",
                        },
                        ...batches.map((batch) => ({
                          value: String(batch.id),
                          label: String(batch.name),
                          description: batch.code ? String(batch.code) : undefined,
                        })),
                      ]}
                    />
                  )}
                </Field>
              )}

              <Field id="s-topic" label="Session topic" error={errors.topic}>
                {(p) => (
                  <Input
                    id={p.id}
                    aria-describedby={p.describedBy}
                    aria-invalid={p.invalid}
                    error={p.invalid}
                    maxLength={300}
                    value={values.topic}
                    onChange={(e) => set("topic")(e.target.value)}
                    placeholder="What will this class cover?"
                    className="h-9 text-[13px] max-sm:min-h-11"
                  />
                )}
              </Field>
            </fieldset>

            {/* Section 2: Schedule */}
            <div className="border-t border-[#F1F5F9]" />
            <fieldset className="space-y-3">
              <legend className="text-[15.5px] font-semibold leading-[20px] tracking-tight text-[#142B49]">
                Schedule
              </legend>

              <Field
                id="s-date"
                label="Session date"
                required={!editing}
                error={errors.sessionDate}
              >
                {(p) =>
                  editing ? (
                    <p className="flex h-9 items-center rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-[13px] font-normal text-[#142B49] tabular-nums max-sm:min-h-11">
                      {formatDateOnly(values.sessionDate) || values.sessionDate || "—"}
                    </p>
                  ) : (
                    <DatePicker
                      id={p.id}
                      describedBy={p.describedBy}
                      invalid={p.invalid}
                      value={values.sessionDate}
                      onChange={set("sessionDate")}
                      placeholder="Select the class date"
                    />
                  )
                }
              </Field>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field
                  id="s-start"
                  label="Start time"
                  required={!editing}
                  error={errors.startTime}
                >
                  {(p) =>
                    editing ? (
                      <p className="flex h-9 items-center rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-[13px] font-normal text-[#142B49] tabular-nums max-sm:min-h-11">
                        {formatTime12(values.startTime) || values.startTime || "—"}
                      </p>
                    ) : (
                      <TimeInput
                        id={p.id}
                        describedBy={p.describedBy}
                        invalid={p.invalid}
                        label="Start time"
                        value={values.startTime}
                        onChange={set("startTime")}
                      />
                    )
                  }
                </Field>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Label
                      htmlFor="s-end"
                      className="text-[12.5px] font-medium leading-[18px] text-[#142B49]"
                    >
                      End time
                    </Label>
                    <span className="text-[11.5px] font-normal text-[#64748B]">Optional</span>
                  </div>
                  <TimeInput
                    id="s-end"
                    describedBy={errors.endTime ? "s-end-error" : undefined}
                    invalid={Boolean(errors.endTime)}
                    label="End time"
                    clearable
                    value={values.endTime}
                    onChange={set("endTime")}
                  />
                  {errors.endTime && (
                    <p
                      id="s-end-error"
                      role="alert"
                      className="text-[12px] font-medium text-destructive"
                    >
                      {errors.endTime}
                    </p>
                  )}
                </div>
              </div>

              {durationLabel && (
                <p className="flex items-center gap-1.5 text-[12px] font-normal leading-4 text-[#64748B] tabular-nums">
                  <Clock className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" aria-hidden="true" />
                  <span>Session duration: {durationLabel}</span>
                </p>
              )}
            </fieldset>

            {/* Edit-only Session Status */}
            {editing && (
              <>
                <div className="border-t border-[#F1F5F9]" />
                <fieldset className="space-y-2.5">
                  <legend className="text-[15.5px] font-semibold leading-[20px] tracking-tight text-[#142B49]">
                    Session status
                  </legend>
                  <Field
                    id="s-status"
                    label="Status"
                    error={errors.status}
                    hint="Attendance can only be taken while a session is open."
                  >
                    {(p) => (
                      <DropdownSelect
                        id={p.id}
                        describedBy={p.describedBy}
                        invalid={p.invalid}
                        value={values.status}
                        onValueChange={set("status")}
                        className="h-9 text-[13px] max-sm:min-h-11"
                        options={[
                          { value: "OPEN", label: "Open" },
                          { value: "CLOSED", label: "Closed" },
                        ]}
                      />
                    )}
                  </Field>
                </fieldset>
              </>
            )}
          </DialogBody>

          {/* Footer */}
          <DialogFooter className="shrink-0 border-t border-[#E5E7EB] bg-white px-4 py-3 sm:px-5 sm:py-3.5">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={saving}
              className="h-9 px-4 text-[13px] font-medium max-sm:min-h-11"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              isLoading={saving}
              disabled={saving}
              className="h-9 px-4 text-[13px] font-medium max-sm:min-h-11"
            >
              {editing ? "Save changes" : "Create session"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
