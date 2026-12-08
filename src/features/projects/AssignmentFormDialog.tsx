"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CalendarClock, Check, FileText, FolderPlus, Info, Layers, Users, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import { TimeInput } from "@/components/ui/time-input";
import { BatchPicker } from "./BatchPicker";
import { MarkdownEditor } from "./MarkdownEditor";
import { listAll } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { apiErrorMessage, parseApiError } from "@/lib/apiErrors";
import { cn } from "@/lib/utils";
import { isBatchEligibleForNewContent, resolveBatchStatus } from "@/lib/batchStatus";
import { emitDataChanged } from "@/lib/dataEvents";
import { APP_TIME_ZONE, dateOnly } from "@/lib/dateOnly";
import { intersectBatchWindows, latestDate } from "@/lib/batchWindow";
import {
  createProjectAssignment,
  updateProjectAssignment,
  type ProjectAssignment,
  type ProjectAssignmentDetail,
} from "@/services/api/projectsApi";

const TITLE_MAX = 200;
const TITLE_COUNTER_FROM = 150;
const DESCRIPTION_MAX = 10000;
const DEFAULT_TIME = "23:59";
const MAX_MARKS_LIMIT = 99999.99;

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
const isEligible = isBatchEligibleForNewContent;
const batchStart = (row: Row) => row.startDate ?? row.start_date;
const batchEnd = (row: Row) => row.endDate ?? row.end_date;
const batchName = (row: Row) => String(row.name ?? row.batchName ?? "Batch");

function SectionTitle({ icon: Icon, children }: { icon: typeof FileText; children: React.ReactNode }) {
  return (
    <h3 className="flex items-center gap-2 text-[15px] font-semibold leading-5 text-[#142B49]">
      <Icon className="h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
      {children}
    </h3>
  );
}

