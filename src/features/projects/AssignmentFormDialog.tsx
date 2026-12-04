"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/Dialog";
import { Field } from "@/components/forms/Field";
import { Input } from "@/components/ui/Input";
import { MultiSelect } from "@/components/ui/MultiSelect";
import { DropdownSelect } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/textarea";
import { TimeInput } from "@/components/ui/time-input";
import { listAll } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { apiErrorMessage, parseApiError } from "@/lib/apiErrors";
import { APP_TIME_ZONE, dateOnly } from "@/lib/dateOnly";
import { emitDataChanged } from "@/lib/dataEvents";
import {
  createProjectAssignment,
  updateProjectAssignment,
  type ProjectAssignment,
  type ProjectAssignmentDetail,
} from "@/services/api/projectsApi";

const TITLE_MAX = 200;
const DESCRIPTION_MAX = 10000;

const timeInZone = new Intl.DateTimeFormat("en-GB", { timeZone: APP_TIME_ZONE, hour: "2-digit", minute: "2-digit", hour12: false });

/** The deadline as Asia/Kolkata wall-clock parts, which is how the API reads and writes it. */
const splitDeadline = (iso: string): { date: string; time: string } => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { date: "", time: "" };
  return { date: dateOnly(d), time: timeInZone.format(d).replace(/^24:/, "00:") };
};

const deadlineIsFuture = (date: string, time: string): boolean => new Date(`${date}T${time}:00+05:30`).getTime() > Date.now();

/**
 * Assign a project (or edit one). Title, plain-text use case, an Asia/Kolkata deadline, then Course -> Batches from the
 * trainer's own batches. On edit the course is fixed: batches can be added, and removing one that already has
 * submissions is refused by the server (its message is shown here).
 */
