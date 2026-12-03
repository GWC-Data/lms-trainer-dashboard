"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AlertCircle, Lock, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { AttachmentDropzone } from "@/components/forms/AttachmentDropzone";
import { Button } from "@/components/ui/Button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/Input";
import { DropdownSelect } from "@/components/ui/Select";
import { Skeleton } from "@/components/ui/Skeleton";
import { Textarea } from "@/components/ui/textarea";
import { TimeInput } from "@/components/ui/time-input";
import {
  BatchSelectionList,
  InstitutionMultiSelect,
  type PanelInstitution,
} from "@/features/materials/BatchAssignmentPanel";
import { listAll } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { apiErrorMessage } from "@/lib/apiErrors";
import { isBatchCancelled, resolveBatchStatus } from "@/lib/batchStatus";
import {
  createAssignment,
  distributeAssignments,
  updateAssignment,
  type AssignmentFormValues,
  type AssignmentRecord,
} from "@/services/api/assignmentsApi";

/** Mirrors the backend ATTACHMENT_MIME_BY_EXT and MAX_ATTACHMENT_MB (assignments.service.ts). */
const ATTACHMENT_EXTENSIONS = [".pdf", ".doc", ".docx", ".txt"];
const ATTACHMENT_FORMATS = "PDF, Word (.doc, .docx) or Text (.txt)";
const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

