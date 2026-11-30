"use client";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/textarea";
import { DatePicker } from "@/components/ui/date-picker";
import { DropdownSelect } from "@/components/ui/Select";
import { Field, FormSection } from "@/components/forms/Field";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogBody, DialogFooter } from "@/components/ui/Dialog";
import { listAll, mutate } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { parseApiError } from "@/lib/apiErrors";
import { dateOnly, endOfDayIso, startOfDayIso } from "@/lib/dateOnly";

export type AssessmentKind = "QUIZ" | "ASSIGNMENT";

interface FormValues {
  title: string; description: string; courseId: string; batchId: string;
  passingMarks: string; maxAttempts: string; durationMinutes: string;
  availableFrom: string; deadline: string; status: string;
}
type Errors = Partial<Record<keyof FormValues | "form", string>>;

// Backend field name -> form field name, so server validation lands beside the right input.
const SERVER_FIELD: Record<string, keyof FormValues> = {
  title: "title", description: "description", courseId: "courseId", batchId: "batchId", passingMarks: "passingMarks",
  maxAttempts: "maxAttempts", durationMinutes: "durationMinutes", scheduledStart: "availableFrom", scheduledEnd: "deadline", status: "status",
};

const todayYmd = () => dateOnly(new Date().toISOString());
const toInt = (value: string) => (/^\d+$/.test(value.trim()) ? Number(value.trim()) : NaN);

const emptyValues = (): FormValues => ({ title: "", description: "", courseId: "", batchId: "", passingMarks: "", maxAttempts: "1", durationMinutes: "", availableFrom: "", deadline: "", status: "DRAFT" });

const fromRow = (row: Row): FormValues => ({
  title: String(row.title ?? ""), description: String(row.description ?? ""),
  courseId: String(row.courseId ?? ""), batchId: String(row.batchId ?? ""),
  passingMarks: row.passingMarks == null ? "" : String(Number(row.passingMarks)),
  maxAttempts: String(row.maxAttempts ?? "1"), durationMinutes: row.durationMinutes == null ? "" : String(row.durationMinutes),
  availableFrom: dateOnly(row.scheduledStart), deadline: dateOnly(row.scheduledEnd), status: String(row.status ?? "DRAFT"),
});

/**
 * Create / edit a quiz or an assignment against POST /assessments and PUT /assessments/:id.
 * Rules mirrored from the backend schema and database constraints:
 *  - title 2-200, description <= 2000, maxAttempts 1-20, duration 1-1440, passing marks 0-100000
 *  - the batch must belong to the chosen course
 *  - scheduled end must be after scheduled start (database check)
 *  - total marks are not a field: they are the sum of the question marks, so passing marks cannot exceed it
 *    and are therefore set after questions exist (creating with passing marks > 0 violates the database check)
 *  - publishing needs at least one question (enforced by the server and reported here)
 */