export function AssignmentFormDialog({
  open,
  onOpenChange,
  assignment,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  assignment?: ProjectAssignment | ProjectAssignmentDetail | null;
  onSaved: (saved: ProjectAssignmentDetail) => void;
}) {
  const editing = Boolean(assignment);
  const [batches, setBatches] = useState<Row[]>([]);
  const [batchesState, setBatchesState] = useState<"loading" | "error" | "ready">("loading");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [courseId, setCourseId] = useState("");
  const [batchIds, setBatchIds] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  // Reset from the record each time the dialog opens.
  useEffect(() => {
    if (!open) return;
    const split = assignment ? splitDeadline(assignment.deadline) : { date: "", time: "" };
    setTitle(assignment?.title ?? "");
    setDescription(assignment?.description ?? "");
    setDate(split.date);
    setTime(split.time);
    setCourseId(assignment?.courseId ?? "");
    setBatchIds(assignment?.batches.map((b) => b.id) ?? []);
    setErrors({});
    setFormError("");
  }, [open, assignment]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setBatchesState("loading");
    listAll("/batches")
      .then((list) => {
        if (cancelled) return;
        setBatches(list);
        setBatchesState("ready");
      })
      .catch(() => {
        if (!cancelled) setBatchesState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const courses = useMemo(
    () =>
      Array.from(new Map(batches.map((b) => [String(b.courseId ?? ""), String(b.courseName ?? "Course")])))
        .map(([value, label]) => ({ value, label }))
        .filter((c) => c.value)
        .sort((x, y) => x.label.localeCompare(y.label)),
    [batches]
  );
  // Keep the assignment's own course selectable even if none of the trainer's current batches is in it.
  const courseOptions = useMemo(
    () =>
      assignment && !courses.some((c) => c.value === assignment.courseId)
        ? [...courses, { value: assignment.courseId, label: assignment.courseName ?? "Course" }]
        : courses,
    [courses, assignment]
  );
  const batchOptions = useMemo(
    () =>
      batches
        .filter((b) => String(b.courseId) === courseId)
        .map((b) => ({ value: String(b.id), label: String(b.name ?? b.batchName ?? "Batch"), description: String(b.institutionName ?? "") || undefined }))
        .sort((x, y) => x.label.localeCompare(y.label)),
    [batches, courseId]
  );

  const validate = (): Record<string, string> => {
    const next: Record<string, string> = {};
    if (title.trim().length < 2) next.title = "Enter a project name (at least 2 characters).";
    if (!description.trim()) next.description = "Describe the use case or details.";
    if (!date || !time) next.deadline = "Choose a deadline date and time.";
    else if (!deadlineIsFuture(date, time)) next.deadline = "The deadline must be in the future.";
    if (!courseId) next.courseId = "Choose a course.";
    if (batchIds.length === 0) next.batchIds = "Choose at least one batch.";
    return next;
  };

  const submit = async () => {
    if (saving) return;
    const found = validate();
    setErrors(found);
    setFormError("");
    if (Object.keys(found).length) return;
    setSaving(true);
    const input = { title: title.trim(), description: description.trim(), deadline: `${date}T${time}`, batchIds };
    try {
      const saved = assignment ? await updateProjectAssignment(assignment.id, input) : await createProjectAssignment(input);
      emitDataChanged("/project-assignments");
      toast.success(assignment ? "Project updated." : "Project assigned.");
      onSaved(saved);
      onOpenChange(false);
    } catch (cause) {
      const parsed = parseApiError(cause);
      setErrors(parsed.fieldErrors);
      setFormError(apiErrorMessage(cause, "The project could not be saved."));
    } finally {
      setSaving(false);
    }
  };

  const minDate = dateOnly(new Date());

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!saving) onOpenChange(next); }}>
      <DialogContent className="max-w-[640px]">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit project" : "Assign project"}</DialogTitle>
          <DialogDescription>
            {editing ? "Update the details or add batches." : "Every trainee in the chosen batches will see this project and can submit to it."}
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex min-h-0 flex-1 flex-col"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <DialogBody>
            {formError && (
              <p role="alert" className="rounded-[6px] border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700">
                {formError}
              </p>
            )}
            <Field id="pa-title" label="Project name" required error={errors.title}>
              {(p) => (
                <Input id={p.id} value={title} maxLength={TITLE_MAX} onChange={(e) => setTitle(e.target.value)} invalid={p.invalid} describedBy={p.describedBy} placeholder="e.g. Capstone: Sales dashboard" />
              )}
            </Field>
            <Field id="pa-description" label="Use case / details" required error={errors.description}>
              {(p) => (
                <>
                  <Textarea
                    id={p.id}
                    rows={7}
                    value={description}
                    maxLength={DESCRIPTION_MAX}
                    onChange={(e) => setDescription(e.target.value)}
                    invalid={p.invalid}
                    describedBy={p.describedBy}
                    placeholder="Describe the problem, what to build and what to submit. Plain text; line breaks are kept."
                  />
                  <p className="text-right text-[12px] tabular-nums text-[#64748B]" aria-live="polite">
                    {description.length.toLocaleString()} / {DESCRIPTION_MAX.toLocaleString()}
                  </p>
                </>
              )}
            </Field>
            <Field id="pa-deadline-date" label="Deadline (IST)" required error={errors.deadline}>
              {(p) => (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <DatePicker id={p.id} value={date} onChange={setDate} min={minDate} invalid={p.invalid} describedBy={p.describedBy} placeholder="Select a date" />
                  <TimeInput label="Deadline time" value={time} onChange={setTime} invalid={p.invalid} describedBy={p.describedBy} />
                </div>
              )}
            </Field>
            <Field id="pa-course" label="Course" required error={errors.courseId} hint={editing ? "The course cannot be changed after the project is assigned." : undefined}>
              {(p) => (
                <DropdownSelect
                  id={p.id}
                  aria-label="Course"
                  value={courseId}
                  disabled={editing || batchesState !== "ready"}
                  onValueChange={(v) => {
                    setCourseId(v);
                    setBatchIds([]);
                  }}
                  placeholder={batchesState === "loading" ? "Loading courses…" : batchesState === "error" ? "Unable to load courses" : "Select a course"}
                  options={courseOptions}
                />
              )}
            </Field>
            <Field id="pa-batches" label="Batches" required error={errors.batchIds} hint="Only your assigned batches of the chosen course are listed.">
              {(p) => (
                <MultiSelect
                  id={p.id}
                  values={batchIds}
                  options={batchOptions}
                  onChange={setBatchIds}
                  disabled={!courseId}
                  invalid={p.invalid}
                  describedBy={p.describedBy}
                  placeholder={courseId ? "Select batches" : "Choose a course first"}
                  searchPlaceholder="Search batches"
                  emptyText="No batches of this course are assigned to you."
                />
              )}
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" isLoading={saving} disabled={saving}>
              {editing ? "Save changes" : "Assign project"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
