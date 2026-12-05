"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ClipboardList, Lock } from "lucide-react";
import { toast } from "sonner";
import { Field } from "@/components/forms/Field";
import { StatusBadge } from "@/components/data/StatusBadge";
import { Button } from "@/components/ui/Button";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import { DropdownSelect } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { mutate } from "@/features/workspace/api";
import { formatMarks } from "@/features/workspace/questionUtils";
import type { Row } from "@/features/workspace/resources";
import { parseApiError } from "@/lib/apiErrors";
import { dateOnly, endOfDayIso, startOfDayIso } from "@/lib/dateOnly";
import assessmentsStyles from "./Assessments.module.css";

interface EditQuizValues {
  title: string;
  description: string;
  passingMarks: string;
  maxAttempts: string;
  durationMinutes: string;
  availableFrom: string;
  deadline: string;
  status: string;
}

type EditQuizErrors = Partial<Record<keyof EditQuizValues | "form", string>>;

const SERVER_FIELD: Record<string, keyof EditQuizValues> = {
  title: "title",
  description: "description",
  passingMarks: "passingMarks",
  maxAttempts: "maxAttempts",
  durationMinutes: "durationMinutes",
  scheduledStart: "availableFrom",
  scheduledEnd: "deadline",
  status: "status",
};

const toInt = (value: string) => (/^\d+$/.test(value.trim()) ? Number(value.trim()) : NaN);

const fromRow = (row: Row): EditQuizValues => ({
  title: String(row.title ?? ""),
  description: String(row.description ?? ""),
  passingMarks: row.passingMarks == null ? "" : formatMarks(row.passingMarks),
  maxAttempts: String(row.maxAttempts ?? "1"),
  durationMinutes: row.durationMinutes == null ? "" : String(row.durationMinutes),
  availableFrom: dateOnly(row.scheduledStart),
  deadline: dateOnly(row.scheduledEnd),
  status: String(row.status ?? "DRAFT"),
});