export default function AssessmentForm({ kind, row, open, onClose }: { kind: AssessmentKind; row: Row | null; open: boolean; onClose: () => void }) {
  const editing = Boolean(row);
  const noun = kind === "QUIZ" ? "Quiz" : "Assignment";
  const [values, setValues] = useState<FormValues>(emptyValues);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const [courses, setCourses] = useState<Row[]>([]);
  const [batches, setBatches] = useState<Row[]>([]);
  const [loadingCourses, setLoadingCourses] = useState(false);
  const [loadingBatches, setLoadingBatches] = useState(false);
  const [optionsError, setOptionsError] = useState("");

  useEffect(() => {
    if (!open) return;
    setValues(row ? fromRow(row) : emptyValues());
    setErrors({});
  }, [open, row]);

  // Load assigned courses once when creating (cached for 60s via listAll/listCache)
  useEffect(() => {
    if (!open || editing) return;
    let cancelled = false;
    setLoadingCourses(true);
    setOptionsError("");
    listAll("/courses")
      .then((c) => {
        if (!cancelled) {
          setCourses(c);
          setOptionsError("");
        }
      })
      .catch((cause) => {
        if (!cancelled) setOptionsError(parseApiError(cause, "Unable to load courses.").message);
      })
      .finally(() => {
        if (!cancelled) setLoadingCourses(false);
      });
    return () => { cancelled = true; };
  }, [open, editing]);

  // Load batches only after a course is selected, scoped to that courseId
  useEffect(() => {
    if (!open || editing || !values.courseId) {
      setBatches([]);
      setLoadingBatches(false);
      return;
    }
    let cancelled = false;
    setLoadingBatches(true);
    listAll("/batches", { courseId: values.courseId })
      .then((b) => {
        if (!cancelled) {
          setBatches(b);
          setOptionsError("");
        }
      })
      .catch((cause) => {
        if (!cancelled) {
          setBatches([]);
          setOptionsError(parseApiError(cause, "Unable to load batches for the selected course.").message);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingBatches(false);
      });
    return () => { cancelled = true; };
  }, [open, editing, values.courseId]);

  const courseBatches = useMemo(() => batches.filter((batch) => String(batch.courseId) === values.courseId), [batches, values.courseId]);
  const set = (key: keyof FormValues) => (value: string) => setValues((prev) => ({ ...prev, [key]: value }));
  const totalMarks = Number(row?.totalMarks ?? 0);

  const validate = (): Errors => {
    const next: Errors = {};
    const title = values.title.trim();
    if (title.length < 2) next.title = "Enter a title of at least 2 characters.";
    else if (title.length > 200) next.title = "Keep the title within 200 characters.";
    if (values.description.length > 2000) next.description = "Keep the description within 2000 characters.";
    if (!editing) {
      if (!values.courseId) next.courseId = "Choose a course.";
      if (!values.batchId) next.batchId = values.courseId ? "Choose a batch." : "Choose a course first.";
    }
    const attempts = toInt(values.maxAttempts);
    if (!(attempts >= 1 && attempts <= 20)) next.maxAttempts = "Enter a whole number from 1 to 20.";
    if (values.durationMinutes.trim()) {
      const minutes = toInt(values.durationMinutes);
      if (!(minutes >= 1 && minutes <= 1440)) next.durationMinutes = "Enter whole minutes from 1 to 1440.";
    }
    if (editing && values.passingMarks.trim()) {
      const passing = Number(values.passingMarks);
      if (!Number.isFinite(passing) || passing < 0) next.passingMarks = "Passing marks cannot be negative.";
      else if (passing > totalMarks) next.passingMarks = `Passing marks cannot exceed the total marks (${totalMarks}).`;
    }
    if (values.availableFrom && values.deadline && values.deadline < values.availableFrom) next.deadline = "The deadline cannot be before the available-from date.";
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
      const schedule = {
        ...(values.availableFrom ? { scheduledStart: startOfDayIso(values.availableFrom) } : {}),
        ...(values.deadline ? { scheduledEnd: endOfDayIso(values.deadline) } : {}),
      };
      const shared = {
        title: values.title.trim(),
        ...(values.description.trim() ? { description: values.description.trim() } : {}),
        maxAttempts: Number(values.maxAttempts),
        ...(values.durationMinutes.trim() ? { durationMinutes: Number(values.durationMinutes) } : {}),
        ...schedule,
      };
      if (editing) {
        await mutate("put", `/assessments/${encodeURIComponent(String(row!.id))}`, {
          ...shared,
          ...(values.passingMarks.trim() ? { passingMarks: Number(values.passingMarks) } : {}),
          status: values.status,
        });
        toast.success(`${noun} saved.`);
      } else {
        await mutate("post", "/assessments", { ...shared, type: kind, courseId: values.courseId, batchId: values.batchId });
        toast.success(`${noun} created as a draft.`);
      }
      onClose();
    } catch (cause) {
      const parsed = parseApiError(cause, `Unable to save this ${noun.toLowerCase()}.`);
      const mapped: Errors = {};
      for (const [serverField, message] of Object.entries(parsed.fieldErrors)) {
        const formField = SERVER_FIELD[serverField];
        if (formField) mapped[formField] = message;
      }
      setErrors({ ...mapped, form: parsed.message });
    } finally {
      setSaving(false);
    }
  };

  const today = todayYmd();
  const publishHint = Number(row?.questionCount ?? 0) === 0 ? "Add at least one question before publishing." : "Published items are visible to trainees in the batch.";
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next && !saving) onClose(); }}>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-[760px] p-0 flex flex-col rounded-2xl border border-[#F3E3D9] bg-white shadow-[0_12px_40px_rgba(16,39,71,0.14)]">
        <form onSubmit={submit} noValidate className="flex flex-col flex-1 overflow-hidden">
          <DialogHeader className="px-6 py-5 border-b border-[#F3E3D9]/80 text-left">
            <DialogTitle className="text-[#102747]">{editing ? `Edit ${noun}` : `Create ${noun}`}</DialogTitle>
            <DialogDescription className="text-[#64748B]">
              {editing ? "Update the details trainees will see." : `New ${noun.toLowerCase()}s start as a draft. Trainees cannot see them until you publish.`}
            </DialogDescription>
          </DialogHeader>

          <DialogBody className="px-6 py-5 space-y-6 overflow-y-auto [&::-webkit-scrollbar]:hidden [scrollbar-width:none] [-ms-overflow-style:none]">
            {errors.form && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">{errors.form}</p>}
            {optionsError && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">{optionsError}</p>}

            <FormSection title="Basic information">
              <Field id="a-title" label="Title" required error={errors.title} className="sm:col-span-2">
                {(p) => <Input id={p.id} aria-describedby={p.describedBy} aria-invalid={p.invalid} error={p.invalid} maxLength={200} value={values.title} onChange={(e) => set("title")(e.target.value)} placeholder={kind === "QUIZ" ? "e.g. Module 1 quiz" : "e.g. Week 2 assignment"} className="h-10 rounded-xl border-[#F3E3D9] focus-visible:border-[#FF6500]" />}
              </Field>
              <Field id="a-desc" label={kind === "QUIZ" ? "Description" : "Instructions"} error={errors.description} hint={kind === "ASSIGNMENT" ? "Question-by-question instructions are added as questions after saving." : undefined} className="sm:col-span-2">
                {(p) => <Textarea id={p.id} aria-describedby={p.describedBy} aria-invalid={p.invalid} error={p.invalid} rows={3} maxLength={2000} value={values.description} onChange={(e) => set("description")(e.target.value)} className="rounded-xl border-[#F3E3D9] focus-visible:border-[#FF6500]" />}
              </Field>
            </FormSection>

            <FormSection title="Course and batch" description={editing ? "Course and batch cannot be changed after creation." : "The batch must belong to the course."}>
              {editing ? (
                <>
                  <div className="space-y-1.5"><p className="text-label text-muted-foreground">Course</p><p className="text-control font-medium text-foreground">{String(row?.courseName ?? "—")}</p></div>
                  <div className="space-y-1.5"><p className="text-label text-muted-foreground">Batch</p><p className="text-control font-medium text-foreground">{String(row?.batchName ?? "—")}</p></div>
                </>
              ) : (
                <>
                  <Field
                    id="a-course"
                    label="Course"
                    required
                    error={errors.courseId}
                    hint={!loadingCourses && !optionsError && courses.length === 0 ? "No courses are assigned to your trainer profile yet." : undefined}
                  >
                    {(p) => (
                      <DropdownSelect
                        id={p.id}
                        describedBy={p.describedBy}
                        invalid={p.invalid}
                        disabled={loadingCourses || courses.length === 0}
                        value={values.courseId}
                        onValueChange={(val) => setValues((prev) => ({ ...prev, courseId: val, batchId: "" }))}
                        placeholder={loadingCourses ? "Loading courses..." : courses.length === 0 ? "No courses assigned" : "Select a course"}
                        options={[
                          {
                            value: "",
                            label: loadingCourses ? "Loading courses..." : courses.length === 0 ? "No courses assigned" : "Select a course",
                          },
                          ...courses.map((course) => ({ value: String(course.id), label: String(course.name) })),
                        ]}
                      />
                    )}
                  </Field>
                  <Field
                    id="a-batch"
                    label="Batch"
                    required
                    error={errors.batchId}
                    hint={values.courseId && !loadingBatches && !optionsError && courseBatches.length === 0 ? "No batch of this course is assigned to you." : undefined}
                  >
                    {(p) => (
                      <DropdownSelect
                        id={p.id}
                        describedBy={p.describedBy}
                        invalid={p.invalid}
                        disabled={!values.courseId || loadingBatches || courseBatches.length === 0}
                        value={values.batchId}
                        onValueChange={set("batchId")}
                        placeholder={
                          !values.courseId
                            ? "Choose a course first"
                            : loadingBatches
                              ? "Loading batches..."
                              : courseBatches.length === 0
                                ? "No batches available"
                                : "Select a batch"
                        }
                        options={[
                          {
                            value: "",
                            label: !values.courseId
                              ? "Choose a course first"
                              : loadingBatches
                                ? "Loading batches..."
                                : courseBatches.length === 0
                                  ? "No batches available"
                                  : "Select a batch",
                          },
                          ...courseBatches.map((batch) => ({ value: String(batch.id), label: `${String(batch.code)} · ${String(batch.name)}` })),
                        ]}
                      />
                    )}
                  </Field>
                </>
              )}
            </FormSection>

            <FormSection title="Assessment configuration">
              <div className={kind === "QUIZ" ? "sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-4 items-start" : "sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4 items-start"}>
                {editing ? (
                  <Field id="a-pass" label="Passing marks" error={errors.passingMarks} hint={`Total marks: ${totalMarks} (sum of question marks).`}>
                    {(p) => <Input id={p.id} aria-describedby={p.describedBy} aria-invalid={p.invalid} error={p.invalid} inputMode="decimal" value={values.passingMarks} onChange={(e) => set("passingMarks")(e.target.value)} className="h-10 rounded-xl border-[#F3E3D9] focus-visible:border-[#FF6500]" />}
                  </Field>
                ) : (
                  <div className="space-y-1.5">
                    <p className="text-label text-[#102747]">Marks</p>
                    <p className="text-helper text-[#64748B] leading-relaxed">Total marks come from the questions you add. Set passing marks after adding them.</p>
                  </div>
                )}
                <Field id="a-attempts" label="Maximum attempts" required error={errors.maxAttempts} hint="1 to 20">
                  {(p) => <Input id={p.id} aria-describedby={p.describedBy} aria-invalid={p.invalid} error={p.invalid} inputMode="numeric" value={values.maxAttempts} onChange={(e) => set("maxAttempts")(e.target.value)} className="h-10 rounded-xl border-[#F3E3D9] focus-visible:border-[#FF6500]" />}
                </Field>
                {kind === "QUIZ" && (
                  <Field id="a-duration" label="Duration (minutes)" error={errors.durationMinutes} hint="Optional. Separate from availability dates.">
                    {(p) => <Input id={p.id} aria-describedby={p.describedBy} aria-invalid={p.invalid} error={p.invalid} inputMode="numeric" value={values.durationMinutes} onChange={(e) => set("durationMinutes")(e.target.value)} className="h-10 rounded-xl border-[#F3E3D9] focus-visible:border-[#FF6500]" />}
                  </Field>
                )}
              </div>
            </FormSection>

            <FormSection title="Availability" description="Trainees can start on the first day and submit through the whole deadline day.">
              <Field id="a-from" label="Available from" error={errors.availableFrom}>
                {(p) => <DatePicker id={p.id} describedBy={p.describedBy} invalid={p.invalid} value={values.availableFrom} onChange={(v) => setValues((prev) => ({ ...prev, availableFrom: v, deadline: prev.deadline && v && prev.deadline < v ? "" : prev.deadline }))} min={editing ? undefined : today} clearable={!editing} placeholder="Select a date" />}
              </Field>
              <Field id="a-deadline" label="Deadline" error={errors.deadline}>
                {(p) => <DatePicker id={p.id} describedBy={p.describedBy} invalid={p.invalid} value={values.deadline} onChange={set("deadline")} min={values.availableFrom || (editing ? undefined : today)} clearable={!editing} placeholder="Select a date" />}
              </Field>
            </FormSection>

            {editing && (
              <FormSection title="Status">
                <Field id="a-status" label="Status" error={errors.status} hint={publishHint}>
                  {(p) => (
                    <DropdownSelect
                      id={p.id}
                      describedBy={p.describedBy}
                      invalid={p.invalid}
                      value={values.status}
                      onValueChange={set("status")}
                      options={[
                        { value: "DRAFT", label: "Draft" },
                        { value: "PUBLISHED", label: "Published" },
                        { value: "CLOSED", label: "Closed" },
                      ]}
                    />
                  )}
                </Field>
              </FormSection>
            )}
          </DialogBody>

          <DialogFooter className="border-t border-[#F3E3D9]/80 bg-white px-6 py-4 flex items-center justify-end gap-3">
            <Button type="button" variant="outline" onClick={onClose} disabled={saving} className="h-10 rounded-xl border-[#F3E3D9] text-[#102747] hover:bg-[#FFF0E6]">Cancel</Button>
            <Button type="submit" isLoading={saving} disabled={saving} className="h-10 rounded-xl">{editing ? "Save changes" : `Create ${noun.toLowerCase()}`}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
