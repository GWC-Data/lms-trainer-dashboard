"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  FileSpreadsheet,
  ClipboardList,
  Info,
  Lock,
  Plus,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { FormCard } from "@/components/forms/FormCard";
import { FormField } from "@/components/forms/FormField";
import { Button } from "@/components/ui/Button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/Input";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import { Skeleton } from "@/components/ui/Skeleton";
import { Textarea } from "@/components/ui/textarea";
import { TimeInput, formatTime12 } from "@/components/ui/time-input";
import { BatchPanel, InstitutionPanel } from "@/features/academic/ModuleScopePanels";
import type { PanelInstitution } from "@/features/materials/BatchAssignmentPanel";
import { AssessmentQuestionsTable } from "@/features/workspace/AssessmentQuestionsTable";
import { QuestionEditorDialog, type QuestionSavePayload } from "@/features/workspace/QuestionEditorDialog";
import { QuestionViewDialog } from "@/features/workspace/QuestionViewDialog";
import { downloadAuthenticatedFile, listAll, mutate } from "@/features/workspace/api";
import { formatMarks } from "@/features/workspace/questionUtils";
import type { Row } from "@/features/workspace/resources";
import { useElementWidth } from "@/hooks/useElementWidth";
import { parseApiError } from "@/lib/apiErrors";
import { NO_ELIGIBLE_BATCHES_TEXT, isBatchEligibleForNewContent } from "@/lib/batchStatus";
import { APP_TIME_ZONE, dateOnly, endOfDayIso, formatDateOnly, startOfDayIso } from "@/lib/dateOnly";
import { cn } from "@/lib/utils";
import { apiClient } from "@/services/api/apiClient";
import assessmentsStyles from "./Assessments.module.css";
import { QuizImportDialog } from "./QuizImportDialog";

interface WizardValues {
  title: string;
  description: string;
  courseId: string;
  passingMarks: string;
  maxAttempts: string;
  durationMinutes: string;
  availableFrom: string;
  availableFromTime: string;
  deadline: string;
  deadlineTime: string;
}

type WizardErrors = Partial<Record<keyof WizardValues | "institutionIds" | "batchIds" | "form", string>>;

/** One question as the workbook parser returns it (POST /assessments/quiz-template/parse). */
interface ParsedQuizQuestion {
  questionText: string;
  type: string;
  marks: number;
  sequence: number;
  options?: Array<{ optionText: string; isCorrect: boolean }>;
  expectedAnswer?: string;
  explanation?: string;
}

interface DraftQuestionRow extends Row {
  id: string;
  persistedId?: string;
  questionText: string;
  type: string;
  marks: number;
  sequence: number;
  options?: Array<{ optionText: string; isCorrect: boolean }>;
  expectedAnswer?: string;
  explanation?: string;
}

interface ApiDetailItem {
  field?: string;
  message?: string;
}

interface DistributeResultItem {
  batchId: string;
  status: "CREATED" | "EXISTS" | "FAILED";
  message?: string;
}

const SERVER_FIELD: Record<string, keyof WizardValues | "batchIds"> = {
  title: "title",
  description: "description",
  courseId: "courseId",
  batchId: "batchIds",
  batchIds: "batchIds",
  passingMarks: "passingMarks",
  maxAttempts: "maxAttempts",
  durationMinutes: "durationMinutes",
  scheduledStart: "availableFrom",
  scheduledEnd: "deadline",
};

const emptyValues = (): WizardValues => ({
  title: "",
  description: "",
  courseId: "",
  passingMarks: "",
  maxAttempts: "1",
  durationMinutes: "",
  availableFrom: "",
  availableFromTime: "",
  deadline: "",
  deadlineTime: "",
});

const IST_OFFSET = "+05:30";