const makeClientRequestId = (): string => {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `asg-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
};

const toLocalInput = (iso: string | null | undefined): string => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const splitLocal = (local: string): { date: string; time: string } => {
  const [date = "", time = ""] = local.split("T");
  return { date, time: time.slice(0, 5) };
};

const joinLocal = (date: string, time: string, fallbackTime: string): string =>
  date ? `${date}T${time || fallbackTime}` : "";

function Field({
  label,
  htmlFor,
  required,
  hint,
  children,
}: {
  label: string;
  htmlFor: string;
  required?: boolean;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <label htmlFor={htmlFor} className="mb-1.5 block text-[13px] font-medium leading-[18px] text-[#142B49]">
        {label}
        {required && <span className="text-[#DE896A]"> *</span>}
      </label>
      {children}
      {hint && <p className="mt-1 text-[12px] leading-4 text-[#64748B]">{hint}</p>}
    </div>
  );
}

interface Initial {
  title: string;
  description: string;
  maxMarks: string;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
}

const initialOf = (a?: AssignmentRecord | null): Initial => {
  const from = splitLocal(toLocalInput(a?.scheduledStart));
  const to = splitLocal(toLocalInput(a?.scheduledEnd));
  return {
    title: a?.title ?? "",
    description: a?.description ?? "",
    maxMarks: a ? String(a.maxMarks) : "100",
    startDate: from.date,
    startTime: from.time,
    endDate: to.date,
    endTime: to.time,
  };
};

export interface AssignmentFormProps {
  /** Present when editing. */
  assignment?: AssignmentRecord | null;
  defaultBatchId?: string;
  onCancel: () => void;
  onSaved: (result: { single?: AssignmentRecord; distributed?: boolean }) => void;
  /** Must be referentially stable. */
  onDirtyChange?: (dirty: boolean) => void;
  /** When given, the action buttons render into the PageHeader slot instead of inline. */
  actionsContainer?: HTMLElement | null;
}

/**
 * Page-level Create / Edit form for classroom assignments using a 55:45 balanced layout and
 * Course -> Institutions -> Batches multi-institution distribution.
 */
export function AssignmentForm({
  assignment,
  defaultBatchId,
  onCancel,
  onSaved,
  onDirtyChange,
  actionsContainer,
}: AssignmentFormProps) {
  const editing = Boolean(assignment);
  const submittingRef = useRef(false);
  const presetAppliedRef = useRef(false);
  const clientRequestIdRef = useRef<string>(makeClientRequestId());

  const [batches, setBatches] = useState<Row[]>([]);
  const [loadingBatches, setLoadingBatches] = useState(!assignment);
  const [batchesError, setBatchesError] = useState("");
  const [batchesTick, setBatchesTick] = useState(0);

  useEffect(() => {
    if (editing) return;
    let cancelled = false;
    setLoadingBatches(true);
    setBatchesError("");
    listAll("/batches")
      .then((rows) => !cancelled && setBatches(rows))
      .catch((cause) => {
        if (cancelled) return;
        setBatches([]);
        setBatchesError(apiErrorMessage(cause, "Unable to load your assigned batches."));
      })
      .finally(() => !cancelled && setLoadingBatches(false));
    return () => {
      cancelled = true;
    };
  }, [editing, batchesTick]);

  const eligible = useMemo(
    () =>
      batches
        .map((b) => ({
          id: String(b.id ?? ""),
          name: String(b.name ?? "Batch"),
          code: b.code ? String(b.code) : undefined,
          status: resolveBatchStatus(b),
          institutionId: String(b.institutionId ?? ""),
          institutionName: String(b.institutionName ?? "Institution"),
          courseId: String(b.courseId ?? ""),
          courseName: String(b.courseName ?? "Course"),
        }))
        .filter((b) => b.id && !isBatchCancelled(b)),
    [batches]
  );

  const [initial] = useState<Initial>(() => initialOf(assignment));
  const [courseId, setCourseId] = useState("");
  const [selectedInstitutionIds, setSelectedInstitutionIds] = useState<string[]>([]);
  const [selectedBatchIds, setSelectedBatchIds] = useState<string[]>([]);
  const [addedBatchIds, setAddedBatchIds] = useState<string[]>([]);
  const [batchFailures, setBatchFailures] = useState<Record<string, string>>({});
  const [scopeEdited, setScopeEdited] = useState(false);

  const [title, setTitle] = useState(initial.title);
  const [description, setDescription] = useState(initial.description);
  const [maxMarks, setMaxMarks] = useState(initial.maxMarks);
  const [startDate, setStartDate] = useState(initial.startDate);
  const [startTime, setStartTime] = useState(initial.startTime);
  const [endDate, setEndDate] = useState(initial.endDate);
  const [endTime, setEndTime] = useState(initial.endTime);
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);

  // Pre-seed scope cleanly if navigated with ?batchId=... (does not mark form dirty).
  useEffect(() => {
    if (editing || presetAppliedRef.current || !defaultBatchId || eligible.length === 0) return;
    const match = eligible.find((b) => b.id === defaultBatchId);
    if (!match) return;
    presetAppliedRef.current = true;
    setCourseId(match.courseId);
    if (match.institutionId) setSelectedInstitutionIds([match.institutionId]);
    setSelectedBatchIds([match.id]);
  }, [editing, defaultBatchId, eligible]);

  const dirty =
    Boolean(file) ||
    title !== initial.title ||
    description !== initial.description ||
    maxMarks !== initial.maxMarks ||
    startDate !== initial.startDate ||
    startTime !== initial.startTime ||
    endDate !== initial.endDate ||
    endTime !== initial.endTime ||
    (!editing && scopeEdited);

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  // Courses taught by this trainer (strictly keyed by courseId).
  const courseOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of eligible) {
      if (b.courseId) map.set(b.courseId, b.courseName);
    }
    return Array.from(map, ([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [eligible]);

  const activeCourseId = useMemo(() => {
    if (editing) return assignment!.courseId;
    if (courseOptions.length === 1) return courseOptions[0].id;
    return courseOptions.some((c) => c.id === courseId) ? courseId : "";
  }, [editing, assignment, courseOptions, courseId]);

  // Institutions offering activeCourseId, with eligible batches grouped underneath.
  const courseInstitutions = useMemo<PanelInstitution[]>(() => {
    if (!activeCourseId) return [];
    const map = new Map<string, PanelInstitution>();
    for (const b of eligible) {
      if (b.courseId !== activeCourseId || !b.institutionId) continue;
      let group = map.get(b.institutionId);
      if (!group) {
        group = { id: b.institutionId, name: b.institutionName, batches: [] };
        map.set(b.institutionId, group);
      }
      group.batches.push({ id: b.id, name: b.name, code: b.code });
    }
    const groups = Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
    for (const g of groups) g.batches.sort((a, b) => a.name.localeCompare(b.name));
    return groups;
  }, [eligible, activeCourseId]);

  // Automatically pick sole institution when only 1 exists for the course.
  const activeInstitutionIds = useMemo(() => {
    if (courseInstitutions.length === 1) return [courseInstitutions[0].id];
    const allowed = new Set(courseInstitutions.map((i) => i.id));
    return selectedInstitutionIds.filter((id) => allowed.has(id));
  }, [courseInstitutions, selectedInstitutionIds]);

  const visibleInstitutions = useMemo(() => {
    const activeSet = new Set(activeInstitutionIds);
    return courseInstitutions.filter((inst) => activeSet.has(inst.id));
  }, [courseInstitutions, activeInstitutionIds]);

  const eligibleBatchIds = useMemo(
    () => visibleInstitutions.flatMap((i) => i.batches.map((b) => b.id)),
    [visibleInstitutions]
  );

  const targetBatchIds = useMemo(
    () => selectedBatchIds.filter((id) => eligibleBatchIds.includes(id) && !addedBatchIds.includes(id)),
    [selectedBatchIds, eligibleBatchIds, addedBatchIds]
  );

  // Auto-select sole eligible batch when the course has only one batch total (does not trigger dirty).
  useEffect(() => {
    const allIds = courseInstitutions.flatMap((i) => i.batches.map((b) => b.id));
    if (editing || allIds.length !== 1) return;
    const only = allIds[0];
    setSelectedBatchIds((prev) => (prev.length > 0 || addedBatchIds.includes(only) ? prev : [only]));
  }, [editing, courseInstitutions, addedBatchIds]);

  const handleCourseChange = (nextCourseId: string) => {
    setScopeEdited(true);
    setCourseId(nextCourseId);
    setSelectedInstitutionIds([]);
    setSelectedBatchIds([]);
    setAddedBatchIds([]);
    setBatchFailures({});
    clientRequestIdRef.current = makeClientRequestId();
    setError("");
  };

  const handleInstitutionsChange = (nextInstIds: string[]) => {
    setScopeEdited(true);
    setSelectedInstitutionIds(nextInstIds);
    const nextInstSet = new Set(nextInstIds);
    const allowedBatches = new Set(
      courseInstitutions.filter((inst) => nextInstSet.has(inst.id)).flatMap((inst) => inst.batches.map((b) => b.id))
    );
    setSelectedBatchIds((prev) => prev.filter((id) => allowedBatches.has(id)));
    setBatchFailures((prev) => {
      const next: Record<string, string> = {};
      for (const [bId, msg] of Object.entries(prev)) {
        if (allowedBatches.has(bId)) next[bId] = msg;
      }
      return next;
    });
    setError("");
  };

  const toggleBatch = (batchId: string, next: boolean) => {
    setScopeEdited(true);
    setSelectedBatchIds((prev) =>
      next ? (prev.includes(batchId) ? prev : [...prev, batchId]) : prev.filter((id) => id !== batchId)
    );
    setBatchFailures((prev) => {
      if (!prev[batchId]) return prev;
      const copy = { ...prev };
      delete copy[batchId];
      return copy;
    });
    setError("");
  };

  const toggleInstitutionBatches = (institutionId: string, next: boolean) => {
    setScopeEdited(true);
    const ids = (courseInstitutions.find((i) => i.id === institutionId)?.batches ?? [])
      .map((b) => b.id)
      .filter((id) => !addedBatchIds.includes(id));
    setSelectedBatchIds((prev) =>
      next ? Array.from(new Set([...prev, ...ids])) : prev.filter((id) => !ids.includes(id))
    );
    setBatchFailures((prev) => {
      const copy = { ...prev };
      for (const id of ids) delete copy[id];
      return copy;
    });
    setError("");
  };

  const scopeState: "loading" | "error" | "empty" | "ready" = editing
    ? "ready"
    : loadingBatches
      ? "loading"
      : batchesError
        ? "error"
        : eligible.length === 0
          ? "empty"
          : "ready";

  const hasContent = Boolean(description.trim()) || Boolean(file) || Boolean(assignment?.attachmentName);
  const marksNumber = Number(maxMarks);
  const marksValid = maxMarks.trim() !== "" && Number.isFinite(marksNumber) && marksNumber > 0 && marksNumber <= 100000;
  const scheduledStart = joinLocal(startDate, startTime, "00:00");
  const scheduledEnd = joinLocal(endDate, endTime, "23:59");
  const datesValid = !scheduledStart || !scheduledEnd || scheduledEnd >= scheduledStart;

  const published = editing && assignment!.status !== "DRAFT";
  const marksLocked = editing && (assignment!.evaluatedCount ?? 0) > 0;

  const submit = async (status: "DRAFT" | "PUBLISHED") => {
    if (saving || submittingRef.current) return;
    setError("");

    if (!editing) {
      if (!activeCourseId) return setError("Choose a course.");
      if (activeInstitutionIds.length === 0) return setError("Select at least one institution.");
      if (targetBatchIds.length === 0) return setError("Select at least one batch.");
    }
    if (title.trim().length < 2) return setError("Enter an assignment title of at least 2 characters.");
    if (!marksValid) return setError("Maximum marks must be greater than zero.");
    if (!datesValid) return setError("The due date cannot be earlier than the availability date.");
    if (status === "PUBLISHED" && !hasContent) {
      return setError("Add instructions or attach a document before publishing.");
    }

    submittingRef.current = true;
    setSaving(true);
    setProgress(file ? 0 : null);

    try {
      if (editing) {
        const values: Partial<AssignmentFormValues> = {
          title,
          description,
          maxMarks,
          scheduledStart,
          scheduledEnd,
          status: status === "DRAFT" && assignment!.status !== "DRAFT" ? assignment!.status : status,
        };
        const saved = await updateAssignment(assignment!.id, values, file, setProgress);
        onDirtyChange?.(false);
        toast.success(status === "PUBLISHED" ? "Assignment published" : "Assignment updated");
        onSaved({ single: saved });
        return;
      }

      if (targetBatchIds.length === 1) {
        const values: AssignmentFormValues = {
          batchId: targetBatchIds[0],
          title,
          description,
          maxMarks,
          scheduledStart,
          scheduledEnd,
          status,
        };
        const saved = await createAssignment(values, file, setProgress);
        onDirtyChange?.(false);
        toast.success(status === "PUBLISHED" ? "Assignment published" : "Draft saved");
        onSaved({ single: saved });
        return;
      }

      setBatchFailures({});
      const res = await distributeAssignments(
        {
          courseId: activeCourseId,
          batchIds: targetBatchIds,
          title,
          description,
          maxMarks,
          scheduledStart,
          scheduledEnd,
          status,
          clientRequestId: clientRequestIdRef.current,
        },
        file,
        setProgress
      );

      const okIds = res.results.filter((r) => r.status !== "FAILED").map((r) => r.batchId);
      const failed = res.results.filter((r) => r.status === "FAILED");

      if (failed.length === 0) {
        onDirtyChange?.(false);
        toast.success(
          status === "PUBLISHED"
            ? `Assignment published to ${okIds.length} batches`
            : `Draft saved for ${okIds.length} batches`
        );
        onSaved({ distributed: true });
        return;
      }

      setAddedBatchIds((prev) => Array.from(new Set([...prev, ...okIds])));
      setSelectedBatchIds((prev) => prev.filter((id) => !okIds.includes(id)));
      setBatchFailures(
        Object.fromEntries(failed.map((f) => [f.batchId, f.message || "Could not create assignment for this batch."]))
      );
      setError(
        okIds.length > 0
          ? `Created for ${okIds.length} of ${targetBatchIds.length} batches. ${failed.length} failed — review the flagged batches and try again.`
          : "The assignment could not be created for any of the selected batches."
      );
      if (okIds.length > 0) {
        toast.warning(`Assignment created for ${okIds.length} batches; ${failed.length} failed.`);
      }
    } catch (cause) {
      setError(apiErrorMessage(cause, "The assignment could not be saved."));
    } finally {
      submittingRef.current = false;
      setSaving(false);
      setProgress(null);
    }
  };

  const controlClass = "h-9 rounded-[6px] text-[13.5px] max-sm:min-h-11 max-sm:text-base";
  const btn = "h-9 max-sm:min-h-11 max-sm:flex-1 rounded-[6px] px-4 text-[13px] font-medium";

  const actions = (
    <>
      <Button type="button" variant="outline" onClick={onCancel} disabled={saving} className={btn}>
        Cancel
      </Button>
      {(!editing || assignment!.status === "DRAFT") && (
        <Button
          type="button"
          variant="outline"
          onClick={() => void submit("DRAFT")}
          disabled={saving || scopeState !== "ready"}
          className={btn}
        >
          {editing ? "Save draft" : "Save as draft"}
        </Button>
      )}
      {editing && published ? (
        <Button
          type="button"
          onClick={() => void submit(assignment!.status === "CLOSED" ? "DRAFT" : "PUBLISHED")}
          isLoading={saving}
          disabled={saving}
          className={btn}
        >
          Save changes
        </Button>
      ) : (
        <Button
          type="button"
          onClick={() => void submit("PUBLISHED")}
          isLoading={saving}
          disabled={saving || scopeState !== "ready"}
          className={btn}
        >
          Publish assignment
        </Button>
      )}
    </>
  );

  return (
    <>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit(
            editing ? (published ? (assignment!.status === "CLOSED" ? "DRAFT" : "PUBLISHED") : "PUBLISHED") : "PUBLISHED"
          );
        }}
        className="min-w-0 space-y-4"
      >
        {error && (
          <p role="alert" className="rounded-[8px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-700">
            {error}
          </p>
        )}

        {scopeState === "error" && (
          <div
            role="alert"
            className="flex flex-col gap-2 rounded-[8px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-700 sm:flex-row sm:items-center sm:justify-between"
          >
            <span className="flex min-w-0 items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 break-words">{batchesError}</span>
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setBatchesTick((n) => n + 1)}
              className="h-8 shrink-0 gap-1 rounded-[6px] px-2.5 text-[12px]"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              Try again
            </Button>
          </div>
        )}

        {scopeState === "empty" && (
          <div
            role="status"
            className="rounded-[8px] border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[13px] text-amber-800"
          >
            You are not assigned to any batch yet, so assignments cannot be created. Ask your administrator to assign you to a batch.
          </div>
        )}

        {/* 55:45 balanced two-column layout */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,11fr)_minmax(0,9fr)] lg:items-start">
          {/* Left card (55%): Assignment details & Maximum marks */}
          <section
            aria-labelledby="asg-sec-details"
            className="min-w-0 space-y-4 rounded-[8px] border border-[#E5E7EB] bg-white p-5"
          >
            <h2 id="asg-sec-details" className="text-[15.5px] font-semibold leading-5 text-[#142B49]">
              Assignment details
            </h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_150px]">
              <Field label="Assignment title" htmlFor="asg-title" required>
                <Input
                  id="asg-title"
                  placeholder="e.g. Week 3 Python practice worksheet"
                  className={controlClass}
                  value={title}
                  maxLength={200}
                  disabled={saving}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </Field>

              <Field
                label="Maximum marks"
                htmlFor="asg-max"
                required
                hint={marksLocked ? "Marks recorded" : undefined}
              >
                <Input
                  id="asg-max"
                  className={`${controlClass} tabular-nums`}
                  inputMode="decimal"
                  value={maxMarks}
                  disabled={saving || marksLocked}
                  onChange={(e) => setMaxMarks(e.target.value)}
                />
              </Field>
            </div>

            <Field label="Instructions" htmlFor="asg-desc">
              <Textarea
                id="asg-desc"
                rows={4}
                placeholder="Describe the assignment task or submission guidelines"
                className="min-h-[104px] resize-y rounded-[6px] text-[13.5px] leading-[19px] max-sm:text-base"
                value={description}
                maxLength={5000}
                disabled={saving}
                onChange={(e) => setDescription(e.target.value)}
              />
            </Field>

            <Field
              label="Attachment (optional)"
              htmlFor="asg-file"
              hint={editing && assignment!.attachmentName ? "Choosing a new file replaces the current attachment." : undefined}
            >
              <AttachmentDropzone
                id="asg-file"
                file={file}
                existing={
                  assignment?.attachmentName
                    ? { name: assignment.attachmentName, sizeBytes: assignment.attachmentSizeBytes }
                    : null
                }
                extensions={ATTACHMENT_EXTENSIONS}
                maxBytes={MAX_ATTACHMENT_BYTES}
                formatsLabel={ATTACHMENT_FORMATS}
                disabled={saving}
                progress={progress}
                error={fileError}
                onInvalid={setFileError}
                onSelect={(f) => {
                  setFileError("");
                  setFile(f);
                }}
                onRemove={() => {
                  setFileError("");
                  setFile(null);
                }}
              />
            </Field>
          </section>

          {/* Right card (45%): Academic scope (Course -> Institutions -> Batches) & Schedule */}
          <section
            aria-labelledby="asg-sec-scope"
            className="min-w-0 space-y-4 rounded-[8px] border border-[#E5E7EB] bg-white p-5"
          >
            <h2 id="asg-sec-scope" className="text-[15.5px] font-semibold leading-5 text-[#142B49]">
              Academic scope &amp; schedule
            </h2>

            {editing ? (
              <div className="space-y-2 rounded-[8px] border border-[#E5E7EB] bg-[#F8FAFC] px-3.5 py-3">
                <div className="flex items-center gap-1.5 text-[12px] font-medium text-[#64748B]">
                  <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Fixed after creation</span>
                </div>
                <dl className="space-y-1.5 text-[13px]">
                  {[
                    ["Institution", assignment!.institutionName],
                    ["Course", assignment!.courseName],
                    ["Batch", assignment!.batchName],
                  ].map(([label, value]) => (
                    <div key={label} className="flex items-baseline justify-between gap-3">
                      <dt className="shrink-0 text-[12px] text-[#64748B]">{label}</dt>
                      <dd className="min-w-0 break-words text-right font-medium text-[#142B49]">{value || "—"}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ) : scopeState === "loading" ? (
              <div className="space-y-3" role="status" aria-label="Loading academic scope">
                <Skeleton className="h-9 w-full rounded-[6px]" />
                <Skeleton className="h-9 w-full rounded-[6px]" />
                <Skeleton className="h-24 w-full rounded-[6px]" />
              </div>
            ) : (
              <div className="space-y-4">
                <Field label="Course" htmlFor="asg-course" required>
                  {courseOptions.length === 1 ? (
                    <div
                      id="asg-course"
                      className="flex min-h-9 items-center rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-1.5 text-[13.5px] text-[#142B49]"
                    >
                      <span className="min-w-0 break-words font-medium">{courseOptions[0].name}</span>
                    </div>
                  ) : (
                    <DropdownSelect
                      id="asg-course"
                      className={`${controlClass} bg-white`}
                      value={activeCourseId}
                      disabled={saving || courseOptions.length === 0}
                      onValueChange={handleCourseChange}
                      placeholder={courseOptions.length === 0 ? "No courses assigned" : "Select course"}
                      options={[
                        { value: "", label: courseOptions.length === 0 ? "No courses assigned" : "Select course" },
                        ...courseOptions.map((c) => ({ value: c.id, label: c.name })),
                      ]}
                    />
                  )}
                </Field>

                {activeCourseId && courseInstitutions.length > 0 && (
                  <Field label="Institutions" htmlFor="asg-institutions" required>
                    <InstitutionMultiSelect
                      id="asg-institutions"
                      institutions={courseInstitutions}
                      selectedIds={new Set(activeInstitutionIds)}
                      disabled={saving}
                      onChange={handleInstitutionsChange}
                    />
                  </Field>
                )}

                {activeCourseId && (
                  <div className="space-y-1.5">
                    <span className="block text-[13px] font-medium leading-[18px] text-[#142B49]">
                      Batches <span className="text-[#DE896A]">*</span>
                    </span>
                    {courseInstitutions.length === 0 ? (
                      <p className="rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-2 text-[12.5px] text-[#64748B]">
                        No eligible batches for this course.
                      </p>
                    ) : visibleInstitutions.length === 0 ? (
                      <p className="rounded-[6px] border border-dashed border-[#CBD5E1] px-3 py-2.5 text-[12px] text-[#64748B]">
                        Select one or more institutions above to view eligible batches.
                      </p>
                    ) : (
                      <BatchSelectionList
                        institutions={visibleInstitutions}
                        selected={new Set(selectedBatchIds)}
                        added={new Set(addedBatchIds)}
                        failures={batchFailures}
                        disabled={saving}
                        noun="assignment"
                        onToggleBatch={toggleBatch}
                        onToggleInstitution={toggleInstitutionBatches}
                      />
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="space-y-4 border-t border-[#F1F5F9] pt-4">
              <Field label="Available from" htmlFor="asg-start-date">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,148px)]">
                  <DatePicker
                    id="asg-start-date"
                    value={startDate}
                    onChange={(next) => {
                      setStartDate(next);
                      if (!next) setStartTime("");
                    }}
                    placeholder="Date"
                    clearable
                    max={endDate || undefined}
                    disabled={saving}
                  />
                  <TimeInput
                    id="asg-start-time"
                    label="Available from time"
                    value={startTime}
                    onChange={setStartTime}
                    disabled={saving || !startDate}
                    placeholder="Time"
                  />
                </div>
              </Field>

              <Field
                label="Due date"
                htmlFor="asg-end-date"
                hint={!datesValid ? "The due date cannot be earlier than the availability date." : undefined}
              >
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,148px)]">
                  <DatePicker
                    id="asg-end-date"
                    value={endDate}
                    onChange={(next) => {
                      setEndDate(next);
                      if (!next) setEndTime("");
                    }}
                    placeholder="Date"
                    clearable
                    min={startDate || undefined}
                    invalid={!datesValid}
                    disabled={saving}
                  />
                  <TimeInput
                    id="asg-end-time"
                    label="Due time"
                    value={endTime}
                    onChange={setEndTime}
                    disabled={saving || !endDate}
                    placeholder="Time"
                    invalid={!datesValid}
                  />
                </div>
              </Field>
            </div>
          </section>
        </div>

        {actionsContainer === undefined && <div className="flex flex-wrap justify-end gap-2.5 pt-1">{actions}</div>}
      </form>
      {actionsContainer ? createPortal(actions, actionsContainer) : null}
    </>
  );
}