/** Label (13px, semibold unless `plain`) + control + hint / error, wired with aria-describedby. */
function Block({
  id,
  label,
  required,
  optional,
  plain,
  error,
  hint,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  optional?: boolean;
  plain?: boolean;
  error?: string;
  hint?: string;
  children: (p: { id: string; describedBy?: string; invalid: boolean }) => React.ReactNode;
}) {
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className="min-w-0 space-y-1.5">
      <label htmlFor={id} className={cn("block text-[13px] leading-[18px] text-[#142B49]", plain ? "font-normal" : "font-semibold")}>
        {label}
        {required && <span className="ml-0.5 text-[#E5484D]">*</span>}
        {optional && <span className="ml-1 font-medium text-[#DE896A]">(Optional)</span>}
      </label>
      {children({ id, describedBy, invalid: Boolean(error) })}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-[12px] font-medium text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-[12px] leading-4 text-[#64748B]">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

const inputClass = "h-[38px] rounded-[6px] text-[13px] placeholder:text-[#9CA3AF]";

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
    // Maximum marks are required: a new project starts at 100; an old ungraded project must be given a value.
    const marks = assignment ? (assignment.maxMarks != null ? String(assignment.maxMarks) : "") : "100";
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

  // Editing a project whose batches span two or more institutions: no single institution is forced, every batch is
  // shown under its own institution. (Creating always stays institution -> course -> batches.)
  const multiEdit = useMemo(() => {
    if (!editing || !assignment) return false;
    const ids = new Set(assignment.batches.map((b) => String(b.institutionId ?? byId.get(b.id)?.institutionId ?? "")).filter(Boolean));
    return ids.size > 1;
  }, [editing, assignment, byId]);

  // Editing: the institution follows the assignment's batches. Creating: a lone institution / course is picked for the trainer.
  useEffect(() => {
    if (!open || batchesState !== "ready") return;
    if (multiEdit) return;
    if (editing && !institutionId) {
      const first = batchIds.map((id) => byId.get(id)).find(Boolean);
      if (first) setInstitutionId(String(first.institutionId ?? ""));
      return;
    }
    if (!editing && !institutionId && institutions.length === 1) setInstitutionId(institutions[0].value);
  }, [open, batchesState, editing, multiEdit, institutionId, institutions, batchIds, byId]);
  useEffect(() => {
    if (!open || editing || courseId || courses.length !== 1) return;
    setCourseId(courses[0].value);
  }, [open, editing, courseId, courses]);

  const eligibleBatches = useMemo(
    () =>
      batches.filter(
        (b) => (multiEdit || String(b.institutionId) === institutionId) && String(b.courseId) === courseId && isEligible(b)
      ),
    [batches, institutionId, courseId, multiEdit]
  );
  const toOption = (b: Row) => ({
    value: String(b.id),
    label: batchName(b),
    trainees: Number(b.enrolledCount) || 0,
    status: STATUS_LABEL[resolveBatchStatus(b)] ?? undefined,
  });
  const batchOptions = useMemo(
    () => eligibleBatches.map(toOption).sort((x, y) => x.label.localeCompare(y.label)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [eligibleBatches]
  );
  // Multi-institution edit: the eligible batches of the course grouped under their institution.
  const batchGroups = useMemo(() => {
    if (!multiEdit) return [];
    const groups = new Map<string, { name: string; options: ReturnType<typeof toOption>[] }>();
    for (const b of eligibleBatches) {
      const key = String(b.institutionId ?? "");
      const group = groups.get(key) ?? { name: String(b.institutionName ?? "Institution"), options: [] };
      group.options.push(toOption(b));
      groups.set(key, group);
    }
    return Array.from(groups, ([key, g]) => ({ key, name: g.name, options: g.options.sort((x, y) => x.label.localeCompare(y.label)) })).sort((x, y) =>
      x.name.localeCompare(y.name)
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [multiEdit, eligibleBatches]);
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
              return {
                id,
                name: row ? batchName(row) : fromAssignment?.name ?? "Batch",
                institutionName: String(row?.institutionName ?? fromAssignment?.institutionName ?? ""),
                status: row ? STATUS_LABEL[resolveBatchStatus(row)] ?? "Ended" : "Ended",
              };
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

  const clientErrors = useMemo(() => {
    const next: Record<string, string> = {};
    if (title.trim().length < 2) next.title = "Enter a project name (at least 2 characters).";
    if (!description.trim()) next.description = "Describe the use case or details.";
    if (!institutionId && !multiEdit) next.institutionId = "Choose an institution.";
    if (!courseId) next.courseId = "Choose a course.";
    if (batchIds.length === 0) next.batchIds = courseId && eligibleBatches.length === 0 && !editing ? "No active or upcoming batches for this course." : "Choose at least one batch.";
    if (!date) next.date = "Choose a deadline date.";
    else if (!time) next.time = "Choose a deadline time.";
    else if (deadlineInstant(date, time) <= Date.now()) next.deadline = "The deadline must be in the future.";
    if (!maxMarks.trim()) next.maxMarks = "Enter the maximum marks.";
    else {
      const n = Number(maxMarks);
      if (!Number.isFinite(n) || n <= 0 || n > MAX_MARKS_LIMIT) next.maxMarks = `Enter a number above 0 and up to ${MAX_MARKS_LIMIT}.`;
      else if (!/^\d+(\.\d{1,2})?$/.test(maxMarks.trim())) next.maxMarks = "Use at most 2 decimal places.";
    }
    return next;
  }, [title, description, institutionId, multiEdit, courseId, batchIds, eligibleBatches.length, editing, date, time, maxMarks]);
  const valid = Object.keys(clientErrors).length === 0 && batchesState === "ready";
  const dirty = snapshot([title, description, date, time, courseId, [...batchIds].sort(), maxMarks]) !== initial.current;

  // A server-side deadline error was raised for the date and time it was sent with; clear it once either changes.
  useEffect(() => {
    setServerErrors((prev) => {
      if (!prev.deadline && !prev.date && !prev.time) return prev;
      const { deadline: _d, date: _a, time: _t, ...rest } = prev;
      return rest;
    });
    setFormError("");
  }, [date, time]);

  const shown = (key: string, ...clientKeys: string[]) => {
    if (serverErrors[key]) return serverErrors[key];
    if (!touched[key] && !touched.__submit) return undefined;
    return clientKeys.map((k) => clientErrors[k]).find(Boolean);
  };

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
    const marksValue = Number(maxMarks);
    const input = {
      title: title.trim(),
      description: description.trim(),
      deadline: `${date}T${time}`,
      batchIds,
      maxMarks: marksValue,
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

  const today = dateOnly(new Date());
  // The deadline can only fall inside the chosen batches' dates.
  const batchWindow = intersectBatchWindows(
    batchIds
      .map((id) => byId.get(id))
      .filter((b): b is Row => Boolean(b))
      .map((b) => ({ start: dateOnly(batchStart(b)), end: dateOnly(batchEnd(b)) }))
  );
  const minDate = latestDate(today, batchWindow.start) ?? today;
  const maxDate = batchWindow.end || undefined;
  const titleError = shown("title", "title");
  const descriptionError = shown("description", "description");
  const deadlineError = shown("deadline", "date", "time", "deadline") ?? (touched.date || touched.time || touched.__submit ? clientErrors.deadline : undefined);

  return (
    <>
      <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : requestClose())}>
        <DialogContent className="max-h-[94dvh] max-w-[760px] rounded-[12px] max-sm:left-0 max-sm:top-0 max-sm:h-[100dvh] max-sm:max-h-[100dvh] max-sm:w-full max-sm:max-w-full max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none max-sm:border-0">
          <DialogHeader className="flex-row items-center gap-3 space-y-0 px-5 py-4 sm:px-5 sm:py-4">
            <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-[#FFF1EA] text-[#DE896A]">
              <FolderPlus className="h-[18px] w-[18px]" />
            </span>
            <div className="min-w-0">
              <DialogTitle className="text-[18px] leading-6 font-semibold text-[#142B49]">{editing ? "Edit project" : "Assign project"}</DialogTitle>
              <DialogDescription className="mt-0 text-[13px] text-[#64748B]">
                {editing ? "Update the project details and scope." : "Create a project and assign it to your trainees."}
              </DialogDescription>
            </div>
          </DialogHeader>
          <form
            className="flex min-h-0 flex-1 flex-col"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <DialogBody className="space-y-4 bg-white px-5 py-5 sm:px-5 sm:py-5">
              {formError && (
                <p role="alert" className="rounded-[6px] border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700">
                  {formError}
                </p>
              )}
              <div className="grid grid-cols-1 gap-x-6 gap-y-6 md:grid-cols-2">
                <div className="min-w-0 space-y-4">
                  <SectionTitle icon={FileText}>Project details</SectionTitle>
                  <Block id="pa-title" label="Project name" required error={titleError}>
                    {(p) => (
                      <div className="relative">
                        <Input
                          id={p.id}
                          className={inputClass}
                          value={title}
                          maxLength={TITLE_MAX}
                          onChange={(e) => setTitle(e.target.value)}
                          onBlur={() => touch("title")}
                          invalid={p.invalid}
                          describedBy={p.describedBy}
                          placeholder="Enter project name"
                        />
                        {title.length > TITLE_COUNTER_FROM && (
                          <span className="pointer-events-none absolute -bottom-5 right-0 text-[12px] tabular-nums text-[#64748B]" aria-live="polite">
                            {title.length} / {TITLE_MAX}
                          </span>
                        )}
                      </div>
                    )}
                  </Block>
                  <Block id="pa-description" label="Project description" required error={descriptionError}>
                    {(p) => (
                      <MarkdownEditor
                        id={p.id}
                        value={description}
                        onChange={setDescription}
                        onBlur={() => touch("description")}
                        max={DESCRIPTION_MAX}
                        invalid={p.invalid}
                        describedBy={p.describedBy}
                        placeholder="Describe the problem, expected deliverables and submission requirements..."
                      />
                    )}
                  </Block>
                  <Block id="pa-max-marks" label="Maximum marks" error={shown("maxMarks", "maxMarks")}>
                    {(p) => (
                      <Input
                        id={p.id}
                        className={inputClass}
                        type="number"
                        inputMode="decimal"
                        min={1}
                        step="0.01"
                        value={maxMarks}
                        onChange={(e) => setMaxMarks(e.target.value)}
                        onBlur={() => touch("maxMarks")}
                        invalid={p.invalid}
                        describedBy={p.describedBy}
                        placeholder="e.g. 100"
                      />
                    )}
                  </Block>
                </div>

                <div className="min-w-0 space-y-4">
                  <SectionTitle icon={Users}>Assignment scope</SectionTitle>
                  {multiEdit ? (
                    <>
                      <Block id="pa-institution" label="Institutions" plain>
                        {() => (
                          <p className={`${inputClass} flex items-center truncate bg-[#F8FAFC] text-[#475569]`} title={batchGroups.map((g) => g.name).join(", ")}>
                            {batchGroups.map((g) => g.name).join(", ") || "—"}
                          </p>
                        )}
                      </Block>
                      <Block id="pa-course" label="Course" plain>
                        {() => <p className={`${inputClass} flex items-center truncate bg-[#F8FAFC] text-[#475569]`}>{assignment?.courseName ?? "—"}</p>}
                      </Block>
                    </>
                  ) : (
                  <>
                  <Block id="pa-institution" label="Institution" required error={shown("institutionId", "institutionId")}>
                    {(p) => (
                      <SearchableSelect
                        id={p.id}
                        className={inputClass}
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
                  </Block>
                  <Block id="pa-course" label="Course" required error={shown("courseId", "courseId")}>
                    {(p) => (
                      <SearchableSelect
                        id={p.id}
                        className={inputClass}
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
                  </Block>
                  </>
                  )}
                  <Block id="pa-batches" label="Batches" required error={shown("batchIds", "batchIds")}>
                    {(p) => (
                      <div className="space-y-2">
                        {multiEdit ? (
                          <div className="space-y-2" role="group" aria-label="Batches by institution">
                            {batchGroups.map((group, index) => {
                              const groupIds = new Set(group.options.map((o) => o.value));
                              return (
                                <div key={group.key} className="space-y-1">
                                  <p className="text-[12px] font-semibold uppercase tracking-wide text-[#64748B]">{group.name}</p>
                                  <BatchPicker
                                    id={index === 0 ? p.id : `${p.id}-${group.key}`}
                                    values={selectedEligible.filter((id) => groupIds.has(id))}
                                    options={group.options}
                                    onChange={(next) => {
                                      setBatchIds([...batchIds.filter((id) => !groupIds.has(id)), ...next]);
                                      touch("batchIds");
                                    }}
                                    invalid={p.invalid}
                                    describedBy={p.describedBy}
                                    placeholder="Select batches"
                                  />
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                        <BatchPicker
                          id={p.id}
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
                        />
                        )}
                        {lockedBatches.length > 0 && (
                          <ul className="flex flex-wrap gap-1.5" aria-label="Batches that are no longer active">
                            {lockedBatches.map((b) => (
                              <li key={b.id} className="inline-flex max-w-full items-center gap-1 rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] py-0.5 pl-2 pr-1 text-[12px] text-[#475569]">
                                <span className="truncate">{b.name}</span>
                                {multiEdit && b.institutionName && <span className="truncate text-[#64748B]">· {b.institutionName}</span>}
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
                  </Block>

                  <div className="border-t border-[#E5E7EB] pt-4">
                    <SectionTitle icon={CalendarClock}>Submission deadline</SectionTitle>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Block id="pa-deadline-date" label="Date" plain>
                      {(p) => (
                        <DatePicker
                          id={p.id}
                          className={inputClass}
                          value={date}
                          min={minDate}
                          max={maxDate}
                          invalid={Boolean(deadlineError)}
                          describedBy={deadlineError ? "pa-deadline-error" : undefined}
                          placeholder="Select date"
                          onChange={(v) => {
                            setDate(v);
                            if (v && !time) setTime(DEFAULT_TIME);
                            touch("date");
                          }}
                        />
                      )}
                    </Block>
                    <Block id="pa-deadline-time" label="Time (IST)" plain>
                      {(p) => (
                        <TimeInput
                          id={p.id}
                          className={inputClass}
                          label="Deadline time"
                          value={time}
                          placeholder="Select time"
                          invalid={Boolean(deadlineError)}
                          describedBy={deadlineError ? "pa-deadline-error" : undefined}
                          onChange={(v) => {
                            setTime(v);
                            touch("time");
                          }}
                        />
                      )}
                    </Block>
                  </div>
                  {deadlineError && (
                    <p id="pa-deadline-error" role="alert" className="-mt-2 text-[12px] font-medium text-destructive">
                      {deadlineError}
                    </p>
                  )}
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

                  <div className="rounded-[8px] bg-[#F8FAFC] px-3.5 py-3" aria-live="polite">
                    <p className="text-[13px] font-semibold text-[#475569]">Assignment summary</p>
                    <div className="mt-2 grid grid-cols-2 gap-3">
                      {[
                        { icon: Layers, value: batchIds.length, label: "Batches" },
                        { icon: Users, value: trainees, label: "Trainees" },
                      ].map(({ icon: Icon, value, label }) => (
                        <div key={label} className="flex items-start gap-2">
                          <Icon className="mt-1 h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
                          <div>
                            <p className="text-[18px] font-bold leading-6 tabular-nums text-[#142B49]">{value.toLocaleString("en-US")}</p>
                            <p className="text-[12px] leading-4 text-[#64748B]">{label}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </DialogBody>
            <DialogFooter className="sm:justify-between sm:px-5 sm:py-3.5">
              <p className="flex items-center gap-2 text-[13px] text-[#64748B] max-sm:hidden">
                <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Assigned trainees can view and submit this project.
              </p>
              <div className="flex gap-2.5 max-sm:flex-col-reverse max-sm:[&>button]:w-full">
                <Button type="button" variant="outline" className="h-9" onClick={requestClose} disabled={saving}>
                  Cancel
                </Button>
                <Button type="submit" className="h-9 gap-1.5 disabled:opacity-100" isLoading={saving} disabled={saving || !valid}>
                  {!saving && <Check className="h-4 w-4" aria-hidden="true" />}
                  {saving ? (editing ? "Saving…" : "Assigning…") : editing ? "Save changes" : "Assign project"}
                </Button>
              </div>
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