export function EditQuizDialog({
  row,
  open,
  onClose,
}: {
  row: Row;
  open: boolean;
  onClose: () => void;
}) {
  const [values, setValues] = useState<EditQuizValues>(() => fromRow(row));
  const [errors, setErrors] = useState<EditQuizErrors>({});
  const [saving, setSaving] = useState(false);
  const submittingRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    setValues(fromRow(row));
    setErrors({});
    setSaving(false);
    submittingRef.current = false;
  }, [open, row]);

  const totalMarks = Number(row.totalMarks ?? 0);
  const questionCount = Number(row.questionCount ?? 0);
  const hasQuestions = questionCount > 0;
  const canPublish = hasQuestions || row.status === "PUBLISHED";
  const courseName = String(row.courseName ?? "").trim() || "Assigned course";
  const batchName = String(row.batchName ?? "").trim() || "Assigned batch";

  const setField = (key: keyof EditQuizValues) => (value: string) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined, form: undefined }));
  };

  const validate = (): EditQuizErrors => {
    const next: EditQuizErrors = {};
    const title = values.title.trim();
    if (title.length < 2) next.title = "Enter a title of at least 2 characters.";
    else if (title.length > 200) next.title = "Keep the title within 200 characters.";
    if (values.description.length > 2000) {
      next.description = "Keep the description within 2000 characters.";
    }

    if (values.passingMarks.trim()) {
      const passing = Number(values.passingMarks);
      if (!Number.isFinite(passing) || passing < 0) {
        next.passingMarks = "Passing marks cannot be negative.";
      } else if (passing > totalMarks) {
        next.passingMarks = `Cannot exceed total marks (${formatMarks(totalMarks)}).`;
      }
    }

    const attempts = toInt(values.maxAttempts);
    if (!(attempts >= 1 && attempts <= 20)) {
      next.maxAttempts = "Enter a whole number from 1 to 20.";
    }

    if (values.durationMinutes.trim()) {
      const minutes = toInt(values.durationMinutes);
      if (!(minutes >= 1 && minutes <= 1440)) {
        next.durationMinutes = "Enter whole minutes from 1 to 1440.";
      }
    }

    if (values.availableFrom && values.deadline && values.deadline < values.availableFrom) {
      next.deadline = "Deadline cannot be before Available from.";
    }

    if (values.status === "PUBLISHED" && !hasQuestions && row.status !== "PUBLISHED") {
      next.status = "Add at least one question before publishing.";
    }

    return next;
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submittingRef.current || saving) return;

    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    submittingRef.current = true;
    setSaving(true);
    try {
      const schedule = {
        ...(values.availableFrom ? { scheduledStart: startOfDayIso(values.availableFrom) } : {}),
        ...(values.deadline ? { scheduledEnd: endOfDayIso(values.deadline) } : {}),
      };

      await mutate("put", `/assessments/${encodeURIComponent(String(row.id))}`, {
        title: values.title.trim(),
        ...(values.description.trim() ? { description: values.description.trim() } : {}),
        maxAttempts: Number(values.maxAttempts),
        ...(values.durationMinutes.trim()
          ? { durationMinutes: Number(values.durationMinutes) }
          : {}),
        ...schedule,
        ...(values.passingMarks.trim() ? { passingMarks: Number(values.passingMarks) } : {}),
        status: values.status,
      });

      toast.success("Quiz saved.");
      onClose();
    } catch (cause) {
      const parsed = parseApiError(cause, "Unable to save this quiz.");
      const mapped: EditQuizErrors = {};
      for (const [serverField, message] of Object.entries(parsed.fieldErrors)) {
        const formField = SERVER_FIELD[serverField];
        if (formField) mapped[formField] = message;
      }
      setErrors({ ...mapped, form: parsed.message });
    } finally {
      submittingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next && !saving) onClose(); }}>
      <DialogContent
        className={`${assessmentsStyles.wizardEnter} flex max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-[780px] flex-col overflow-hidden rounded-[8px] bg-white p-0 sm:w-[calc(100%-2rem)]`}
      >
        <form onSubmit={handleSubmit} noValidate className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {/* Compact Header */}
          <DialogHeader className="shrink-0 border-b border-[#E5E7EB] bg-white px-5 py-3.5 pr-12">
            <div className="flex items-center gap-3">
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-[#FDF3F0] text-[#DE896A]"
                aria-hidden="true"
              >
                <ClipboardList className="h-[18px] w-[18px]" />
              </span>
              <div className="flex min-w-0 flex-wrap items-center gap-2.5">
                <DialogTitle className="text-[18px] font-semibold leading-[24px] text-[#102747]">
                  Edit quiz
                </DialogTitle>
                <StatusBadge status={row.status} showDot />
              </div>
            </div>
          </DialogHeader>

          {/* Single Scrollable Body */}
          <DialogBody className="min-h-0 flex-1 space-y-3.5 overflow-y-auto px-5 py-4">
            {errors.form && (
              <p
                role="alert"
                className="rounded-[8px] border border-red-200 bg-red-50 px-3.5 py-2 text-[13px] text-red-700"
              >
                {errors.form}
              </p>
            )}

            {/* Compact Read-Only Course & Batch Strip */}
            <Tooltip>
              <TooltipTrigger asChild>
                <div
                  tabIndex={0}
                  className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-[8px] border border-[#E5E7EB] bg-[#FDF3F0] px-3 py-2 text-[12.5px] text-[#475569] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]/35"
                >
                  <Lock className="h-3.5 w-3.5 shrink-0 text-[#64748B]" aria-hidden="true" />
                  <span className="min-w-0 break-words font-medium text-[#102747]">
                    {courseName}
                  </span>
                  <span aria-hidden="true" className="text-[#CBD5E1]">
                    ·
                  </span>
                  <span className="min-w-0 break-words text-[#475569]">{batchName}</span>
                  <span className="text-[11.5px] text-[#64748B] sm:ml-auto">
                    Locked after creation
                  </span>
                </div>
              </TooltipTrigger>
              <TooltipContent side="bottom">
                {`${courseName} · ${batchName} — Course and batch cannot be changed after creation.`}
              </TooltipContent>
            </Tooltip>

            {/* Quiz Details */}
            <section className="space-y-3" aria-label="Quiz details">
              <Field id="eq-title" label="Quiz title" required error={errors.title}>
                {(p) => (
                  <Input
                    id={p.id}
                    aria-describedby={p.describedBy}
                    aria-invalid={p.invalid}
                    error={p.invalid}
                    maxLength={200}
                    value={values.title}
                    onChange={(e) => setField("title")(e.target.value)}
                    placeholder="e.g. Module 1 quiz"
                    className="h-9 max-sm:min-h-11 rounded-[8px] text-[13px] max-sm:text-base"
                  />
                )}
              </Field>

              <Field id="eq-desc" label="Description" error={errors.description}>
                {(p) => (
                  <Textarea
                    id={p.id}
                    aria-describedby={p.describedBy}
                    aria-invalid={p.invalid}
                    error={p.invalid}
                    rows={2}
                    maxLength={2000}
                    value={values.description}
                    onChange={(e) => setField("description")(e.target.value)}
                    placeholder="Optional instructions or summary for trainees"
                    className="h-[64px] min-h-[64px] resize-y rounded-[8px] text-[13px] leading-[19px] max-sm:text-base"
                  />
                )}
              </Field>
            </section>

            {/* Assessment Settings */}
            <section
              aria-labelledby="eq-settings-heading"
              className="space-y-2.5 border-t border-[#F1F5F9] pt-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3
                  id="eq-settings-heading"
                  className="text-[15px] font-semibold leading-[20px] text-[#102747]"
                >
                  Assessment settings
                </h3>
                <span className="rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-2 py-0.5 text-[12px] font-medium text-[#475569] tabular-nums">
                  Total marks: {formatMarks(totalMarks)}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                <Field
                  id="eq-passing"
                  label="Passing marks"
                  error={errors.passingMarks}
                  hint={`0 to ${formatMarks(totalMarks)}`}
                >
                  {(p) => (
                    <Input
                      id={p.id}
                      aria-describedby={p.describedBy}
                      aria-invalid={p.invalid}
                      error={p.invalid}
                      inputMode="decimal"
                      value={values.passingMarks}
                      onChange={(e) => setField("passingMarks")(e.target.value)}
                      placeholder="0"
                      className="h-9 max-sm:min-h-11 rounded-[8px] text-[13px] tabular-nums max-sm:text-base"
                    />
                  )}
                </Field>

                <Field
                  id="eq-attempts"
                  label="Maximum attempts"
                  required
                  error={errors.maxAttempts}
                  hint="1 to 20"
                >
                  {(p) => (
                    <Input
                      id={p.id}
                      aria-describedby={p.describedBy}
                      aria-invalid={p.invalid}
                      error={p.invalid}
                      inputMode="numeric"
                      value={values.maxAttempts}
                      onChange={(e) => setField("maxAttempts")(e.target.value)}
                      className="h-9 max-sm:min-h-11 rounded-[8px] text-[13px] tabular-nums max-sm:text-base"
                    />
                  )}
                </Field>

                <Field
                  id="eq-duration"
                  label="Duration (minutes)"
                  error={errors.durationMinutes}
                  hint="Optional · 1–1440"
                >
                  {(p) => (
                    <Input
                      id={p.id}
                      aria-describedby={p.describedBy}
                      aria-invalid={p.invalid}
                      error={p.invalid}
                      inputMode="numeric"
                      value={values.durationMinutes}
                      onChange={(e) => setField("durationMinutes")(e.target.value)}
                      placeholder="No time limit"
                      className="h-9 max-sm:min-h-11 rounded-[8px] text-[13px] tabular-nums max-sm:text-base"
                    />
                  )}
                </Field>
              </div>
            </section>

            {/* Availability */}
            <section
              aria-labelledby="eq-availability-heading"
              className="space-y-2.5 border-t border-[#F1F5F9] pt-3"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3
                  id="eq-availability-heading"
                  className="text-[15px] font-semibold leading-[20px] text-[#102747]"
                >
                  Availability
                </h3>
                <span className="text-[12px] text-[#64748B]">
                  Inclusive start date through end of deadline day
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <Field id="eq-from" label="Available from" error={errors.availableFrom}>
                  {(p) => (
                    <DatePicker
                      id={p.id}
                      describedBy={p.describedBy}
                      invalid={p.invalid}
                      value={values.availableFrom}
                      onChange={(v) => {
                        setValues((prev) => ({
                          ...prev,
                          availableFrom: v,
                          deadline: prev.deadline && v && prev.deadline < v ? "" : prev.deadline,
                        }));
                        setErrors((prev) => ({
                          ...prev,
                          availableFrom: undefined,
                          deadline: undefined,
                          form: undefined,
                        }));
                      }}
                      clearable={false}
                      placeholder="Select a date"
                    />
                  )}
                </Field>

                <Field id="eq-deadline" label="Deadline" error={errors.deadline}>
                  {(p) => (
                    <DatePicker
                      id={p.id}
                      describedBy={p.describedBy}
                      invalid={p.invalid}
                      value={values.deadline}
                      onChange={setField("deadline")}
                      min={values.availableFrom || undefined}
                      clearable={false}
                      placeholder="Select a date"
                    />
                  )}
                </Field>
              </div>
            </section>

            {/* Compact Horizontal Publishing Status Row */}
            <section
              aria-labelledby="eq-publishing-label"
              className="flex flex-col gap-2.5 rounded-[8px] border border-[#E5E7EB] bg-[#FDF3F0]/75 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <label
                  id="eq-publishing-label"
                  htmlFor="eq-status"
                  className="block text-[12.5px] font-medium leading-[18px] text-[#102747]"
                >
                  Publishing status
                </label>
                <p className="mt-0.5 text-[12px] leading-[16px] text-[#64748B]">
                  {!hasQuestions && row.status !== "PUBLISHED"
                    ? "Add at least one question before publishing."
                    : "Published quizzes are visible to trainees in the batch."}
                </p>
                {errors.status && (
                  <p role="alert" className="mt-1 text-[12px] font-medium text-destructive">
                    {errors.status}
                  </p>
                )}
              </div>

              <div className="w-full shrink-0 sm:w-[176px]">
                <DropdownSelect
                  id="eq-status"
                  aria-label="Publishing status"
                  invalid={Boolean(errors.status)}
                  value={values.status}
                  onValueChange={setField("status")}
                  className="h-9 max-sm:min-h-11 rounded-[8px] bg-white text-[13px] max-sm:text-base"
                  options={[
                    { value: "DRAFT", label: "Draft" },
                    {
                      value: "PUBLISHED",
                      label: "Published",
                      disabled: !canPublish,
                      description: !canPublish ? "Add questions first" : undefined,
                    },
                    { value: "CLOSED", label: "Closed" },
                  ]}
                />
              </div>
            </section>
          </DialogBody>

          {/* Fixed Right-Aligned Footer */}
          <DialogFooter className="shrink-0 border-t border-[#E5E7EB] bg-white px-5 py-3.5 sm:flex-row sm:justify-end sm:gap-2.5">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={saving}
              className="h-9 max-sm:min-h-11 rounded-[8px] px-4 text-[13px] font-medium"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              isLoading={saving}
              disabled={saving}
              className="h-9 max-sm:min-h-11 rounded-[8px] px-4 text-[13px] font-medium"
            >
              Save changes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
