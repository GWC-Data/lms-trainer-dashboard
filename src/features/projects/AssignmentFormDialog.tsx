"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, X } from "lucide-react";
import { toast } from "sonner";
import { Field } from "@/components/forms/Field";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import { MultiSelect } from "@/components/ui/MultiSelect";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import { Textarea } from "@/components/ui/textarea";
import { TimeInput } from "@/components/ui/time-input";
import { listAll } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { apiErrorMessage, parseApiError } from "@/lib/apiErrors";
import { resolveBatchStatus } from "@/lib/batchStatus";
import { emitDataChanged } from "@/lib/dataEvents";
import { APP_TIME_ZONE, dateOnly } from "@/lib/dateOnly";
import {
  createProjectAssignment,
  deadlineBadge,
  updateProjectAssignment,
  type ProjectAssignment,
  type ProjectAssignmentDetail,
} from "@/services/api/projectsApi";

const TITLE_MAX = 200;
const TITLE_COUNTER_FROM = 150;
const DESCRIPTION_MAX = 10000;
const DEFAULT_TIME = "23:59";
const MAX_MARKS_LIMIT = 99999.99;
const DESCRIPTION_MIN_ROWS = 10;
const DESCRIPTION_MAX_ROWS = 18;

const timeInZone = new Intl.DateTimeFormat("en-GB", { timeZone: APP_TIME_ZONE, hour: "2-digit", minute: "2-digit", hour12: false });
const longDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: APP_TIME_ZONE });

/** The deadline as Asia/Kolkata wall-clock parts, which is how the API reads and writes it. */
const splitDeadline = (iso: string): { date: string; time: string } => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { date: "", time: "" };
  return { date: dateOnly(d), time: timeInZone.format(d).replace(/^24:/, "00:") };
};

const deadlineInstant = (date: string, time: string): number => new Date(`${date}T${time}:00+05:30`).getTime();

const formatBatchDate = (value: unknown): string => {
  const ymd = dateOnly(value);
  if (!ymd) return "";
  const [y, m, d] = ymd.split("-").map(Number);
  return longDate.format(new Date(Date.UTC(y, m - 1, d, 12)));
};

const STATUS_LABEL: Record<string, string> = { ACTIVE: "Active", PLANNED: "Planned", ENDED: "Ended", COMPLETED: "Completed", CANCELLED: "Cancelled" };
/** Only batches that are running or upcoming can receive a NEW project (same rule as the server). */
const isEligible = (row: Row): boolean => {
  const status = resolveBatchStatus(row);
  return status === "ACTIVE" || status === "PLANNED";
};
const batchStart = (row: Row) => row.startDate ?? row.start_date;
const batchEnd = (row: Row) => row.endDate ?? row.end_date;
const batchName = (row: Row) => String(row.name ?? row.batchName ?? "Batch");

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4 rounded-[8px] border border-[#E5E7EB] bg-white p-4 sm:p-5">
      <h3 className="text-[13px] font-semibold uppercase tracking-[0.02em] text-[#64748B]">{title}</h3>
      {children}
    </section>
  );
}

