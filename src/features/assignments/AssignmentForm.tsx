"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AlertCircle, CalendarClock, CheckCircle2, FileText, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { AttachmentField } from "@/components/forms/AttachmentField";
import { FormCard } from "@/components/forms/FormCard";
import { FormField } from "@/components/forms/FormField";
import { Button } from "@/components/ui/Button";
import { DatePicker } from "@/components/ui/date-picker";
import { formatFileSize } from "@/components/ui/FileDropzone";
import { Input } from "@/components/ui/Input";
import { DropdownSelect } from "@/components/ui/Select";
import { Skeleton } from "@/components/ui/Skeleton";
import { Textarea } from "@/components/ui/textarea";
import { TimeInput } from "@/components/ui/time-input";
import { BatchPanel, InstitutionPanel } from "@/features/academic/ModuleScopePanels";
import type { PanelInstitution } from "@/features/materials/BatchAssignmentPanel";
import { listAll } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { useElementWidth } from "@/hooks/useElementWidth";
import { apiErrorMessage } from "@/lib/apiErrors";
import { NO_ELIGIBLE_BATCHES_TEXT, isBatchEligibleForNewContent, resolveBatchStatus } from "@/lib/batchStatus";
import { dateOnly, formatDateOnly } from "@/lib/dateOnly";
import { cn } from "@/lib/utils";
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
  const [layoutRef, layoutWidth] = useElementWidth<HTMLDivElement>();
  const submittingRef = useRef(false);
  const presetAppliedRef = useRef(false);
  const clientRequestIdRef = useRef<string>(makeClientRequestId());

  const [batches, setBatches] = useState<Row[]>([]);
  const [loadingBatches, setLoadingBatches] = useState(true);
  const [batchesError, setBatchesError] = useState("");
  const [batchesTick, setBatchesTick] = useState(0);

  useEffect(() => {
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
  }, [batchesTick]);

  const initialScopeBatches = useMemo(() => {
    if (!assignment) return [];
    if (Array.isArray(assignment.scopeBatches) && assignment.scopeBatches.length > 0) {
      return assignment.scopeBatches;
    }
    return assignment.batchId
      ? [
          {
            id: assignment.id,
            batchId: assignment.batchId,
            batchName: assignment.batchName,
            institutionId: assignment.institutionId,
            institutionName: assignment.institutionName,
            status: assignment.status,
            hasActivity: Boolean(assignment.hasActivity),
          },
        ]
      : [];
  }, [assignment]);

  const lockedBatchIds = useMemo(
    () => new Set(initialScopeBatches.filter((s) => s.hasActivity).map((s) => s.batchId)),
    [initialScopeBatches]
  );

  const initialBatchIds = useMemo(
    () => initialScopeBatches.map((s) => s.batchId),
    [initialScopeBatches]
  );

  const initialInstitutionIds = useMemo(
    () =>
      Array.from(
        new Set(initialScopeBatches.map((s) => s.institutionId).filter((id): id is string => Boolean(id)))
      ),
    [initialScopeBatches]
  );

  const eligible = useMemo(() => {
    const byId = new Map<
      string,
      {
        id: string;
        name: string;
        code: string | undefined;
        status: string;
        institutionId: string;
        institutionName: string;
        courseId: string;
        courseName: string;
        startDate: string;
        endDate: string;
      }
    >();
    for (const b of batches) {
      const id = String(b.id ?? "");
      const status = resolveBatchStatus(b);
      if (!id || !isBatchEligibleForNewContent({ effectiveStatus: status })) continue;
      byId.set(id, {
        id,
        name: String(b.name ?? "Batch"),
        code: b.code ? String(b.code) : undefined,
        status,
        institutionId: String(b.institutionId ?? ""),
        institutionName: String(b.institutionName ?? "Institution"),
        courseId: String(b.courseId ?? ""),
        courseName: String(b.courseName ?? "Course"),
        startDate: dateOnly(b.startDate),
        endDate: dateOnly(b.endDate),
      });
    }
    if (assignment) {
      for (const s of initialScopeBatches) {
        if (!byId.has(s.batchId) && s.institutionId) {
          byId.set(s.batchId, {
            id: s.batchId,
            name: s.batchName,
            code: undefined,
            status: s.status,
            institutionId: s.institutionId,
            institutionName: s.institutionName ?? "Institution",
            courseId: assignment.courseId,
            courseName: assignment.courseName,
            startDate: "",
            endDate: "",
          });
        }
      }
    }
    return Array.from(byId.values());
  }, [batches, assignment, initialScopeBatches]);

  const [initial] = useState<Initial>(() => initialOf(assignment));
  const [courseId, setCourseId] = useState(() => assignment?.courseId ?? "");
  const [selectedInstitutionIds, setSelectedInstitutionIds] = useState<string[]>(() => initialInstitutionIds);
  const [selectedBatchIds, setSelectedBatchIds] = useState<string[]>(() => initialBatchIds);
  const [addedBatchIds, setAddedBatchIds] = useState<string[]>([]);
  const [batchFailures, setBatchFailures] = useState<Record<string, string>>({});
  const [scopeEdited, setScopeEdited] = useState(false);

  const [title, setTitle] = useState(initial.title);
  const [description, setDescription] = useState(initial.description);
  const [maxMarks, setMaxMarks] = useState(initial.maxMarks);
  const [marksTried, setMarksTried] = useState(false);
  const [contentTried, setContentTried] = useState(false);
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
    scopeEdited;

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
    const lockedInstIds = courseInstitutions
      .filter((inst) => inst.batches.some((b) => lockedBatchIds.has(b.id)))
      .map((inst) => inst.id);
    const mergedInstIds = Array.from(new Set([...nextInstIds, ...lockedInstIds]));
    setSelectedInstitutionIds(mergedInstIds);
    const nextInstSet = new Set(mergedInstIds);
    const allowedBatches = new Set(
      courseInstitutions.filter((inst) => nextInstSet.has(inst.id)).flatMap((inst) => inst.batches.map((b) => b.id))
    );
    setSelectedBatchIds((prev) =>
      Array.from(new Set([...prev.filter((id) => allowedBatches.has(id)), ...lockedBatchIds]))
    );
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
    if (!next && lockedBatchIds.has(batchId)) return;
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
      .filter((id) => !addedBatchIds.includes(id) && !lockedBatchIds.has(id));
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

  const toggleAllBatches = (next: boolean) => {
    setScopeEdited(true);
    const ids = eligibleBatchIds.filter((id) => !addedBatchIds.includes(id) && !lockedBatchIds.has(id));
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

  // Same checks as the shared dropzone had: non-empty, within the size limit, allowed extension.
  const handleFileCandidate = (candidate: File | null) => {
    if (!candidate) return;
    if (candidate.size === 0) return setFileError("This file appears to be empty. Choose a non-empty file.");
    if (candidate.size > MAX_ATTACHMENT_BYTES) {
      return setFileError(`The attachment must be ${formatFileSize(MAX_ATTACHMENT_BYTES)} or smaller.`);
    }
    const ext = candidate.name.includes(".") ? `.${candidate.name.split(".").pop()!.toLowerCase()}` : "";
    if (!ATTACHMENT_EXTENSIONS.includes(ext)) {
      return setFileError(`Unsupported file format. Allowed: ${ATTACHMENT_FORMATS}.`);
    }
    setFileError("");
    setFile(candidate);
  };

  const scopeState: "loading" | "error" | "empty" | "ready" = loadingBatches
    ? "loading"
    : batchesError
      ? "error"
      : !editing && eligible.length === 0
        ? "empty"
        : "ready";

  const hasContent = Boolean(description.trim()) || Boolean(file) || Boolean(assignment?.attachmentName);
  // Backend contract: decimal 0.01–100000, stored as NUMERIC(7,2), so at most 2 decimal places.
  const marksLockedOrIdle = editing && (assignment!.evaluatedCount ?? 0) > 0;
  const marksText = maxMarks.trim();
  const marksNumber = Number(marksText);
  const marksFormatOk = /^(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(marksText);
  const marksValid = marksFormatOk && Number.isFinite(marksNumber) && marksNumber >= 0.01 && marksNumber <= 100000;
  const marksError = (() => {
    if (marksLockedOrIdle) return undefined;
    if (!marksText) return marksTried ? "Enter the maximum marks." : undefined;
    if (marksText.startsWith("-")) return "Maximum marks cannot be negative. Enter a value between 0.01 and 100,000.";
    if (!marksFormatOk) return "Enter a number between 0.01 and 100,000 with up to 2 decimal places.";
    if (marksNumber < 0.01) return "Maximum marks must be at least 0.01.";
    if (marksNumber > 100000) return "Maximum marks cannot exceed 100,000.";
    return undefined;
  })();
  // The dates of the chosen batches: the assignment can only open on or after the latest start and on or before the
  // earliest end (batches without known dates, e.g. ones kept from an earlier save, do not narrow it).
  const batchWindow = (() => {
    let start = "";
    let end = "";
    for (const id of selectedBatchIds) {
      const row = eligible.find((b) => b.id === id);
      if (!row) continue;
      if (row.startDate && row.startDate > start) start = row.startDate;
      if (row.endDate && (!end || row.endDate < end)) end = row.endDate;
    }
    return { start, end };
  })();
  const startError = !startDate
    ? undefined
    : batchWindow.start && startDate < batchWindow.start
      ? `The assignment cannot open before the batch starts on ${formatDateOnly(batchWindow.start)}.`
      : batchWindow.end && startDate > batchWindow.end
        ? `The assignment cannot open after the batch ends on ${formatDateOnly(batchWindow.end)}.`
        : undefined;
  const scheduledStart = joinLocal(startDate, startTime, "00:00");
  const scheduledEnd = joinLocal(endDate, endTime, "23:59");
  const datesValid = !scheduledStart || !scheduledEnd || scheduledEnd >= scheduledStart;

  const published = editing && assignment!.status !== "DRAFT";
  const marksLocked = editing && (assignment!.evaluatedCount ?? 0) > 0;

  const submit = async (status: "DRAFT" | "PUBLISHED") => {
    if (saving || submittingRef.current) return;
    setError("");

    if (!editing && !activeCourseId) return setError("Choose a course.");
    if (activeInstitutionIds.length === 0) return setError("Select at least one institution.");
    if (targetBatchIds.length === 0) return setError("Select at least one batch.");
    if (title.trim().length < 2) return setError("Enter an assignment title of at least 2 characters.");
    if (!marksValid) {
      setMarksTried(true);
      return setError("Maximum marks must be between 0.01 and 100,000.");
    }
    if (startError) return setError(startError);
    if (!datesValid) return setError("The due date cannot be earlier than the availability date.");
    if (status === "PUBLISHED" && !hasContent) {
      // Shown on the content group itself, where the two fields are, rather than in the page-level banner.
      setContentTried(true);
      document.getElementById("asg-desc")?.focus();
      return;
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
          batchIds: targetBatchIds,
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

  const controlClass = "h-9 rounded-[6px] text-[14px] max-sm:min-h-11 max-sm:text-base";
  const btn = "min-w-[96px] max-sm:flex-1 px-4 active:translate-y-px motion-reduce:active:translate-y-0";
  const primaryDisabled =
    "disabled:border disabled:border-[#CBD5E1] disabled:bg-[#E2E8F0] disabled:text-[#475569] disabled:opacity-100";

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
          className={cn(btn, primaryDisabled)}
        >
          Save changes
        </Button>
      ) : (
        <Button
          type="button"
          onClick={() => void submit("PUBLISHED")}
          isLoading={saving}
          disabled={saving || scopeState !== "ready"}
          className={cn(btn, primaryDisabled)}
        >
          Publish assignment
        </Button>
      )}
    </>
  );

  // Layout follows the width of the content area (viewport minus sidebar), not the viewport.
  const twoColumn = layoutWidth >= 960;

  const scopeError = (message?: string) =>
    message ? (
      <p role="alert" className="form-reveal text-[12px] font-medium leading-4 text-destructive">
        {message}
      </p>
    ) : null;

  const showContentError = contentTried && !hasContent;

  const totalSelected = targetBatchIds.length;
  const selectedInstitutionTotal = new Set(
    visibleInstitutions.filter((i) => i.batches.some((b) => targetBatchIds.includes(b.id))).map((i) => i.id)
  ).size;

  const detailsCard = (
    <FormCard compact id="asg-sec-details" title="Assignment details">
      <FormField id="asg-title" label="Assignment title" required>
        {(p) => (
          <Input
            id={p.id}
            placeholder="e.g. Week 3 Python practice worksheet"
            className={controlClass}
            value={title}
            maxLength={200}
            disabled={saving}
            onChange={(e) => setTitle(e.target.value)}
          />
        )}
      </FormField>

      <div
        role="group"
        aria-labelledby="asg-content-title"
        className={cn(
          "space-y-4 rounded-[10px] border p-4 transition-colors",
          showContentError ? "border-red-300 bg-red-50/50" : hasContent ? "border-emerald-200 bg-emerald-50/40" : "border-[#E5E7EB] bg-[#FAFBFC]"
        )}
      >
        <div className="space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
            <h3 id="asg-content-title" className="text-[14px] font-semibold leading-5 text-[#0F172A]">
              Assignment content
            </h3>
            <span
              className={cn(
                "inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11.5px] font-medium",
                hasContent ? "bg-emerald-100 text-emerald-800" : showContentError ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-800"
              )}
            >
              {hasContent ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> : <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />}
              {hasContent ? "Content added" : "Instructions or document required"}
            </span>
          </div>
          <p className="text-[12.5px] leading-[18px] text-[#64748B]">
            Add instructions, upload a document, or both. At least one is needed to publish; a draft can be saved without either.
          </p>
        </div>

        <FormField id="asg-desc" label="Instructions">
          {(p) => (
            <Textarea
              id={p.id}
              rows={5}
              placeholder="Describe the assignment task or submission guidelines"
              className="h-[104px] min-h-[96px] resize-y rounded-[6px] bg-white text-[14px] leading-5 max-sm:text-base"
              value={description}
              maxLength={5000}
              disabled={saving}
              onChange={(e) => setDescription(e.target.value)}
            />
          )}
        </FormField>

        <div className="flex items-center gap-3 text-[11.5px] font-semibold uppercase tracking-wider text-[#94A3B8]" aria-hidden="true">
          <span className="h-px flex-1 bg-[#E5E7EB]" />
          or
          <span className="h-px flex-1 bg-[#E5E7EB]" />
        </div>

        <AttachmentField
          id="asg-file"
          label="Document"
          file={file}
          existing={
            assignment?.attachmentName
              ? { name: assignment.attachmentName, sizeBytes: assignment.attachmentSizeBytes }
              : null
          }
          fileIcon={FileText}
          onFile={handleFileCandidate}
          onRemove={() => {
            setFileError("");
            setFile(null);
          }}
          saving={saving}
          uploadProgress={progress ?? 0}
          error={fileError}
          accept={ATTACHMENT_EXTENSIONS}
          supportedText={`${ATTACHMENT_FORMATS} · Max ${formatFileSize(MAX_ATTACHMENT_BYTES)}`}
          hint={editing && assignment!.attachmentName ? "Choosing a new file replaces the current attachment." : undefined}
          savingLabel="Saving assignment…"
        />

        {showContentError && (
          <p role="alert" className="form-reveal flex items-start gap-1.5 text-[12.5px] font-medium leading-4 text-red-700">
            <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Add instructions or upload a document to publish. At least one is required.
          </p>
        )}
      </div>

      <div className="border-t border-[#F1F5F9] pt-4">
        <FormField
          id="asg-max"
          label="Maximum marks"
          required
          error={marksError}
          hint={marksLocked ? "Marks recorded, so this value is locked." : "Between 0.01 and 100,000, up to 2 decimal places."}
        >
          {(p) => (
            <Input
              id={p.id}
              aria-describedby={p.describedBy}
              aria-invalid={p.invalid}
              error={p.invalid}
              className={cn(controlClass, "w-36 tabular-nums")}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              placeholder="e.g. 100"
              value={maxMarks}
              disabled={saving || marksLocked}
              onChange={(e) => setMaxMarks(e.target.value)}
            />
          )}
        </FormField>
      </div>
    </FormCard>
  );

  const scheduleSection = (
    <div role="group" aria-labelledby="asg-sec-schedule" className="space-y-4 rounded-[10px] border border-[#E5E7EB] bg-[#FAFBFC] p-4">
      <div>
        <h3 id="asg-sec-schedule" className="flex items-center gap-1.5 text-[14px] font-semibold leading-5 text-[#0F172A]">
          <CalendarClock className="h-4 w-4 text-[#64748B]" aria-hidden="true" />
          Schedule
        </h3>
        <p className="mt-0.5 text-[12.5px] leading-[18px] text-[#64748B]">
          Optional. Leave empty to make the assignment available immediately with no due date.
        </p>
      </div>
      <FormField id="asg-start-date" label="Available from" error={startError}>
        {(p) => (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
            <DatePicker
              id={p.id}
              value={startDate}
              onChange={(next) => {
                setStartDate(next);
                if (!next) setStartTime("");
              }}
              placeholder="Select a date"
              clearable
              min={batchWindow.start || undefined}
              max={[endDate, batchWindow.end].filter(Boolean).sort()[0] || undefined}
              invalid={Boolean(startError)}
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
        )}
      </FormField>

      <FormField
        id="asg-end-date"
        label="Due date"
        error={!datesValid ? "The due date cannot be earlier than the availability date." : undefined}
      >
        {(p) => (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
            <DatePicker
              id={p.id}
              value={endDate}
              onChange={(next) => {
                setEndDate(next);
                if (!next) setEndTime("");
              }}
              placeholder="Select a date"
              clearable
              min={[startDate, batchWindow.start].filter(Boolean).sort().pop() || undefined}
              max={batchWindow.end || undefined}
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
        )}
      </FormField>
    </div>
  );

  const scopeCard = (
    <FormCard compact id="asg-sec-scope" title="Academic scope and schedule" className="[animation-delay:30ms]">
      {scopeState === "loading" ? (
        <div className="space-y-3" role="status" aria-label="Loading academic scope">
          <Skeleton className="h-9 w-full rounded-[6px]" />
          <Skeleton className="h-9 w-full rounded-[6px]" />
          <Skeleton className="h-24 w-full rounded-[6px]" />
        </div>
      ) : (
        <>
          {editing ? (
            <div className="flex items-start gap-3">
              <span className="w-[84px] shrink-0 text-[13px] font-medium leading-5 text-[#64748B]">Course</span>
              <span className="min-w-0 flex-1 break-words text-[14px] font-medium leading-5 text-[#141413]">
                {assignment!.courseName}
              </span>
            </div>
          ) : courseOptions.length === 1 ? (
            <div className="flex items-start gap-3">
              <span className="w-[84px] shrink-0 text-[13px] font-medium leading-5 text-[#64748B]">Course</span>
              <span className="min-w-0 flex-1 break-words text-[14px] font-medium leading-5 text-[#141413]">
                {courseOptions[0].name}
              </span>
            </div>
          ) : (
          <FormField id="asg-course" label="Course" required>
            {(p) =>
              (
                <DropdownSelect
                  id={p.id}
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
              )
            }
          </FormField>
          )}

          {activeCourseId && courseInstitutions.length > 0 && (
            <InstitutionPanel
              institutions={courseInstitutions}
              selectedIds={activeInstitutionIds}
              locked={courseInstitutions.length === 1}
              disabled={saving}
              onChange={handleInstitutionsChange}
            />
          )}

          {activeCourseId &&
            (courseInstitutions.length === 0 ? (
              <p className="rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-3 text-[13px] text-[#64748B]">
                {NO_ELIGIBLE_BATCHES_TEXT}
              </p>
            ) : (
              <BatchPanel
                institutions={visibleInstitutions}
                selected={new Set(selectedBatchIds)}
                added={new Set(addedBatchIds)}
                lockedIds={editing ? lockedBatchIds : undefined}
                lockedLabel="Has submissions"
                failures={batchFailures}
                disabled={saving}
                onToggleBatch={toggleBatch}
                onToggleInstitution={toggleInstitutionBatches}
                onToggleAll={toggleAllBatches}
              />
            ))}

          {activeCourseId && courseInstitutions.length > 0 && (
            <p
              className="text-[13px] font-medium tabular-nums text-[#475569]"
              aria-live="polite"
            >
              {totalSelected === 0
                ? "No batches selected"
                : `${selectedInstitutionTotal} ${selectedInstitutionTotal === 1 ? "institution" : "institutions"} · ${totalSelected} ${totalSelected === 1 ? "batch" : "batches"} selected`}
            </p>
          )}
        </>
      )}

      {scheduleSection}
    </FormCard>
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
          <p role="alert" className="form-reveal rounded-[8px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-700">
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
              className="shrink-0 gap-1 px-2.5"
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
            Assignments can only be created for active or upcoming batches, and none are assigned to you right now. Completed and ended batches are not offered.
          </div>
        )}

        {/* 55:45 on wide content, stacked otherwise; cards keep their natural heights. */}
        <div
          ref={layoutRef}
          className={cn("grid items-start gap-4", twoColumn ? "grid-cols-[minmax(0,11fr)_minmax(0,9fr)]" : "grid-cols-1")}
        >
          {detailsCard}
          {scopeCard}
        </div>

        {actionsContainer === undefined && <div className="flex flex-wrap justify-end gap-2.5 pt-1">{actions}</div>}
      </form>
      {actionsContainer ? createPortal(actions, actionsContainer) : null}
    </>
  );
}