const istTimeFromIso = (value: unknown): string => {
  if (!value) return "";
  const d = new Date(String(value));
  if (Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: APP_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const h = parts.find((p) => p.type === "hour")?.value ?? "";
  const m = parts.find((p) => p.type === "minute")?.value ?? "";
  if (!h || !m) return "";
  const normalizedHour = h === "24" ? "00" : h;
  return `${normalizedHour}:${m}`;
};

const combineStartIso = (ymd: string, hhmm: string): string =>
  hhmm ? new Date(`${ymd}T${hhmm}:00.000${IST_OFFSET}`).toISOString() : startOfDayIso(ymd);

const combineEndIso = (ymd: string, hhmm: string): string =>
  hhmm ? new Date(`${ymd}T${hhmm}:59.999${IST_OFFSET}`).toISOString() : endOfDayIso(ymd);

const todayYmd = () => dateOnly(new Date().toISOString());
const toInt = (value: string) => (/^\d+$/.test(value.trim()) ? Number(value.trim()) : NaN);

const makeClientRequestId = (): string => {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `quiz-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
};

const extractExcelRowErrors = (cause: unknown): string[] => {
  const details = (cause as { response?: { data?: { error?: { details?: ApiDetailItem[] } } } })?.response?.data?.error
    ?.details;
  if (!Array.isArray(details)) return [];
  return details
    .filter((d) => d?.message && (!d.field || d.field === "file" || d.field.startsWith("questions")))
    .map((d) => String(d.message));
};

const scrollNearestContainerToTop = (el: HTMLElement | null) => {
  let cursor = el?.parentElement ?? null;
  while (cursor) {
    const style = window.getComputedStyle(cursor);
    if ((style.overflowY === "auto" || style.overflowY === "scroll") && cursor.scrollHeight > cursor.clientHeight) {
      cursor.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    cursor = cursor.parentElement;
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
};

let draftKeyCounter = 0;
const nextDraftQuestionId = () => {
  draftKeyCounter += 1;
  return `draft-q-${draftKeyCounter}`;
};

const mapServerQuestionToDraft = (q: Row): DraftQuestionRow => ({
  id: q.id ? String(q.id) : nextDraftQuestionId(),
  persistedId: q.id ? String(q.id) : undefined,
  questionText: String(q.questionText ?? ""),
  type: String(q.type ?? "MCQ"),
  marks: Number(q.marks ?? 1),
  sequence: Number(q.sequence ?? 1),
  options: Array.isArray(q.options)
    ? (q.options as Array<Record<string, unknown>>).map((o) => ({
        optionText: String(o.optionText ?? ""),
        isCorrect: o.isCorrect === true,
      }))
    : undefined,
  expectedAnswer: q.expectedAnswer ? String(q.expectedAnswer) : undefined,
  explanation: q.explanation ? String(q.explanation) : undefined,
});

const valuesFromQuiz = (quiz: Row): WizardValues => {
  const startYmd = dateOnly(quiz.scheduledStart);
  const endYmd = dateOnly(quiz.scheduledEnd);
  const startTime = istTimeFromIso(quiz.scheduledStart);
  const endTime = istTimeFromIso(quiz.scheduledEnd);

  return {
    title: String(quiz.title ?? ""),
    description: String(quiz.description ?? ""),
    courseId: String(quiz.courseId ?? ""),
    passingMarks: quiz.passingMarks != null && Number(quiz.passingMarks) > 0 ? String(roundUpPassing(Number(quiz.passingMarks))) : "",
    maxAttempts: String(quiz.maxAttempts ?? "1"),
    durationMinutes: quiz.durationMinutes == null ? "" : String(quiz.durationMinutes),
    availableFrom: startYmd,
    availableFromTime: startTime && startTime !== "00:00" ? startTime : "",
    deadline: endYmd,
    deadlineTime: endTime && endTime !== "23:59" ? endTime : "",
  };
};

/*
 * Question marks may be decimal (NUMERIC(6,2), minimum 0.25), so the total can be too, but a quiz's PASSING marks are a
 * whole number from 1 up to the total (the server enforces the same: integer, not above the total). A result passes
 * when obtained >= passing marks.
 */
const WHOLE_NUMBER = /^\d+$/;

/** Parsed passing marks, or null while the text is empty or not a whole number of at least 1. */
const parsePassingMarks = (raw: string): number | null => {
  const t = raw.trim();
  if (!WHOLE_NUMBER.test(t)) return null;
  const n = Number(t);
  return Number.isSafeInteger(n) && n >= 1 ? n : null;
};

/** A saved decimal passing mark (from before the whole-number rule) rounds up: 3.5 -> 4. */
const roundUpPassing = (n: number): number => Math.ceil(n - 1e-9);

/** Largest whole passing mark a quiz of this total can have (a total of 7.5 allows up to 7). */
const maxWholePassing = (totalMarks: number): number => Math.floor(totalMarks + 1e-9);

/** Math.ceil(total x pct / 100), kept within 1..total. Null when the total is below 1 (no whole mark fits). */
const defaultPassingMarks = (totalMarks: number, pct: number): number | null => {
  const max = maxWholePassing(totalMarks);
  if (max < 1) return null;
  return Math.min(max, Math.max(1, Math.ceil((totalMarks * pct) / 100 - 1e-9)));
};

const formatPercent = (n: number) => `${Number(n.toFixed(2))}%`;

const validatePassingMarksValue = (
  raw: string,
  totalMarks: number,
  targetStatus: "DRAFT" | "PUBLISHED"
): string | undefined => {
  const trimmed = raw.trim();
  if (!trimmed) {
    return targetStatus === "PUBLISHED" ? "Enter passing marks before publishing." : undefined;
  }
  const max = maxWholePassing(totalMarks);
  const range = totalMarks > 0 ? (max >= 1 ? `between 1 and ${max}` : "of at least 1") : "of at least 1";
  if (trimmed.startsWith("-")) return `Passing marks cannot be negative. Enter a whole number ${range}.`;
  if (/^\d*[.,]\d*$/.test(trimmed) && trimmed !== "." && trimmed !== ",") {
    return "Passing marks must be a whole number (no decimals).";
  }
  if (!WHOLE_NUMBER.test(trimmed)) return `Enter a whole number ${range}.`;
  const num = Number(trimmed);
  if (!Number.isSafeInteger(num) || num < 1) return "Passing marks must be at least 1.";
  if (totalMarks > 0 && num > totalMarks) {
    return `Passing marks cannot exceed total marks (${formatMarks(totalMarks)}).`;
  }
  return undefined;
};

export interface CreateQuizWizardProps {
  quiz?: Row | null;
  initialQuestions?: Row[];
  /** Set to true while the wizard holds unsaved changes (read by the page-level discard guard). */
  dirtyRef?: { current: boolean };
  /** Reports the unsaved-changes state to the shared leave guard (browser-back / refresh protection). */
  onDirtyChange?: (dirty: boolean) => void;
  onCancel?: () => void;
  onSaved: () => void;
}

export function CreateQuizWizard({
  quiz = null,
  initialQuestions = [],
  dirtyRef,
  onDirtyChange,
  onSaved,
}: CreateQuizWizardProps) {
  const editing = Boolean(quiz);
  const quizStatus = String(quiz?.status ?? "");
  const isReadOnly = editing && quizStatus !== "DRAFT";
  const isCourseWideEdit = editing && !quiz?.batchId;
  const isClosedQuiz = editing && quizStatus === "CLOSED";
  const canEditScope = !editing || (!isCourseWideEdit && !isClosedQuiz);
  const formRef = useRef<HTMLFormElement>(null);
  const [layoutRef, layoutWidth] = useElementWidth<HTMLDivElement>();

  const initialScopeBatches = useMemo(() => {
    if (!quiz) return [];
    const raw = quiz.scopeBatches;
    if (Array.isArray(raw) && raw.length > 0) {
      return (raw as Array<Record<string, unknown>>).map((s) => ({
        id: String(s.id ?? ""),
        batchId: String(s.batchId ?? ""),
        batchName: String(s.batchName ?? "Batch"),
        institutionId: s.institutionId ? String(s.institutionId) : null,
        institutionName: s.institutionName ? String(s.institutionName) : null,
        status: String(s.status ?? quizStatus),
        hasActivity: Boolean(s.hasActivity),
      }));
    }
    return quiz.batchId
      ? [
          {
            id: String(quiz.id ?? ""),
            batchId: String(quiz.batchId),
            batchName: String(quiz.batchName ?? "Batch"),
            institutionId: quiz.institutionId ? String(quiz.institutionId) : null,
            institutionName: quiz.institutionName ? String(quiz.institutionName) : null,
            status: quizStatus,
            hasActivity: Boolean(quiz.hasActivity),
          },
        ]
      : [];
  }, [quiz, quizStatus]);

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

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [values, setValues] = useState<WizardValues>(() =>
    quiz ? valuesFromQuiz(quiz) : emptyValues()
  );
  const [errors, setErrors] = useState<WizardErrors>({});

  // Shared cached queries (`GET /batches`, `GET /courses` via listAll) supply courses, minScorePct, institutions, and batches.
  const [batches, setBatches] = useState<Row[]>([]);
  const [courses, setCourses] = useState<Row[]>([]);
  const [passingMarksTouched, setPassingMarksTouched] = useState(false);
  // Edit only: the decimal passing mark this quiz was saved with (before the whole-number rule), kept for the note.
  const [legacyDecimalPassing] = useState<number | null>(() => {
    const saved = quiz?.passingMarks == null ? NaN : Number(quiz.passingMarks);
    return Number.isFinite(saved) && !Number.isInteger(saved) ? saved : null;
  });
  const [loadingOptions, setLoadingOptions] = useState(!isCourseWideEdit);
  const [optionsError, setOptionsError] = useState("");
  const [optionsTick, setOptionsTick] = useState(0);

  // Course -> Institutions -> Batches state + partial-failure recovery state
  const [selectedInstitutionIds, setSelectedInstitutionIds] = useState<string[]>(() => initialInstitutionIds);
  const [selectedBatchIds, setSelectedBatchIds] = useState<string[]>(() => initialBatchIds);
  const [addedBatchIds, setAddedBatchIds] = useState<string[]>([]);
  const [batchFailures, setBatchFailures] = useState<Record<string, string>>({});

  // Step 2 question paper state (kept in draft state until Save as draft / Publish quiz)
  const [draftQuestions, setDraftQuestions] = useState<DraftQuestionRow[]>(() =>
    initialQuestions.map(mapServerQuestionToDraft)
  );
  const [questionModal, setQuestionModal] = useState<
    | { mode: "create"; row: null }
    | { mode: "edit"; row: DraftQuestionRow }
    | { mode: "view"; row: DraftQuestionRow }
    | null
  >(null);
  const [questionModalError, setQuestionModalError] = useState("");

  // Excel import state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [parsingWorkbook, setParsingWorkbook] = useState(false);
  const [fileError, setFileError] = useState("");
  const [excelErrors, setExcelErrors] = useState<string[]>([]);
  const [importOpen, setImportOpen] = useState(false);
  const [pendingImport, setPendingImport] = useState<ParsedQuizQuestion[] | null>(null);
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);

  // Submission & duplicate-prevention state
  const [savingMode, setSavingMode] = useState<"DRAFT" | "PUBLISHED" | null>(null);
  const submittingRef = useRef(false);
  const clientRequestIdRef = useRef<string>(makeClientRequestId());

  const saving = savingMode !== null;

  const goToStep = useCallback((nextStep: 1 | 2 | 3) => {
    setStep(nextStep);
    window.requestAnimationFrame(() => scrollNearestContainerToTop(formRef.current));
  }, []);

  // Load authorized non-cancelled batches + courses (for minScorePct default)
  useEffect(() => {
    if (isCourseWideEdit) return;
    let cancelled = false;
    setLoadingOptions(true);
    setOptionsError("");
    Promise.all([listAll("/batches"), listAll("/courses").catch(() => [] as Row[])])
      .then(([batchRows, courseRows]) => {
        if (cancelled) return;
        const eligibleRows = batchRows.filter(isBatchEligibleForNewContent);
        if (editing) {
          const byId = new Map<string, Row>();
          for (const b of eligibleRows) {
            byId.set(String(b.id ?? ""), b);
          }
          for (const s of initialScopeBatches) {
            if (!byId.has(s.batchId) && s.institutionId) {
              byId.set(s.batchId, {
                id: s.batchId,
                name: s.batchName,
                courseId: values.courseId,
                courseName: String(quiz?.courseName ?? "Course"),
                institutionId: s.institutionId,
                institutionName: s.institutionName ?? "Institution",
              } as Row);
            }
          }
          setBatches(Array.from(byId.values()));
        } else {
          setBatches(eligibleRows);
        }
        setCourses(courseRows);
      })
      .catch((cause) => {
        if (cancelled) return;
        setBatches([]);
        setCourses([]);
        setOptionsError(parseApiError(cause, "Unable to load your assigned courses and batches.").message);
      })
      .finally(() => {
        if (!cancelled) setLoadingOptions(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isCourseWideEdit, editing, optionsTick, initialScopeBatches, values.courseId, quiz?.courseName]);

  // Distinct courses taught by this trainer, keyed strictly by courseId.
  const courseOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const batch of batches) {
      const id = String(batch.courseId ?? "");
      if (id) map.set(id, String(batch.courseName ?? "Course"));
    }
    return Array.from(map, ([id, name]) => ({ id, name })).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
  }, [batches]);

  const activeCourseId = useMemo(() => {
    if (editing) return values.courseId;
    if (courseOptions.length === 1) return courseOptions[0].id;
    return courseOptions.some((c) => c.id === values.courseId) ? values.courseId : "";
  }, [editing, courseOptions, values.courseId]);

  // All institutions where the trainer teaches activeCourseId, with eligible batches grouped underneath.
  const courseInstitutions = useMemo<PanelInstitution[]>(() => {
    if (!activeCourseId) return [];
    const map = new Map<string, PanelInstitution>();
    for (const b of batches) {
      if (String(b.courseId ?? "") !== activeCourseId) continue;
      const institutionId = String(b.institutionId ?? "");
      const batchId = String(b.id ?? "");
      if (!institutionId || !batchId) continue;
      let group = map.get(institutionId);
      if (!group) {
        group = {
          id: institutionId,
          name: String(b.institutionName ?? "Institution"),
          batches: [],
        };
        map.set(institutionId, group);
      }
      group.batches.push({
        id: batchId,
        name: String(b.name ?? "Batch"),
        code: b.code ? String(b.code) : undefined,
      });
    }
    const groups = Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
    for (const g of groups) g.batches.sort((a, b) => a.name.localeCompare(b.name));
    return groups;
  }, [batches, activeCourseId]);

  // Automatically pick the sole institution when only one exists; otherwise track chosen institution IDs.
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

  // Selected batch IDs within the selected institutions that have not already succeeded in a partial retry.
  const targetBatchIds = useMemo(
    () => selectedBatchIds.filter((id) => eligibleBatchIds.includes(id) && !addedBatchIds.includes(id)),
    [selectedBatchIds, eligibleBatchIds, addedBatchIds]
  );

  // Auto-select the single eligible batch when the chosen course has only one batch total.
  useEffect(() => {
    const allCourseBatchIds = courseInstitutions.flatMap((i) => i.batches.map((b) => b.id));
    if (editing || allCourseBatchIds.length !== 1) return;
    const only = allCourseBatchIds[0];
    setSelectedBatchIds((prev) =>
      prev.length > 0 || addedBatchIds.includes(only) ? prev : [only]
    );
  }, [editing, courseInstitutions, addedBatchIds]);

  const scopeState: "loading" | "error" | "empty" | "ready" = isCourseWideEdit
    ? "ready"
    : loadingOptions
      ? "loading"
      : optionsError
        ? "error"
        : !editing && batches.length === 0
          ? "empty"
          : "ready";

  const selectedCourseName = useMemo(() => {
    if (editing) return String(quiz?.courseName ?? "").trim() || "Assigned course";
    return courseOptions.find((c) => c.id === activeCourseId)?.name ?? "";
  }, [editing, quiz?.courseName, courseOptions, activeCourseId]);

  const selectedGroups = useMemo(() => {
    const activeSet = new Set([...addedBatchIds, ...targetBatchIds]);
    return courseInstitutions
      .map((inst) => ({
        id: inst.id,
        name: inst.name,
        batches: inst.batches.filter((b) => activeSet.has(b.id)),
      }))
      .filter((inst) => inst.batches.length > 0);
  }, [courseInstitutions, addedBatchIds, targetBatchIds]);

  const selectedInstitutionCount = selectedGroups.length;
  const totalSelectedBatchCount = selectedGroups.reduce((n, g) => n + g.batches.length, 0);

  const sortedQuestions = useMemo(
    () => [...draftQuestions].sort((a, b) => Number(a.sequence) - Number(b.sequence)),
    [draftQuestions]
  );

  const calculatedTotalMarks = useMemo(
    () => sortedQuestions.reduce((sum, q) => sum + Number(q.marks || 0), 0),
    [sortedQuestions]
  );

  const courseMinScorePct = useMemo(() => {
    if (editing || !activeCourseId) return null;
    const course = courses.find((c) => String(c.id ?? "") === activeCourseId);
    if (!course || course.minScorePct == null || course.minScorePct === "") return null;
    const num = Number(course.minScorePct);
    return Number.isFinite(num) && num >= 0 ? num : null;
  }, [editing, courses, activeCourseId]);

  const coursePassTarget = useMemo(() => {
    if (editing || courseMinScorePct === null || calculatedTotalMarks <= 0) return null;
    return defaultPassingMarks(calculatedTotalMarks, courseMinScorePct);
  }, [editing, courseMinScorePct, calculatedTotalMarks]);

  const belowCoursePassMark = useMemo(() => {
    if (editing || coursePassTarget === null) return false;
    const entered = parsePassingMarks(values.passingMarks);
    return entered !== null && entered < coursePassTarget;
  }, [editing, coursePassTarget, values.passingMarks]);

  // In Create mode only, default/recompute passing marks from course minScorePct until manually edited.
  useEffect(() => {
    if (editing || passingMarksTouched) return;
    const nextValue = coursePassTarget !== null ? String(coursePassTarget) : "";
    setValues((prev) => (prev.passingMarks === nextValue ? prev : { ...prev, passingMarks: nextValue }));
  }, [editing, passingMarksTouched, coursePassTarget]);

  const passingPercentage = useMemo(() => {
    const num = parsePassingMarks(values.passingMarks);
    if (num === null || calculatedTotalMarks <= 0 || num > calculatedTotalMarks) return null;
    return (num / calculatedTotalMarks) * 100;
  }, [values.passingMarks, calculatedTotalMarks]);

  // Revalidate passing marks reactively whenever total question marks change (or on edit).
  useEffect(() => {
    if (isReadOnly || !values.passingMarks.trim()) return;
    const err = validatePassingMarksValue(values.passingMarks, calculatedTotalMarks, "PUBLISHED");
    setErrors((prev) => (prev.passingMarks === err ? prev : { ...prev, passingMarks: err }));
  }, [calculatedTotalMarks, values.passingMarks, isReadOnly]);

  const nextSequence = useMemo(() => {
    const maxSeq = sortedQuestions.reduce((max, q) => (q.sequence > max ? q.sequence : max), 0);
    return maxSeq + 1;
  }, [sortedQuestions]);

  const setField = (key: keyof WizardValues) => (value: string) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined, form: undefined }));
  };

  const handleCourseChange = (nextCourseId: string) => {
    setValues((prev) => ({ ...prev, courseId: nextCourseId }));
    setSelectedInstitutionIds([]);
    setSelectedBatchIds([]);
    setAddedBatchIds([]);
    setBatchFailures({});
    clientRequestIdRef.current = makeClientRequestId();
    setErrors((prev) => ({
      ...prev,
      courseId: undefined,
      institutionIds: undefined,
      batchIds: undefined,
      form: undefined,
    }));
  };

  const handleInstitutionsChange = (nextInstIds: string[]) => {
    const lockedInstIds = courseInstitutions
      .filter((inst) => inst.batches.some((b) => lockedBatchIds.has(b.id)))
      .map((inst) => inst.id);
    const mergedInstIds = Array.from(new Set([...nextInstIds, ...lockedInstIds]));
    setSelectedInstitutionIds(mergedInstIds);
    const nextInstSet = new Set(mergedInstIds);
    const allowedBatchIds = new Set(
      courseInstitutions.filter((inst) => nextInstSet.has(inst.id)).flatMap((inst) => inst.batches.map((b) => b.id))
    );
    setSelectedBatchIds((prev) =>
      Array.from(new Set([...prev.filter((bId) => allowedBatchIds.has(bId)), ...lockedBatchIds]))
    );
    setBatchFailures((prev) => {
      const next: Record<string, string> = {};
      for (const [bId, msg] of Object.entries(prev)) {
        if (allowedBatchIds.has(bId)) next[bId] = msg;
      }
      return next;
    });
    setErrors((prev) => ({ ...prev, institutionIds: undefined, batchIds: undefined, form: undefined }));
  };

  const toggleBatch = (batchId: string, next: boolean) => {
    if (!next && lockedBatchIds.has(batchId)) return;
    setSelectedBatchIds((prev) =>
      next ? (prev.includes(batchId) ? prev : [...prev, batchId]) : prev.filter((id) => id !== batchId)
    );
    setBatchFailures((prev) => {
      if (!prev[batchId]) return prev;
      const copy = { ...prev };
      delete copy[batchId];
      return copy;
    });
    setErrors((prev) => ({ ...prev, batchIds: undefined, form: undefined }));
  };

  const toggleInstitutionBatches = (institutionId: string, next: boolean) => {
    const ids = (courseInstitutions.find((i) => i.id === institutionId)?.batches ?? [])
      .map((b) => b.id)
      .filter((id) => !addedBatchIds.includes(id) && !lockedBatchIds.has(id));
    setSelectedBatchIds((prev) =>
      next ? Array.from(new Set([...prev, ...ids])) : prev.filter((id) => !ids.includes(id))
    );
    setBatchFailures((prev) => {
      const copy = { ...prev };
      let changed = false;
      for (const id of ids) {
        if (copy[id]) {
          delete copy[id];
          changed = true;
        }
      }
      return changed ? copy : prev;
    });
    setErrors((prev) => ({ ...prev, batchIds: undefined, form: undefined }));
  };

  const toggleAllBatches = (next: boolean) => {
    const ids = eligibleBatchIds.filter((id) => !addedBatchIds.includes(id) && !lockedBatchIds.has(id));
    setSelectedBatchIds((prev) =>
      next ? Array.from(new Set([...prev, ...ids])) : prev.filter((id) => !ids.includes(id))
    );
    setBatchFailures((prev) => {
      const copy = { ...prev };
      let changed = false;
      for (const id of ids) {
        if (copy[id]) {
          delete copy[id];
          changed = true;
        }
      }
      return changed ? copy : prev;
    });
    setErrors((prev) => ({ ...prev, batchIds: undefined, form: undefined }));
  };

  // The dates of the chosen batches: the quiz can only open on or after the latest start and on or before the earliest end.
  const batchWindow = useMemo(() => {
    let start = "";
    let end = "";
    for (const id of selectedBatchIds) {
      const row = batches.find((b) => String(b.id ?? "") === id);
      if (!row) continue;
      const rowStart = dateOnly(row.startDate);
      const rowEnd = dateOnly(row.endDate);
      if (rowStart && rowStart > start) start = rowStart;
      if (rowEnd && (!end || rowEnd < end)) end = rowEnd;
    }
    return { start, end };
  }, [batches, selectedBatchIds]);

  const validateStep1 = useCallback((): WizardErrors => {
    const next: WizardErrors = {};
    const title = values.title.trim();
    if (title.length < 2) next.title = "Enter a title of at least 2 characters.";
    else if (title.length > 200) next.title = "Keep the title within 200 characters.";
    if (values.description.length > 2000) {
      next.description = "Keep the description within 2000 characters.";
    }

    if (canEditScope) {
      if (!activeCourseId) next.courseId = "Choose a course.";
      else if (activeInstitutionIds.length === 0) {
        next.institutionIds = "Select at least one institution.";
      } else if (targetBatchIds.length === 0) {
        next.batchIds =
          eligibleBatchIds.length === 0
            ? "No active batch is assigned under the selected institutions."
            : "Select at least one batch to distribute this quiz.";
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

    if (values.availableFrom && batchWindow.start && values.availableFrom < batchWindow.start) {
      next.availableFrom = `The quiz cannot open before the batch starts on ${formatDateOnly(batchWindow.start)}.`;
    } else if (values.availableFrom && batchWindow.end && values.availableFrom > batchWindow.end) {
      next.availableFrom = `The quiz cannot open after the batch ends on ${formatDateOnly(batchWindow.end)}.`;
    }

    if (values.availableFrom && values.deadline) {
      if (values.deadline < values.availableFrom) {
        next.deadline = "The deadline cannot be before the available-from date.";
      } else {
        const startIso = combineStartIso(values.availableFrom, values.availableFromTime);
        const endIso = combineEndIso(values.deadline, values.deadlineTime);
        if (new Date(endIso) <= new Date(startIso)) {
          next.deadline = "The deadline must be after the available-from date and time.";
        }
      }
    }
    return next;
  }, [values, canEditScope, activeCourseId, activeInstitutionIds.length, targetBatchIds.length, eligibleBatchIds.length, batchWindow]);

  const validateFinal = (targetStatus: "DRAFT" | "PUBLISHED"): WizardErrors => {
    const next = validateStep1();
    if (targetStatus === "PUBLISHED" && sortedQuestions.length === 0) {
      next.form = "Add at least one question before publishing, or save this quiz as a draft.";
    }
    if (sortedQuestions.length > 0 || targetStatus === "PUBLISHED") {
      const passingError = validatePassingMarksValue(values.passingMarks, calculatedTotalMarks, targetStatus);
      if (passingError) next.passingMarks = passingError;
    }
    return next;
  };

  const handleStep1Next = () => {
    if (isReadOnly) {
      goToStep(2);
      return;
    }
    const found = validateStep1();
    setErrors(found);
    if (Object.keys(found).length === 0) {
      goToStep(2);
    }
  };

  const handleStep2Next = () => {
    setErrors((prev) => ({ ...prev, form: undefined }));
    goToStep(3);
  };

  const handleDownloadTemplate = async () => {
    if (downloadingTemplate || saving || isReadOnly) return;
    setDownloadingTemplate(true);
    try {
      await downloadAuthenticatedFile("/assessments/quiz-template", "Quiz_Template.xlsx");
    } catch (cause) {
      toast.error(parseApiError(cause, "Unable to download quiz template.").message);
    } finally {
      setDownloadingTemplate(false);
    }
  };

  const handleFileSelected = async (file: File) => {
    if (parsingWorkbook || saving || isReadOnly) return;
    setFileError("");
    setExcelErrors([]);
    setPendingImport(null);
    setErrors((prev) => ({ ...prev, form: undefined }));

    if (!file.name.toLowerCase().endsWith(".xlsx")) {
      setSelectedFile(null);
      setFileError("Only .xlsx workbooks matching the official quiz template are supported.");
      return;
    }

    setSelectedFile(file);
    setParsingWorkbook(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const response = await apiClient.post<{
        data?: {
          questions?: ParsedQuizQuestion[];
          questionCount?: number;
          totalMarks?: number;
        };
      }>("/assessments/quiz-template/parse", formData, {
        headers: { "Content-Type": undefined },
      });

      const parsed = response.data?.data?.questions ?? [];
      if (parsed.length === 0) {
        setFileError("No questions were found in the uploaded workbook.");
        return;
      }

      if (draftQuestions.length + parsed.length > 200) {
        setFileError("A quiz paper can contain at most 200 questions.");
        setSelectedFile(null);
        return;
      }

      // Parsed questions are only staged here; they join the paper when the trainer confirms the import.
      setPendingImport(parsed);
    } catch (cause) {
      const parsedErr = parseApiError(cause, "Unable to parse the uploaded quiz workbook.");
      const rowDetails = extractExcelRowErrors(cause);
      setExcelErrors(rowDetails);
      setFileError(parsedErr.message);
      setSelectedFile(null);
    } finally {
      setParsingWorkbook(false);
    }
  };

  const resetImport = () => {
    setSelectedFile(null);
    setFileError("");
    setExcelErrors([]);
    setPendingImport(null);
  };

  const confirmImport = () => {
    if (!pendingImport || pendingImport.length === 0 || isReadOnly) return;
    if (draftQuestions.length + pendingImport.length > 200) {
      setFileError("A quiz paper can contain at most 200 questions.");
      return;
    }
    const parsed = pendingImport;
    setDraftQuestions((prev) => {
      const usedSequences = new Set(prev.map((q) => Number(q.sequence)));
      let fallbackSeq = prev.reduce((max, q) => Math.max(max, Number(q.sequence)), 0) + 1;
      const mapped: DraftQuestionRow[] = parsed.map((q) => {
        let seq = Number(q.sequence);
        if (!Number.isInteger(seq) || seq < 1 || usedSequences.has(seq)) {
          while (usedSequences.has(fallbackSeq)) fallbackSeq += 1;
          seq = fallbackSeq;
        }
        usedSequences.add(seq);
        return {
          id: nextDraftQuestionId(),
          questionText: q.questionText,
          type: q.type,
          marks: Number(q.marks),
          sequence: seq,
          options: Array.isArray(q.options) ? q.options : undefined,
          expectedAnswer: q.expectedAnswer,
          explanation: q.explanation,
        };
      });
      return [...prev, ...mapped];
    });
    setImportOpen(false);
    resetImport();
    toast.success(`Imported ${parsed.length} ${parsed.length === 1 ? "question" : "questions"}.`);
  };

  const handleSaveDraftQuestion = async (payload: QuestionSavePayload) => {
    if (isReadOnly) return;
    setQuestionModalError("");
    const editingRow = questionModal?.mode === "edit" ? questionModal.row : null;

    const duplicate = draftQuestions.find(
      (q) => q.id !== editingRow?.id && Number(q.sequence) === Number(payload.sequence)
    );
    if (duplicate) {
      setQuestionModalError(
        `Sequence ${payload.sequence} is already used by another question in this quiz.`
      );
      return;
    }

    if (!editingRow && draftQuestions.length >= 200) {
      setQuestionModalError("A quiz paper can contain at most 200 questions.");
      return;
    }

    const nextRow: DraftQuestionRow = {
      id: editingRow ? editingRow.id : nextDraftQuestionId(),
      persistedId: editingRow?.persistedId,
      questionText: payload.questionText,
      type: payload.type,
      marks: Number(payload.marks),
      sequence: Number(payload.sequence),
      options: payload.options,
      expectedAnswer: payload.expectedAnswer,
      explanation: payload.explanation,
    };

    setDraftQuestions((prev) =>
      editingRow ? prev.map((q) => (q.id === editingRow.id ? nextRow : q)) : [...prev, nextRow]
    );
    setQuestionModal(null);
  };

  // Unsaved-change tracking for the page-level SweetAlert2 discard guard.
  const initialSnapshotRef = useRef({
    values: JSON.stringify(values),
    questions: JSON.stringify(
      draftQuestions.map((q) => [q.questionText, q.type, q.marks, q.sequence, q.options, q.expectedAnswer, q.explanation])
    ),
  });
  // A course with exactly one batch is auto-selected; that default is not a user change.
  const courseBatchIds = courseInstitutions.flatMap((i) => i.batches.map((b) => b.id));
  const autoSelectedBatchIds = !editing && courseBatchIds.length === 1 ? courseBatchIds : [];
  const scopeDirty = editing
    ? JSON.stringify([...targetBatchIds].sort()) !== JSON.stringify([...initialBatchIds].sort())
    : JSON.stringify(selectedBatchIds) !== JSON.stringify(autoSelectedBatchIds) ||
      (selectedInstitutionIds.length > 0 && courseInstitutions.length > 1);
  const isDirty =
    JSON.stringify(values) !== initialSnapshotRef.current.values ||
    scopeDirty ||
    JSON.stringify(
      draftQuestions.map((q) => [q.questionText, q.type, q.marks, q.sequence, q.options, q.expectedAnswer, q.explanation])
    ) !== initialSnapshotRef.current.questions;
  useEffect(() => {
    const unsaved = ((isDirty && !isReadOnly) || (isReadOnly && canEditScope && scopeDirty)) && savingMode === null;
    if (dirtyRef) dirtyRef.current = unsaved;
    onDirtyChange?.(unsaved);
  }, [dirtyRef, onDirtyChange, isDirty, isReadOnly, canEditScope, scopeDirty, savingMode]);
  useEffect(
    () => () => {
      if (dirtyRef) dirtyRef.current = false;
    },
    [dirtyRef]
  );

  const detailsValid = Object.keys(validateStep1()).length === 0;
  const questionsValid =
    sortedQuestions.length > 0 &&
    sortedQuestions.every((q) => q.questionText.trim().length > 0 && Number(q.marks) > 0);
  const passingValid = !validatePassingMarksValue(values.passingMarks, calculatedTotalMarks, "PUBLISHED");
  const canPublish = !isReadOnly && !saving && detailsValid && questionsValid && passingValid;

  const serializeQuestions = () =>
    sortedQuestions.map((q) => ({
      questionText: q.questionText,
      type: q.type,
      marks: Number(q.marks),
      sequence: Number(q.sequence),
      ...(q.options && q.options.length > 0 ? { options: q.options } : {}),
      ...(q.expectedAnswer ? { expectedAnswer: q.expectedAnswer } : {}),
      ...(q.explanation ? { explanation: q.explanation } : {}),
    }));

  const handleSaveScopeOnly = async () => {
    if (!editing || !quiz || !canEditScope || submittingRef.current || saving) return;
    if (activeInstitutionIds.length === 0) {
      setErrors((prev) => ({ ...prev, institutionIds: "Select at least one institution." }));
      return;
    }
    if (targetBatchIds.length === 0) {
      setErrors((prev) => ({ ...prev, batchIds: "Select at least one batch." }));
      return;
    }
    submittingRef.current = true;
    setSavingMode("PUBLISHED");
    try {
      await mutate("put", `/assessments/${encodeURIComponent(String(quiz.id))}`, {
        batchIds: targetBatchIds,
      });
      toast.success("Academic scope updated.");
      if (dirtyRef) dirtyRef.current = false;
      onDirtyChange?.(false);
      onSaved();
    } catch (cause) {
      const parsed = parseApiError(cause, "Could not update academic scope.");
      setErrors((prev) => ({ ...prev, form: parsed.message }));
    } finally {
      setSavingMode(null);
      submittingRef.current = false;
    }
  };

  const handleFinalSubmit = async (targetStatus: "DRAFT" | "PUBLISHED") => {
    if (isReadOnly || submittingRef.current || saving) return;

    const found = validateFinal(targetStatus);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      if (
        found.title ||
        found.description ||
        found.courseId ||
        found.institutionIds ||
        found.batchIds ||
        found.maxAttempts ||
        found.durationMinutes ||
        found.availableFrom ||
        found.deadline
      ) {
        goToStep(1);
      }
      return;
    }

    submittingRef.current = true;
    setSavingMode(targetStatus);
    try {
      const scheduledStart = values.availableFrom
        ? combineStartIso(values.availableFrom, values.availableFromTime)
        : undefined;
      const scheduledEnd = values.deadline
        ? combineEndIso(values.deadline, values.deadlineTime)
        : undefined;

      const trimmedPassing = values.passingMarks.trim();
      const hasValidPassing = parsePassingMarks(trimmedPassing) !== null;

      if (editing && quiz) {
        const quizId = String(quiz.id);
        if (sortedQuestions.length > 0) {
          await mutate("put", `/assessments/${encodeURIComponent(quizId)}/questions`, {
            questions: serializeQuestions(),
          });
        } else if (initialQuestions.length > 0) {
          for (const oldQ of initialQuestions) {
            if (oldQ.id) {
              await mutate("delete", `/assessment-questions/${encodeURIComponent(String(oldQ.id))}`);
            }
          }
        }

        await mutate("put", `/assessments/${encodeURIComponent(quizId)}`, {
          title: values.title.trim(),
          ...(values.description.trim() ? { description: values.description.trim() } : {}),
          maxAttempts: Number(values.maxAttempts),
          ...(values.durationMinutes.trim() ? { durationMinutes: Number(values.durationMinutes) } : {}),
          ...(scheduledStart ? { scheduledStart } : {}),
          ...(scheduledEnd ? { scheduledEnd } : {}),
          passingMarks: hasValidPassing ? Number(trimmedPassing) : 0,
          status: targetStatus,
          ...(canEditScope ? { batchIds: targetBatchIds } : {}),
        });

        toast.success(
          targetStatus === "PUBLISHED" ? "Quiz updated and published." : "Draft quiz saved."
        );
        onSaved();
        return;
      }

      const baseBody: Record<string, unknown> = {
        type: "QUIZ",
        courseId: activeCourseId,
        title: values.title.trim(),
        ...(values.description.trim() ? { description: values.description.trim() } : {}),
        maxAttempts: Number(values.maxAttempts),
        ...(values.durationMinutes.trim() ? { durationMinutes: Number(values.durationMinutes) } : {}),
        ...(scheduledStart ? { scheduledStart } : {}),
        ...(scheduledEnd ? { scheduledEnd } : {}),
        ...(hasValidPassing ? { passingMarks: Number(trimmedPassing) } : {}),
        status: targetStatus,
        clientRequestId: clientRequestIdRef.current,
        questions: serializeQuestions(),
      };

      if (targetBatchIds.length === 1) {
        await mutate("post", "/assessments", { ...baseBody, batchId: targetBatchIds[0] });
        toast.success(
          targetStatus === "PUBLISHED"
            ? `Quiz published with ${sortedQuestions.length} ${sortedQuestions.length === 1 ? "question" : "questions"}.`
            : sortedQuestions.length > 0
              ? `Quiz saved as a draft with ${sortedQuestions.length} ${sortedQuestions.length === 1 ? "question" : "questions"}.`
              : "Draft quiz saved."
        );
        onSaved();
        return;
      }

      setBatchFailures({});
      const res = await mutate("post", "/assessments/distribute", {
        ...baseBody,
        batchIds: targetBatchIds,
      });
      const outcome = res.data as unknown as { results?: DistributeResultItem[] };
      const results = outcome?.results ?? [];
      const okIds = results.filter((r) => r.status !== "FAILED").map((r) => r.batchId);
      const failed = results.filter((r) => r.status === "FAILED");

      if (failed.length === 0) {
        toast.success(
          targetStatus === "PUBLISHED"
            ? `Quiz published to ${okIds.length} batches.`
            : `Quiz saved as a draft for ${okIds.length} batches.`
        );
        onSaved();
        return;
      }

      setAddedBatchIds((prev) => Array.from(new Set([...prev, ...okIds])));
      setSelectedBatchIds((prev) => prev.filter((id) => !okIds.includes(id)));
      setBatchFailures(
        Object.fromEntries(failed.map((f) => [f.batchId, f.message || "Could not create quiz for this batch."]))
      );
      setErrors({
        batchIds:
          okIds.length > 0
            ? `Created for ${okIds.length} of ${targetBatchIds.length} batches. ${failed.length} failed — review the flagged batches and try again.`
            : "The quiz could not be created for any of the selected batches.",
        form:
          okIds.length > 0
            ? `Created for ${okIds.length} of ${targetBatchIds.length} batches. Retry will target only the remaining ${failed.length} failed batch(es).`
            : "The quiz could not be created for any of the selected batches.",
      });
      goToStep(1);
      if (okIds.length > 0) {
        toast.warning(`Quiz created for ${okIds.length} batches; ${failed.length} failed.`);
      }
    } catch (cause) {
      const parsed = parseApiError(cause, editing ? "Unable to save this quiz." : "Unable to create this quiz.");
      const mapped: WizardErrors = {};
      for (const [serverField, message] of Object.entries(parsed.fieldErrors)) {
        const formField = SERVER_FIELD[serverField];
        if (formField) mapped[formField] = message;
      }
      setErrors({ ...mapped, form: parsed.message });
      if (
        mapped.title ||
        mapped.description ||
        mapped.courseId ||
        mapped.batchIds ||
        mapped.maxAttempts ||
        mapped.durationMinutes ||
        mapped.availableFrom ||
        mapped.deadline
      ) {
        goToStep(1);
      }
    } finally {
      submittingRef.current = false;
      setSavingMode(null);
    }
  };

  const today = todayYmd();
  const steps = useMemo(
    () => [
      { id: 1 as const, label: "Quiz details", hint: "Configuration & scope" },
      { id: 2 as const, label: "Questions", hint: "Build the paper" },
      { id: 3 as const, label: isReadOnly ? "Summary" : "Review & publish", hint: isReadOnly ? "Read-only overview" : "Criteria & distribution" },
    ],
    [isReadOnly]
  );

  const twoColumn = layoutWidth >= 960;
  // Available from / Deadline sit side by side only when each date + time pair keeps a usable width.
  const availSideBySide = twoColumn ? layoutWidth >= 1180 : layoutWidth >= 640;
  const inputCls = "h-9 max-sm:min-h-11 rounded-[6px] text-[14px] max-sm:text-base";
  const linkBtnCls =
    "h-8 px-2.5 text-[13px] font-medium text-[#8C4438] hover:bg-[#FDF3F0] hover:text-[#8C4438]";
  const navBtnCls = "min-w-[96px] gap-1.5 px-4 max-sm:flex-1 active:translate-y-px motion-reduce:active:translate-y-0";
  const primaryDisabled =
    "disabled:border disabled:border-[#CBD5E1] disabled:bg-[#E2E8F0] disabled:text-[#475569] disabled:opacity-100";

  const formatPoint = (ymd: string, hhmm: string) =>
    `${formatDateOnly(ymd) || ymd}${hhmm ? ` · ${formatTime12(hhmm)}` : ""}`;
  const availableFromLabel = values.availableFrom
    ? formatPoint(values.availableFrom, values.availableFromTime)
    : "Available immediately";
  const deadlineLabel = values.deadline ? formatPoint(values.deadline, values.deadlineTime) : "No deadline";

  const questionCountLabel = `${sortedQuestions.length} ${sortedQuestions.length === 1 ? "question" : "questions"}`;
  const totalMarksLabel = `${formatMarks(calculatedTotalMarks)} ${calculatedTotalMarks === 1 ? "mark" : "marks"}`;

  const openAddQuestion = () => {
    setQuestionModalError("");
    setQuestionModal({ mode: "create", row: null });
  };

  const overviewItems: Array<{ label: string; value: string }> = [
    { label: "Course", value: selectedCourseName || "—" },
    { label: "Maximum attempts", value: values.maxAttempts },
    {
      label: "Duration",
      value: values.durationMinutes.trim() ? `${values.durationMinutes.trim()} min` : "No time limit",
    },
    { label: "Available from", value: availableFromLabel },
    { label: "Deadline", value: deadlineLabel },
  ];

  const stepIndex = steps.findIndex((s) => s.id === step);
  const currentStep = steps[stepIndex];

  const scopeError = (message?: string) =>
    message ? (
      <p role="alert" className="form-reveal text-[12px] font-medium leading-4 text-destructive">
        {message}
      </p>
    ) : null;

  const detailsCard = (
    <FormCard compact id="qw-details-heading" title="Quiz information">
      <FormField id="qw-title" label="Quiz title" required error={errors.title}>
        {(p) => (
          <Input
            id={p.id}
            aria-describedby={p.describedBy}
            aria-invalid={p.invalid}
            error={p.invalid}
            maxLength={200}
            disabled={isReadOnly || saving}
            value={values.title}
            onChange={(e) => setField("title")(e.target.value)}
            placeholder="e.g. Module 1 assessment quiz"
            className={inputCls}
          />
        )}
      </FormField>

      <FormField id="qw-desc" label="Description" optional error={errors.description}>
        {(p) => (
          <Textarea
            id={p.id}
            aria-describedby={p.describedBy}
            aria-invalid={p.invalid}
            error={p.invalid}
            rows={3}
            maxLength={2000}
            disabled={isReadOnly || saving}
            value={values.description}
            onChange={(e) => setField("description")(e.target.value)}
            placeholder="Optional summary or instructions for trainees"
            className="h-[80px] min-h-[76px] resize-y rounded-[6px] text-[14px] leading-5 max-sm:text-base"
          />
        )}
      </FormField>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FormField id="qw-attempts" label="Maximum attempts" required error={errors.maxAttempts}>
          {(p) => (
            <Input
              id={p.id}
              aria-describedby={p.describedBy}
              aria-invalid={p.invalid}
              error={p.invalid}
              inputMode="numeric"
              disabled={isReadOnly || saving}
              value={values.maxAttempts}
              onChange={(e) => setField("maxAttempts")(e.target.value)}
              className={cn(inputCls, "tabular-nums")}
            />
          )}
        </FormField>

        <FormField id="qw-duration" label="Duration (minutes)" optional error={errors.durationMinutes}>
          {(p) => (
            <Input
              id={p.id}
              aria-describedby={p.describedBy}
              aria-invalid={p.invalid}
              error={p.invalid}
              inputMode="numeric"
              disabled={isReadOnly || saving}
              value={values.durationMinutes}
              onChange={(e) => setField("durationMinutes")(e.target.value)}
              placeholder="No time limit"
              className={cn(inputCls, "tabular-nums")}
            />
          )}
        </FormField>
      </div>
    </FormCard>
  );

  const availabilityCard = (
    <FormCard
      compact
      id="qw-availability-heading"
      title="Availability"
      description={
        batchWindow.start
          ? `Optional. Leave empty to make the quiz available immediately with no deadline. The batch runs ${formatDateOnly(batchWindow.start)}${batchWindow.end ? ` to ${formatDateOnly(batchWindow.end)}` : ""}; the quiz can only open within those dates.`
          : "Optional. Leave empty to make the quiz available immediately with no deadline."
      }
      className="[animation-delay:50ms]"
    >
      <div className={cn("grid gap-4", availSideBySide ? "grid-cols-2" : "grid-cols-1")}>
      <FormField id="qw-from" label="Available from" error={errors.availableFrom}>
        {(p) => (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
            <DatePicker
              id={p.id}
              describedBy={p.describedBy}
              invalid={p.invalid}
              disabled={isReadOnly || saving}
              value={values.availableFrom}
              onChange={(v) => {
                setValues((prev) => ({
                  ...prev,
                  availableFrom: v,
                  availableFromTime: v ? prev.availableFromTime : "",
                  deadline: prev.deadline && v && prev.deadline < v ? "" : prev.deadline,
                  deadlineTime: prev.deadline && v && prev.deadline < v ? "" : prev.deadlineTime,
                }));
                setErrors((prev) => ({
                  ...prev,
                  availableFrom: undefined,
                  deadline: undefined,
                  form: undefined,
                }));
              }}
              min={
                [editing ? "" : today, batchWindow.start].filter(Boolean).sort().pop() || undefined
              }
              max={batchWindow.end || undefined}
              clearable={!isReadOnly}
              placeholder="Select a date"
            />
            <TimeInput
              id="qw-from-time"
              label="Available from time"
              disabled={isReadOnly || saving || !values.availableFrom}
              invalid={p.invalid}
              value={values.availableFromTime}
              onChange={setField("availableFromTime")}
              clearable={!isReadOnly}
              placeholder="12:00 AM"
            />
          </div>
        )}
      </FormField>

      <FormField id="qw-deadline" label="Deadline" error={errors.deadline}>
        {(p) => (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
            <DatePicker
              id={p.id}
              describedBy={p.describedBy}
              invalid={p.invalid}
              disabled={isReadOnly || saving}
              value={values.deadline}
              onChange={(v) => {
                setValues((prev) => ({
                  ...prev,
                  deadline: v,
                  deadlineTime: v ? prev.deadlineTime : "",
                }));
                setErrors((prev) => ({ ...prev, deadline: undefined, form: undefined }));
              }}
              min={[values.availableFrom || (editing ? "" : today), batchWindow.start].filter(Boolean).sort().pop() || undefined}
              max={batchWindow.end || undefined}
              clearable={!isReadOnly}
              placeholder="Select a date"
            />
            <TimeInput
              id="qw-deadline-time"
              label="Deadline time"
              disabled={isReadOnly || saving || !values.deadline}
              invalid={p.invalid}
              value={values.deadlineTime}
              onChange={setField("deadlineTime")}
              clearable={!isReadOnly}
              placeholder="11:59 PM"
            />
          </div>
        )}
      </FormField>
      </div>
    </FormCard>
  );

  const scopeCard = (
    <FormCard compact id="qw-scope-heading" title="Academic scope" className="[animation-delay:70ms]">
      {isCourseWideEdit ? (
        <div className="space-y-3">
          <dl className="divide-y divide-[#F1F5F9] rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3">
            <div className="flex items-start gap-3 py-2.5">
              <dt className="w-[84px] shrink-0 text-[13px] font-medium leading-5 text-[#64748B]">Course</dt>
              <dd className="min-w-0 flex-1 break-words text-[14px] font-medium leading-5 text-[#141413]">
                {selectedCourseName}
              </dd>
            </div>
            <div className="flex items-start gap-3 py-2.5">
              <dt className="w-[84px] shrink-0 text-[13px] font-medium leading-5 text-[#64748B]">Scope</dt>
              <dd className="min-w-0 flex-1 break-words text-[14px] font-medium leading-5 text-[#141413]">
                All institutions (course-wide)
              </dd>
            </div>
          </dl>
        </div>
      ) : scopeState === "loading" ? (
        <div className="space-y-3" role="status" aria-label="Loading assigned courses and batches">
          <Skeleton className="h-9 w-full rounded-[6px]" />
          <Skeleton className="h-9 w-full rounded-[6px]" />
          <Skeleton className="h-24 w-full rounded-[6px]" />
        </div>
      ) : scopeState === "error" ? (
        <div
          role="alert"
          className="flex flex-col items-start gap-2.5 rounded-[6px] border border-red-200 bg-red-50 px-3.5 py-3 text-[13px] text-red-700"
        >
          <p>{optionsError}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setOptionsTick((n) => n + 1)}
            className="bg-white px-3"
          >
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </Button>
        </div>
      ) : scopeState === "empty" ? (
        <div
          role="status"
          className="rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3.5 py-3 text-[13px] text-[#475569]"
        >
          <p className="font-medium text-[#142B49]">No active or upcoming batches</p>
          <p className="mt-0.5 text-[12px] text-[#64748B]">
            Quizzes can only be created for active or upcoming batches, and none are assigned to you right now. Completed and ended batches are not offered.
          </p>
        </div>
      ) : (
        <>
          {editing ? (
            <div className="flex items-start gap-3">
              <span className="w-[84px] shrink-0 text-[13px] font-medium leading-5 text-[#64748B]">Course</span>
              <span className="min-w-0 flex-1 break-words text-[14px] font-medium leading-5 text-[#141413]">
                {selectedCourseName}
              </span>
            </div>
          ) : (
          <FormField id="qw-course" label="Course" required error={errors.courseId}>
            {(p) =>
              courseOptions.length === 1 ? (
                <div
                  id={p.id}
                  className="rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-2 text-[14px] text-[#141413]"
                >
                  <span className="min-w-0 break-words font-medium">{courseOptions[0].name}</span>
                </div>
              ) : (
                <SearchableSelect
                  id={p.id}
                  describedBy={p.describedBy}
                  invalid={p.invalid}
                  disabled={saving}
                  value={activeCourseId}
                  onValueChange={handleCourseChange}
                  placeholder="Select a course"
                  searchPlaceholder="Search courses..."
                  emptyText="No matching courses."
                  options={courseOptions.map((c) => ({ value: c.id, label: c.name }))}
                />
              )
            }
          </FormField>
          )}

          {activeCourseId && courseInstitutions.length > 0 && (
            <div className="min-w-0 space-y-1.5">
              <InstitutionPanel
                institutions={courseInstitutions}
                selectedIds={activeInstitutionIds}
                locked={courseInstitutions.length === 1}
                disabled={saving || isClosedQuiz}
                invalid={Boolean(errors.institutionIds)}
                onChange={handleInstitutionsChange}
              />
              {scopeError(errors.institutionIds)}
            </div>
          )}

          {activeCourseId &&
            (courseInstitutions.length === 0 ? (
              <p className="rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-3 text-[13px] text-[#64748B]">
                {NO_ELIGIBLE_BATCHES_TEXT}
              </p>
            ) : (
              <div className="min-w-0 space-y-1.5">
                <BatchPanel
                  institutions={visibleInstitutions}
                  selected={new Set(selectedBatchIds)}
                  added={new Set(addedBatchIds)}
                  lockedIds={editing ? lockedBatchIds : undefined}
                  lockedLabel="Has submissions"
                  failures={batchFailures}
                  disabled={saving || isClosedQuiz}
                  invalid={Boolean(errors.batchIds)}
                  onToggleBatch={toggleBatch}
                  onToggleInstitution={toggleInstitutionBatches}
                  onToggleAll={toggleAllBatches}
                />
                {scopeError(errors.batchIds)}
              </div>
            ))}

          {activeCourseId && courseInstitutions.length > 0 && (
            <p
              className="rounded-[6px] bg-[#F8FAFC] px-3 py-2 text-[13px] font-medium tabular-nums text-[#142B49]"
              aria-live="polite"
            >
              {totalSelectedBatchCount === 0
                ? "No batches selected"
                : `${selectedInstitutionCount} ${selectedInstitutionCount === 1 ? "institution" : "institutions"} · ${totalSelectedBatchCount} ${totalSelectedBatchCount === 1 ? "batch" : "batches"} selected`}
            </p>
          )}
        </>
      )}
    </FormCard>
  );

  const paperActions = !isReadOnly && (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant="outline"
        onClick={() => setImportOpen(true)}
        disabled={saving}
        className="gap-1.5 px-3 text-[#142B49] max-sm:flex-1"
      >
        <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
        Import Excel
      </Button>
      <Button
        type="button"
        onClick={openAddQuestion}
        disabled={saving || sortedQuestions.length >= 200}
        className={cn("gap-1.5 px-3.5 max-sm:flex-1", primaryDisabled)}
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
        Add question
      </Button>
    </div>
  );

  const statTiles = [
    { label: "Total questions", value: String(sortedQuestions.length) },
    { label: "Total marks", value: formatMarks(calculatedTotalMarks) },
    { label: "Passing percentage", value: passingPercentage !== null ? formatPercent(passingPercentage) : "—" },
  ];

  return (
    <form ref={formRef} onSubmit={(e) => e.preventDefault()} noValidate className="flex w-full min-w-0 flex-col gap-4">
      {/* Stepper and footer are in normal document flow: no sticky or fixed layer, so nothing can scroll through a gap. */}
      <div>
        <nav aria-label="Quiz wizard steps" className="form-enter rounded-[8px] border border-[#E5E7EB] bg-white px-4 py-2.5">
          {/* Mobile: compact progress */}
          <div className="sm:hidden">
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-[14px] font-semibold text-[#142B49]">{currentStep.label}</p>
              <p className="text-[12px] font-medium tabular-nums text-[#64748B]">
                Step {step} of {steps.length}
              </p>
            </div>
            <div className="mt-2 flex gap-1.5" aria-hidden="true">
              {steps.map((item) => (
                <span key={item.id} className="relative h-1 flex-1 overflow-hidden rounded-full bg-[#E5E7EB]">
                  <span
                    className={cn(
                      "absolute inset-0 origin-left rounded-full bg-[#DE896A] transition-transform duration-200 ease-out motion-reduce:transition-none",
                      step >= item.id ? "scale-x-100" : "scale-x-0"
                    )}
                  />
                </span>
              ))}
            </div>
          </div>

          {/* Tablet / desktop */}
          <ol className="hidden items-center justify-center sm:flex">
            {steps.map((item, idx) => {
              const isCompleted = step > item.id;
              const isCurrent = step === item.id;
              const canJump = !saving && (isCompleted || editing);
              return (
                <li key={item.id} className="flex min-w-0 items-center">
                  <button
                    type="button"
                    disabled={!canJump}
                    onClick={() => {
                      if (canJump) goToStep(item.id);
                    }}
                    aria-current={isCurrent ? "step" : undefined}
                    className={cn(
                      "inline-flex min-w-0 items-center gap-2.5 rounded-[6px] py-0.5 pr-2 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] motion-reduce:transition-none",
                      canJump ? "cursor-pointer hover:bg-[#F8FAFC]" : "cursor-default"
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-[13px] font-semibold tabular-nums transition-[background-color,border-color,color,box-shadow] duration-200 motion-reduce:transition-none",
                        isCompleted
                          ? "border-[#DE896A] bg-[#DE896A] text-white"
                          : isCurrent
                            ? "border-[#DE896A] bg-white text-[#8C4438] shadow-[0_0_0_3px_rgba(222,137,106,0.18)]"
                            : "border-[#E5E7EB] bg-[#F8FAFC] text-[#64748B]"
                      )}
                    >
                      {isCompleted ? <Check className="form-pop h-3.5 w-3.5 stroke-[2.75]" aria-hidden="true" /> : item.id}
                    </span>
                    <span className="min-w-0">
                      <span
                        className={cn(
                          "block truncate text-[14px] leading-5 transition-colors duration-150",
                          isCurrent ? "font-semibold text-[#142B49]" : isCompleted ? "font-medium text-[#142B49]" : "font-medium text-[#64748B]"
                        )}
                      >
                        {item.label}
                      </span>
                      <span className="block truncate text-[12px] leading-4 text-[#64748B]">{item.hint}</span>
                    </span>
                  </button>
                  {idx < steps.length - 1 && (
                    <span aria-hidden="true" className="relative mx-3 h-0.5 w-8 shrink-0 overflow-hidden rounded-full bg-[#E5E7EB] lg:w-14">
                      <span
                        className={cn(
                          "absolute inset-0 origin-left bg-[#DE896A] transition-transform duration-200 ease-out motion-reduce:transition-none",
                          step > item.id ? "scale-x-100" : "scale-x-0"
                        )}
                      />
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </nav>
      </div>

      {isReadOnly && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-[8px] border border-amber-200 bg-amber-50/75 px-4 py-3 text-[13px] text-amber-900"
        >
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <span>
            This quiz is <strong>{String(quiz?.status ?? "").toLowerCase()}</strong> and is read-only. Details and questions cannot be modified after publishing.
          </span>
        </div>
      )}

      {errors.form && (
        <div
          role="alert"
          className="form-reveal flex items-start gap-2 rounded-[8px] border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errors.form}</span>
        </div>
      )}

      <div ref={layoutRef} className="min-w-0">
        {/* STEP 1: 60:40 — Quiz information + Availability | Academic scope */}
        {step === 1 && (
          <div
            key="step-1"
            className={cn(
              assessmentsStyles.stepPanelEnter,
              "grid items-start gap-4",
              twoColumn ? "grid-cols-[minmax(0,60fr)_minmax(0,40fr)]" : "grid-cols-1"
            )}
          >
            <div className="min-w-0 space-y-4">
              {detailsCard}
              {availabilityCard}
            </div>
            {scopeCard}
          </div>
        )}

        {/* STEP 2: Question-building workspace */}
        {step === 2 && (
          <div key="step-2" className={assessmentsStyles.stepPanelEnter}>
            {sortedQuestions.length === 0 ? (
              <section
                aria-label="Question paper"
                className="form-enter flex flex-col items-center gap-1 rounded-[8px] border border-[#E5E7EB] bg-white px-5 py-8 text-center"
              >
                <span
                  aria-hidden="true"
                  className="mb-2 flex h-10 w-10 items-center justify-center rounded-[6px] border border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]"
                >
                  <ClipboardList className="h-5 w-5 stroke-[1.75]" />
                </span>
                <h2 className="text-[16px] font-semibold leading-6 text-[#0F172A]">
                  {isReadOnly ? "No questions recorded" : "Build your question paper"}
                </h2>
                <p className="max-w-sm text-[13px] leading-5 text-[#64748B]">
                  {isReadOnly
                    ? "This quiz has no questions recorded."
                    : "Add questions one at a time, or import a prepared set from an Excel workbook."}
                </p>
                {!isReadOnly && <div className="mt-3">{paperActions}</div>}
              </section>
            ) : (
              <section aria-label="Question paper" className="form-enter overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F1F5F9] px-4 py-2.5">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <h2 className="text-[16px] font-semibold leading-6 text-[#0F172A]">Question paper</h2>
                    <div className="flex items-center gap-2 text-[12px] font-medium tabular-nums text-[#64748B]">
                      <span className="rounded-[4px] bg-[#F1F5F9] px-1.5 py-0.5">{questionCountLabel}</span>
                      <span className="rounded-[4px] bg-[#F1F5F9] px-1.5 py-0.5">{totalMarksLabel}</span>
                    </div>
                  </div>
                  {paperActions}
                </div>
                <AssessmentQuestionsTable
                  bare
                  removeIcon="trash"
                  rows={sortedQuestions}
                  loading={false}
                  hasParent
                  parentLabel="Quiz"
                  search=""
                  pageSize={10}
                  archiveLabel="Delete question"
                  canUpdate={!isReadOnly}
                  canDelete={!isReadOnly}
                  saving={saving}
                  onView={(row) => setQuestionModal({ mode: "view", row: row as DraftQuestionRow })}
                  onEdit={(row) => {
                    if (isReadOnly) return;
                    setQuestionModalError("");
                    setQuestionModal({ mode: "edit", row: row as DraftQuestionRow });
                  }}
                  onArchive={(row) => {
                    if (isReadOnly) return;
                    setDraftQuestions((prev) => prev.filter((q) => q.id !== String(row.id)));
                  }}
                />
              </section>
            )}
          </div>
        )}

        {/* STEP 3: Review & publish — summary, criteria, distribution, then the full paper */}
        {step === 3 && (
          <div key="step-3" className={`${assessmentsStyles.stepPanelEnter} space-y-4`}>
            <section aria-label="Quiz summary" className="form-enter min-w-0 rounded-[8px] border border-[#E5E7EB] bg-white">
              <div className="flex items-start justify-between gap-3 border-b border-[#F1F5F9] px-4 py-2.5">
                <div className="min-w-0">
                  <h2 className="break-words text-[16px] font-semibold leading-6 text-[#0F172A]">
                    {values.title.trim() || "Untitled quiz"}
                  </h2>
                  {values.description.trim() && (
                    <p className="mt-0.5 line-clamp-2 whitespace-pre-wrap break-words text-[13px] leading-5 text-[#64748B]">
                      {values.description.trim()}
                    </p>
                  )}
                </div>
                {!isReadOnly && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={saving}
                    onClick={() => goToStep(1)}
                    className={cn(linkBtnCls, "shrink-0")}
                  >
                    Edit details
                  </Button>
                )}
              </div>
              <dl className="grid grid-cols-1 gap-x-6 gap-y-3 p-4 min-[480px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
                {overviewItems.map((item) => (
                  <div key={item.label} className="min-w-0">
                    <dt className="text-[12px] font-medium leading-4 text-[#64748B]">{item.label}</dt>
                    <dd className="mt-1 break-words text-[14px] font-medium leading-5 text-[#142B49] tabular-nums">
                      {item.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>

            <div
              className={cn(
                "grid items-start gap-4",
                twoColumn ? "grid-cols-[minmax(0,3fr)_minmax(0,2fr)]" : "grid-cols-1"
              )}
            >
              <FormCard compact id="qw-criteria-heading" title="Assessment criteria" className="[animation-delay:50ms]">
                <dl className="flex flex-wrap divide-x divide-[#E5E7EB] rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC]">
                  {statTiles.map((cell) => (
                    <div key={cell.label} className="min-w-[96px] flex-1 px-3 py-2">
                      <dt className="text-[12px] leading-4 text-[#64748B]">{cell.label}</dt>
                      <dd className="mt-0.5 text-[16px] font-semibold leading-6 tabular-nums text-[#142B49]">{cell.value}</dd>
                    </div>
                  ))}
                </dl>

                {sortedQuestions.length > 0 ? (
                  <FormField
                    id="qw-passing"
                    label="Passing marks"
                    required
                    hint={
                      parsePassingMarks(values.passingMarks) !== null
                        ? `Trainees must score at least ${values.passingMarks.trim()} ${Number(values.passingMarks) === 1 ? "mark" : "marks"} to pass this quiz.`
                        : maxWholePassing(calculatedTotalMarks) >= 1
                          ? `Enter a whole number between 1 and ${maxWholePassing(calculatedTotalMarks)}.`
                          : "The total marks are below 1, so no whole-number passing mark fits. Add marks to your questions."
                    }
                    error={errors.passingMarks}
                  >
                    {(p) => (
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <Input
                            id={p.id}
                            aria-describedby={p.describedBy}
                            aria-invalid={p.invalid}
                            error={p.invalid}
                            type="number"
                            inputMode="numeric"
                            step={1}
                            min={1}
                            max={Math.max(1, maxWholePassing(calculatedTotalMarks))}
                            autoComplete="off"
                            placeholder="Enter marks"
                            disabled={isReadOnly || saving}
                            value={values.passingMarks}
                            onChange={(e) => {
                              setPassingMarksTouched(true);
                              setField("passingMarks")(e.target.value);
                            }}
                            className={cn(inputCls, "w-32 tabular-nums")}
                          />
                          <span className="text-[14px] text-[#64748B]">
                            out of <span className="font-medium tabular-nums text-[#142B49]">{formatMarks(calculatedTotalMarks)}</span> marks
                          </span>
                        </div>
                        {!editing && courseMinScorePct !== null && coursePassTarget !== null && (
                          <div className="space-y-1.5">
                            <p className="text-[12.5px] leading-[18px] text-[#64748B]">
                              Course pass mark is {formatMarks(courseMinScorePct)}% → {coursePassTarget} of{" "}
                              {formatMarks(calculatedTotalMarks)} (rounded up)
                            </p>
                            {belowCoursePassMark && (
                              <p
                                role="status"
                                className="inline-flex items-center gap-1.5 rounded-[6px] border border-amber-200 bg-amber-50 px-2.5 py-1 text-[12.5px] font-medium text-amber-800"
                              >
                                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
                                Below the course pass mark
                              </p>
                            )}
                          </div>
                        )}
                        {editing && legacyDecimalPassing !== null && (
                          <p role="status" className="inline-flex items-start gap-1.5 text-[12.5px] leading-[18px] text-amber-800">
                            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
                            <span>
                              This quiz was saved with a passing mark of {formatMarks(legacyDecimalPassing)}. Passing marks are now whole
                              numbers, so it is shown rounded up to {roundUpPassing(legacyDecimalPassing)}. Saving applies the new value.
                            </span>
                          </p>
                        )}
                        {passingPercentage !== null && (
                          <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-[#E5E7EB]">
                            <div
                              className="h-full rounded-full bg-[#DE896A] transition-[width] duration-200 ease-out motion-reduce:transition-none"
                              style={{ width: `${Math.min(100, passingPercentage)}%` }}
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </FormField>
                ) : (
                  <div className="flex flex-col items-start gap-2 rounded-[6px] border border-dashed border-[#CBD5E1] px-4 py-3.5">
                    <p className="text-[14px] font-medium text-[#142B49]">No questions added yet</p>
                    <p className="text-[13px] text-[#64748B]">
                      Add at least one question to publish. You can still save an empty draft.
                    </p>
                    {!isReadOnly && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => goToStep(2)}
                        disabled={saving}
                        className="gap-1.5 px-3"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        Add questions
                      </Button>
                    )}
                  </div>
                )}
              </FormCard>

              <section aria-labelledby="qw-distribution-heading" className="form-enter min-w-0 rounded-[8px] border border-[#E5E7EB] bg-white [animation-delay:70ms]">
                <div className="flex items-center justify-between gap-2 border-b border-[#F1F5F9] px-4 py-2.5">
                  <h2 id="qw-distribution-heading" className="text-[16px] font-semibold leading-6 text-[#0F172A]">
                    Distribution
                  </h2>
                  {canEditScope && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={saving}
                      onClick={() => goToStep(1)}
                      className={linkBtnCls}
                    >
                      Change selection
                    </Button>
                  )}
                </div>
                <div className="space-y-3 p-4">
                  {isCourseWideEdit ? (
                    <p className="text-[13px] text-[#475569]">All institutions (course-wide)</p>
                  ) : selectedGroups.length > 0 ? (
                    <>
                      <div className="flex items-center gap-2 text-[12px] font-medium tabular-nums text-[#64748B]">
                        <span className="rounded-[4px] bg-[#F1F5F9] px-1.5 py-0.5">
                          {selectedInstitutionCount} {selectedInstitutionCount === 1 ? "institution" : "institutions"}
                        </span>
                        <span className="rounded-[4px] bg-[#F1F5F9] px-1.5 py-0.5">
                          {totalSelectedBatchCount} {totalSelectedBatchCount === 1 ? "batch" : "batches"}
                        </span>
                      </div>
                      <ul className="max-h-[280px] divide-y divide-[#F1F5F9] overflow-y-auto rounded-[6px] border border-[#E5E7EB]">
                        {selectedGroups.map((group) => (
                          <li key={group.id} className="px-3 py-2.5">
                            <p className="flex items-start gap-2 text-[14px] font-semibold leading-5 text-[#142B49]">
                              <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
                              <span className="min-w-0 break-words">{group.name}</span>
                            </p>
                            <ul className="mt-1.5 flex flex-wrap gap-1.5 pl-6">
                              {group.batches.map((b) => (
                                <li
                                  key={b.id}
                                  className="max-w-full break-words rounded-[4px] bg-[#F1F5F9] px-2 py-0.5 text-[12.5px] leading-5 text-[#475569]"
                                >
                                  {b.name}
                                </li>
                              ))}
                            </ul>
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <p className="text-[13px] text-[#64748B]">No batches selected.</p>
                  )}
                  <p className="text-[12.5px] leading-5 text-[#64748B]">
                    Available only to eligible trainees in the selected batches, according to the configured schedule.
                  </p>
                </div>
              </section>
            </div>

            <section aria-label="Question paper" className="form-enter min-w-0 overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white [animation-delay:90ms]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F1F5F9] px-4 py-2.5">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h2 className="text-[16px] font-semibold leading-6 text-[#0F172A]">Question paper</h2>
                  <span className="text-[12px] font-medium tabular-nums text-[#64748B]">
                    {questionCountLabel} · {totalMarksLabel}
                  </span>
                </div>
                {!isReadOnly && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={saving}
                    onClick={() => goToStep(2)}
                    className={linkBtnCls}
                  >
                    Edit questions
                  </Button>
                )}
              </div>
              {sortedQuestions.length > 0 ? (
                <AssessmentQuestionsTable
                  bare
                  rows={sortedQuestions}
                  loading={false}
                  hasParent
                  parentLabel="Quiz"
                  search=""
                  pageSize={10}
                  hideActions
                  canUpdate={false}
                  canDelete={false}
                  saving={saving}
                />
              ) : (
                <p className="px-5 py-6 text-center text-[13px] text-[#64748B]">No questions added yet.</p>
              )}
            </section>
          </div>
        )}
      </div>

      {/* Navigation footer: in normal flow, so it never covers fields, messages or table rows */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 rounded-[8px] border border-[#E5E7EB] bg-white px-4 py-3">
        <p className="text-[13px] font-medium tabular-nums text-[#64748B] max-sm:hidden" aria-live="polite">
          Step {step} of {steps.length} · <span className="text-[#142B49]">{currentStep.label}</span>
        </p>
        <div className="flex flex-wrap items-center justify-end gap-2.5 max-sm:w-full max-sm:flex-nowrap">
          {step > 1 && (
            <Button
              type="button"
              variant="outline"
              onClick={() => goToStep(step === 3 ? 2 : 1)}
              disabled={saving}
              className={navBtnCls}
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
              Previous
            </Button>
          )}

          {step === 1 && (
            <>
              {isReadOnly && canEditScope && scopeDirty && (
                <Button
                  type="button"
                  onClick={() => void handleSaveScopeOnly()}
                  isLoading={saving}
                  disabled={saving}
                  className={cn(navBtnCls, primaryDisabled)}
                >
                  Save scope
                </Button>
              )}
              <Button
                type="button"
                onClick={handleStep1Next}
                disabled={!isReadOnly && scopeState !== "ready"}
                className={cn(navBtnCls, primaryDisabled)}
              >
                Next
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </Button>
            </>
          )}

          {step === 2 && (
            <Button type="button" onClick={handleStep2Next} disabled={parsingWorkbook} className={cn(navBtnCls, primaryDisabled)}>
              Next
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </Button>
          )}

          {step === 3 && isReadOnly && canEditScope && scopeDirty && (
            <Button
              type="button"
              onClick={() => void handleSaveScopeOnly()}
              isLoading={saving}
              disabled={saving}
              className={cn(navBtnCls, primaryDisabled)}
            >
              Save scope
            </Button>
          )}

          {step === 3 && !isReadOnly && (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={() => void handleFinalSubmit("DRAFT")}
                isLoading={savingMode === "DRAFT"}
                disabled={saving}
                className={navBtnCls}
              >
                Save as draft
              </Button>
              <Button
                type="button"
                onClick={() => void handleFinalSubmit("PUBLISHED")}
                isLoading={savingMode === "PUBLISHED"}
                disabled={!canPublish}
                className={cn(navBtnCls, primaryDisabled)}
              >
                Publish quiz
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Excel import dialog */}
      {!isReadOnly && (
        <QuizImportDialog
          open={importOpen}
          onOpenChange={(next) => {
            setImportOpen(next);
            if (!next) resetImport();
          }}
          file={selectedFile}
          parsing={parsingWorkbook}
          error={fileError}
          excelErrors={excelErrors}
          readySummary={
            pendingImport
              ? `${pendingImport.length} ${pendingImport.length === 1 ? "question" : "questions"} · ${formatMarks(pendingImport.reduce((n, q) => n + Number(q.marks || 0), 0))} marks ready`
              : undefined
          }
          downloadingTemplate={downloadingTemplate}
          onDownloadTemplate={() => void handleDownloadTemplate()}
          onFileSelected={(file) => void handleFileSelected(file)}
          onFileError={setFileError}
          onRemove={resetImport}
          canImport={Boolean(pendingImport && pendingImport.length > 0)}
          onImport={confirmImport}
        />
      )}

      {/* Question Preview Modal */}
      {questionModal?.mode === "view" && (
        <QuestionViewDialog
          open
          question={questionModal.row}
          assessmentTitle={values.title.trim() || "New quiz draft"}
          canUpdate={!isReadOnly}
          onClose={() => setQuestionModal(null)}
          onEdit={(row) => {
            if (isReadOnly) return;
            setQuestionModalError("");
            setQuestionModal({ mode: "edit", row: row as DraftQuestionRow });
          }}
        />
      )}

      {/* Question Create / Edit Modal */}
      {!isReadOnly && (questionModal?.mode === "create" || questionModal?.mode === "edit") && (
        <QuestionEditorDialog
          open
          mode={questionModal.mode}
          question={questionModal.row}
          assessmentTitle={values.title.trim() || "New quiz draft"}
          nextSequence={nextSequence}
          saving={false}
          serverError={questionModalError}
          onClose={() => {
            setQuestionModalError("");
            setQuestionModal(null);
          }}
          onSave={handleSaveDraftQuestion}
        />
      )}
    </form>
  );
}