/**
 * Assign a project (or edit one). Left: name and plain-text use case. Right: Institution -> Course -> Batches and the
 * Asia/Kolkata deadline. Only ACTIVE / upcoming batches can be added (the server enforces it too); on edit, batches already
 * on the assignment that have since ended stay visible as chips. Validation messages appear as fields are touched.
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
  const [institutionId, setInstitutionId] = useState("");
  const [courseId, setCourseId] = useState("");
  const [batchIds, setBatchIds] = useState<string[]>([]);
  const [maxMarks, setMaxMarks] = useState("");
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const initial = useRef("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const touch = (key: string) => setTouched((t) => (t[key] ? t : { ...t, [key]: true }));
  const snapshot = (parts: unknown[]) => JSON.stringify(parts);

  // Reset from the record each time the dialog opens.
  useEffect(() => {
    if (!open) return;
    const split = assignment ? splitDeadline(assignment.deadline) : { date: "", time: "" };
    const ids = assignment?.batches.map((b) => b.id) ?? [];
    setTitle(assignment?.title ?? "");
    setDescription(assignment?.description ?? "");
    setDate(split.date);
    setTime(split.time);
    setCourseId(assignment?.courseId ?? "");
    setInstitutionId("");
    setBatchIds(ids);
    const marks = assignment && assignment.maxMarks != null ? String(assignment.maxMarks) : "";
    setMaxMarks(marks);
    setTouched({});
    setServerErrors({});
    setFormError("");
    setDiscardOpen(false);
    initial.current = snapshot([assignment?.title ?? "", assignment?.description ?? "", split.date, split.time, assignment?.courseId ?? "", [...ids].sort(), marks]);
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

  const byId = useMemo(() => new Map(batches.map((b) => [String(b.id), b])), [batches]);

  // Institutions / courses come from the trainer's own batches (any status, so an empty course can explain itself).
  const institutions = useMemo(
    () =>
      Array.from(new Map(batches.map((b) => [String(b.institutionId ?? ""), String(b.institutionName ?? "Institution")])))
        .map(([value, label]) => ({ value, label }))
        .filter((i) => i.value)
        .sort((x, y) => x.label.localeCompare(y.label)),
    [batches]
  );
  const courses = useMemo(
    () =>
      Array.from(new Map(batches.filter((b) => String(b.institutionId) === institutionId).map((b) => [String(b.courseId ?? ""), String(b.courseName ?? "Course")])))
        .map(([value, label]) => ({ value, label }))
        .filter((c) => c.value)
        .sort((x, y) => x.label.localeCompare(y.label)),
    [batches, institutionId]
  );

  // Editing: the institution follows the assignment's batches. Creating: a lone institution / course is picked for the trainer.
  useEffect(() => {
    if (!open || batchesState !== "ready") return;
    if (editing && !institutionId) {
      const first = batchIds.map((id) => byId.get(id)).find(Boolean);
      if (first) setInstitutionId(String(first.institutionId ?? ""));
      return;
    }
    if (!editing && !institutionId && institutions.length === 1) setInstitutionId(institutions[0].value);
  }, [open, batchesState, editing, institutionId, institutions, batchIds, byId]);
  useEffect(() => {
    if (!open || editing || courseId || courses.length !== 1) return;
    setCourseId(courses[0].value);
  }, [open, editing, courseId, courses]);

  const eligibleBatches = useMemo(
    () => batches.filter((b) => String(b.institutionId) === institutionId && String(b.courseId) === courseId && isEligible(b)),
    [batches, institutionId, courseId]
  );
  const batchOptions = useMemo(
    () =>
      eligibleBatches
        .map((b) => {
          const start = formatBatchDate(batchStart(b));
          const end = formatBatchDate(batchEnd(b));
          return {
            value: String(b.id),
            label: batchName(b),
            description: start && end ? `${start} – ${end}` : undefined,
            badge: STATUS_LABEL[resolveBatchStatus(b)] ?? undefined,
          };
        })
        .sort((x, y) => x.label.localeCompare(y.label)),
    [eligibleBatches]
  );
  const eligibleIds = useMemo(() => new Set(eligibleBatches.map((b) => String(b.id))), [eligibleBatches]);
  // On edit, batches already on the assignment that are no longer eligible stay as chips (the server decides if they can go).
  const lockedBatches = useMemo(
    () =>
      editing
        ? batchIds
            .filter((id) => !eligibleIds.has(id))
            .map((id) => {
              const row = byId.get(id);
              const fromAssignment = assignment?.batches.find((b) => b.id === id);
              return { id, name: row ? batchName(row) : fromAssignment?.name ?? "Batch", status: row ? STATUS_LABEL[resolveBatchStatus(row)] ?? "Ended" : "Ended" };
            })
        : [],
    [editing, batchIds, eligibleIds, byId, assignment]
  );
  const selectedEligible = batchIds.filter((id) => eligibleIds.has(id));

  const deadlineMs = date && time ? deadlineInstant(date, time) : NaN;
  const deadlineWarnings = useMemo(() => {
    if (Number.isNaN(deadlineMs)) return [] as string[];
    return batchIds
      .map((id) => byId.get(id))
      .filter((b): b is Row => Boolean(b))
      .filter((b) => {
        const end = dateOnly(batchEnd(b));
        return end && date > end;
      })
      .map((b) => `Deadline is after ${batchName(b)}'s end date (${formatBatchDate(batchEnd(b))}).`);
  }, [deadlineMs, batchIds, byId, date]);
  const trainees = batchIds.reduce((sum, id) => sum + (Number(byId.get(id)?.enrolledCount) || 0), 0);
  const due = !Number.isNaN(deadlineMs) && deadlineMs > Date.now() ? deadlineBadge(new Date(deadlineMs).toISOString()).label : "";

  const clientErrors = useMemo(() => {
    const next: Record<string, string> = {};
    if (title.trim().length < 2) next.title = "Enter a project name (at least 2 characters).";
    if (!description.trim()) next.description = "Describe the use case or details.";
    if (!institutionId) next.institutionId = "Choose an institution.";
    if (!courseId) next.courseId = "Choose a course.";
    if (batchIds.length === 0) next.batchIds = courseId && eligibleBatches.length === 0 && !editing ? "No active or upcoming batches for this course." : "Choose at least one batch.";
    if (!date) next.date = "Choose a deadline date.";
    else if (!time) next.time = "Choose a deadline time.";
    else if (deadlineInstant(date, time) <= Date.now()) next.deadline = "The deadline must be in the future.";
    if (maxMarks.trim()) {
      const n = Number(maxMarks);
      if (!Number.isFinite(n) || n <= 0 || n > MAX_MARKS_LIMIT) next.maxMarks = `Enter a number above 0 and up to ${MAX_MARKS_LIMIT}.`;
      else if (!/^\d+(\.\d{1,2})?$/.test(maxMarks.trim())) next.maxMarks = "Use at most 2 decimal places.";
    }
    return next;
  }, [title, description, institutionId, courseId, batchIds, eligibleBatches.length, editing, date, time, maxMarks]);
  const valid = Object.keys(clientErrors).length === 0 && batchesState === "ready";
  const dirty = snapshot([title, description, date, time, courseId, [...batchIds].sort(), maxMarks]) !== initial.current;

  const shown = (key: string, ...clientKeys: string[]) => {
    if (serverErrors[key]) return serverErrors[key];
    if (!touched[key] && !touched.__submit) return undefined;
    return clientKeys.map((k) => clientErrors[k]).find(Boolean);
  };

  // Auto-growing textarea: 10 rows minimum, 18 rows maximum, then it scrolls.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    const style = getComputedStyle(el);
    const lineHeight = parseFloat(style.lineHeight) || 20;
    const padding = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom) + 2;
    el.style.height = "auto";
    const min = lineHeight * DESCRIPTION_MIN_ROWS + padding;
    const max = lineHeight * DESCRIPTION_MAX_ROWS + padding;
    el.style.minHeight = `${min}px`;
    el.style.height = `${Math.min(Math.max(el.scrollHeight, min), max)}px`;
    el.style.overflowY = el.scrollHeight > max ? "auto" : "hidden";
  }, [description, open]);

  const requestClose = () => {
    if (saving) return;
    if (dirty) setDiscardOpen(true);
    else onOpenChange(false);
  };

  const submit = async () => {
    if (saving) return;
    setTouched((t) => ({ ...t, __submit: true }));
    setServerErrors({});
    setFormError("");
    if (!valid) return;
    setSaving(true);
    const marksValue = maxMarks.trim() ? Number(maxMarks) : null;
    // On edit an empty field clears the maximum (ungraded); on create it is simply left out.
    const input = {
      title: title.trim(),
      description: description.trim(),
      deadline: `${date}T${time}`,
      batchIds,
      ...(marksValue !== null || editing ? { maxMarks: marksValue } : {}),
    };
    try {
      const saved = assignment ? await updateProjectAssignment(assignment.id, input) : await createProjectAssignment(input);
      emitDataChanged("/project-assignments");
      toast.success(assignment ? "Project updated." : "Project assigned.");
      onSaved(saved);
      onOpenChange(false);
    } catch (cause) {
      const parsed = parseApiError(cause);
      setServerErrors(parsed.fieldErrors);
      setFormError(apiErrorMessage(cause, "The project could not be saved."));
    } finally {
      setSaving(false);
    }
  };

  const minDate = dateOnly(new Date());
  const titleError = shown("title", "title");
  const descriptionError = shown("description", "description");

  return (
    <>
      <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : requestClose())}>
        <DialogContent className="max-h-[90vh] max-w-[960px] max-sm:left-0 max-sm:top-0 max-sm:h-[100dvh] max-sm:max-h-[100dvh] max-sm:w-full max-sm:max-w-full max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none max-sm:border-0">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit project" : "Assign project"}</DialogTitle>
            <DialogDescription>Every trainee in the selected batches will see this project and can submit to it.</DialogDescription>
          </DialogHeader>
          <form
            className="flex min-h-0 flex-1 flex-col"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <DialogBody className="bg-[#F8FAFC]">
              {formError && (
                <p role="alert" className="rounded-[6px] border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700">
                  {formError}
                </p>
              )}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                <Card title="Project details">
                  <Field id="pa-title" label="Project name" required error={titleError}>
                    {(p) => (
                      <div className="relative">
                        <Input
                          id={p.id}
                          className="h-11"
                          value={title}
                          maxLength={TITLE_MAX}
                          onChange={(e) => setTitle(e.target.value)}
                          onBlur={() => touch("title")}
                          invalid={p.invalid}
                          describedBy={p.describedBy}
                          placeholder="e.g. Capstone: Sales dashboard"
                        />
                        {title.length > TITLE_COUNTER_FROM && (
                          <span className="pointer-events-none absolute -bottom-5 right-0 text-[12px] tabular-nums text-[#64748B]" aria-live="polite">
                            {title.length} / {TITLE_MAX}
                          </span>
                        )}
                      </div>
                    )}
                  </Field>
                  <Field id="pa-description" label="Use case / details" required error={descriptionError} hint={descriptionError ? undefined : "Describe the problem, what to build and what to submit. Line breaks are kept."}>
                    {(p) => (
                      <>
                        <Textarea
                          ref={textareaRef}
                          id={p.id}
                          rows={DESCRIPTION_MIN_ROWS}
                          value={description}
                          maxLength={DESCRIPTION_MAX}
                          onChange={(e) => setDescription(e.target.value)}
                          onBlur={() => touch("description")}
                          invalid={p.invalid}
                          describedBy={p.describedBy}
                          className="resize-none"
                        />
                        <p className="text-right text-[12px] tabular-nums text-[#64748B]" aria-live="polite">
                          {description.length.toLocaleString()} / {DESCRIPTION_MAX.toLocaleString()}
                        </p>
                      </>
                    )}
                  </Field>
                </Card>

                <Card title="Who and when">
                  <Field id="pa-institution" label="Institution" required error={shown("institutionId", "institutionId")}>
                    {(p) => (
                      <SearchableSelect
                        id={p.id}
                        className="h-11"
                        value={institutionId}
                        options={institutions}
                        disabled={editing || batchesState !== "ready"}
                        invalid={p.invalid}
                        describedBy={p.describedBy}
                        placeholder={batchesState === "loading" ? "Loading…" : batchesState === "error" ? "Unable to load" : "Select an institution"}
                        searchPlaceholder="Search institutions"
                        onValueChange={(v) => {
                          setInstitutionId(v);
                          setCourseId("");
                          setBatchIds([]);
                          touch("institutionId");
                        }}
                      />
                    )}
                  </Field>
                  <Field id="pa-course" label="Course" required error={shown("courseId", "courseId")}>
                    {(p) => (
                      <SearchableSelect
                        id={p.id}
                        className="h-11"
                        value={courseId}
                        options={courses}
                        disabled={editing || !institutionId}
                        invalid={p.invalid}
                        describedBy={p.describedBy}
                        placeholder={institutionId ? "Select a course" : "Choose an institution first"}
                        searchPlaceholder="Search courses"
                        onValueChange={(v) => {
                          setCourseId(v);
                          setBatchIds([]);
                          touch("courseId");
                        }}
                      />
                    )}
                  </Field>
                  <Field
                    id="pa-batches"
                    label="Batches"
                    required
                    error={shown("batchIds", "batchIds")}
                    hint={courseId && eligibleBatches.length === 0 && !editing ? undefined : "Only your active and upcoming batches are listed."}
                  >
                    {(p) => (
                      <div className="space-y-2">
                        <MultiSelect
                          id={p.id}
                          className="h-11"
                          values={selectedEligible}
                          options={batchOptions}
                          onChange={(next) => {
                            setBatchIds([...next, ...batchIds.filter((id) => !eligibleIds.has(id))]);
                            touch("batchIds");
                          }}
                          disabled={!courseId}
                          invalid={p.invalid}
                          describedBy={p.describedBy}
                          placeholder={courseId ? "Select batches" : "Choose a course first"}
                          searchPlaceholder="Search batches"
                          emptyText="No active or upcoming batches for this course."
                          allLabel="Select all"
                        />
                        {lockedBatches.length > 0 && (
                          <ul className="flex flex-wrap gap-1.5" aria-label="Batches that are no longer active">
                            {lockedBatches.map((b) => (
                              <li key={b.id} className="inline-flex max-w-full items-center gap-1 rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] py-0.5 pl-2 pr-1 text-[12px] text-[#475569]">
                                <span className="truncate">{b.name}</span>
                                <span className="shrink-0 text-[#64748B]">· {b.status}</span>
                                <button
                                  type="button"
                                  aria-label={`Remove ${b.name}`}
                                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[4px] text-[#64748B] hover:bg-white hover:text-[#142B49]"
                                  onClick={() => setBatchIds((ids) => ids.filter((id) => id !== b.id))}
                                >
                                  <X className="h-3 w-3" aria-hidden="true" />
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                        {courseId && eligibleBatches.length === 0 && !editing && (
                          <p className="text-[12px] text-[#B45309]">No active or upcoming batches for this course.</p>
                        )}
                      </div>
                    )}
                  </Field>
                  <Field
                    id="pa-deadline-date"
                    label="Deadline (IST)"
                    required
                    error={shown("deadline", "date", "time", "deadline") ?? (touched.date || touched.time || touched.__submit ? clientErrors.deadline : undefined)}
                    hint={due ? due : undefined}
                  >
                    {(p) => (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <DatePicker
                          id={p.id}
                          className="h-11"
                          value={date}
                          min={minDate}
                          invalid={p.invalid}
                          describedBy={p.describedBy}
                          placeholder="Select a date"
                          onChange={(v) => {
                            setDate(v);
                            if (v && !time) setTime(DEFAULT_TIME);
                            touch("date");
                          }}
                        />
                        <TimeInput
                          className="h-11"
                          label="Deadline time"
                          value={time}
                          invalid={p.invalid}
                          describedBy={p.describedBy}
                          onChange={(v) => {
                            setTime(v);
                            touch("time");
                          }}
                        />
                      </div>
                    )}
                  </Field>
                  {deadlineWarnings.length > 0 && (
                    <ul className="space-y-1" aria-label="Deadline warnings">
                      {deadlineWarnings.map((w) => (
                        <li key={w} className="flex items-start gap-1.5 rounded-[6px] border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[12px] text-amber-800">
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>{w}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <Field id="pa-max-marks" label="Maximum marks" error={shown("maxMarks", "maxMarks")} hint="Leave empty if this project is not graded.">
                    {(p) => (
                      <Input
                        id={p.id}
                        className="h-11"
                        type="number"
                        inputMode="decimal"
                        min={0}
                        step="0.01"
                        value={maxMarks}
                        onChange={(e) => setMaxMarks(e.target.value)}
                        onBlur={() => touch("maxMarks")}
                        invalid={p.invalid}
                        describedBy={p.describedBy}
                        placeholder="e.g. 50"
                      />
                    )}
                  </Field>
                  <p className="rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-2 text-[13px] text-[#142B49]" aria-live="polite">
                    <span className="font-medium tabular-nums">{batchIds.length}</span> {batchIds.length === 1 ? "batch" : "batches"} ·{" "}
                    <span className="font-medium tabular-nums">{trainees}</span> {trainees === 1 ? "trainee" : "trainees"} will get this project
                  </p>
                </Card>
              </div>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={requestClose} disabled={saving}>
                Cancel
              </Button>
              <Button type="submit" isLoading={saving} disabled={saving || !valid}>
                {saving ? (editing ? "Saving…" : "Assigning…") : editing ? "Save changes" : "Assign project"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={discardOpen}
        onOpenChange={setDiscardOpen}
        title="Discard unsaved changes?"
        description="You have unsaved changes. Closing this form will discard them."
        confirmLabel="Discard changes"
        cancelLabel="Keep editing"
        variant="destructive"
        onConfirm={() => {
          setDiscardOpen(false);
          onOpenChange(false);
        }}
      />
    </>
  );
}
