"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  FileSpreadsheet,
  FileText,
  Lock,
  Plus,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { Field } from "@/components/forms/Field";
import { Button } from "@/components/ui/Button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/Input";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import { Skeleton } from "@/components/ui/Skeleton";
import { Textarea } from "@/components/ui/textarea";
import { TimeInput, formatTime12 } from "@/components/ui/time-input";
import {
  BatchSelectionList,
  InstitutionMultiSelect,
  type PanelInstitution,
} from "@/features/materials/BatchAssignmentPanel";
import { AssessmentQuestionsTable } from "@/features/workspace/AssessmentQuestionsTable";
import { QuestionEditorDialog, type QuestionSavePayload } from "@/features/workspace/QuestionEditorDialog";
import { QuestionViewDialog } from "@/features/workspace/QuestionViewDialog";
import { downloadAuthenticatedFile, listAll, mutate } from "@/features/workspace/api";
import { formatMarks } from "@/features/workspace/questionUtils";
import type { Row } from "@/features/workspace/resources";
import { parseApiError } from "@/lib/apiErrors";
import { isBatchCancelled } from "@/lib/batchStatus";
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
    passingMarks: quiz.passingMarks != null && Number(quiz.passingMarks) > 0 ? formatMarks(quiz.passingMarks) : "",
    maxAttempts: String(quiz.maxAttempts ?? "1"),
    durationMinutes: quiz.durationMinutes == null ? "" : String(quiz.durationMinutes),
    availableFrom: startYmd,
    availableFromTime: startTime && startTime !== "00:00" ? startTime : "",
    deadline: endYmd,
    deadlineTime: endTime && endTime !== "23:59" ? endTime : "",
  };
};

const validatePassingMarksValue = (
  raw: string,
  totalMarks: number,
  targetStatus: "DRAFT" | "PUBLISHED"
): string | undefined => {
  const trimmed = raw.trim();
  if (!trimmed) {
    if (targetStatus === "PUBLISHED") {
      return "Enter passing marks greater than 0 before publishing.";
    }
    return undefined;
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num)) {
    return "Enter a valid number for passing marks.";
  }
  if (num <= 0) {
    return targetStatus === "PUBLISHED"
      ? "Passing marks must be greater than 0."
      : num < 0
        ? "Passing marks cannot be negative."
        : "Passing marks must be greater than 0.";
  }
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
  onCancel?: () => void;
  onSaved: () => void;
}

export function CreateQuizWizard({
  quiz = null,
  initialQuestions = [],
  dirtyRef,
  onSaved,
}: CreateQuizWizardProps) {
  const editing = Boolean(quiz);
  const isReadOnly = editing && String(quiz?.status ?? "") !== "DRAFT";
  const formRef = useRef<HTMLFormElement>(null);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [values, setValues] = useState<WizardValues>(() =>
    quiz ? valuesFromQuiz(quiz) : emptyValues()
  );
  const [errors, setErrors] = useState<WizardErrors>({});

  // Single shared query (`GET /batches`, cached 60s via listAll) supplies courses, institutions, and batches.
  const [batches, setBatches] = useState<Row[]>([]);
  const [loadingOptions, setLoadingOptions] = useState(!editing);
  const [optionsError, setOptionsError] = useState("");
  const [optionsTick, setOptionsTick] = useState(0);

  // Course -> Institutions -> Batches state + partial-failure recovery state (Create mode)
  const [selectedInstitutionIds, setSelectedInstitutionIds] = useState<string[]>([]);
  const [selectedBatchIds, setSelectedBatchIds] = useState<string[]>([]);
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

  // Load authorized non-cancelled batches once in Create mode
  useEffect(() => {
    if (editing) return;
    let cancelled = false;
    setLoadingOptions(true);
    setOptionsError("");
    listAll("/batches")
      .then((rows) => {
        if (cancelled) return;
        setBatches(rows.filter((b) => !isBatchCancelled(b)));
      })
      .catch((cause) => {
        if (cancelled) return;
        setBatches([]);
        setOptionsError(parseApiError(cause, "Unable to load your assigned courses and batches.").message);
      })
      .finally(() => {
        if (!cancelled) setLoadingOptions(false);
      });
    return () => {
      cancelled = true;
    };
  }, [editing, optionsTick]);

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

  const scopeState: "loading" | "error" | "empty" | "ready" = editing
    ? "ready"
    : loadingOptions
      ? "loading"
      : optionsError
        ? "error"
        : batches.length === 0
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

  const passingPercentage = useMemo(() => {
    if (calculatedTotalMarks <= 0 || !values.passingMarks.trim()) return null;
    const num = Number(values.passingMarks);
    if (!Number.isFinite(num) || num <= 0) return null;
    return Math.round((num / calculatedTotalMarks) * 1000) / 10;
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
    setSelectedInstitutionIds(nextInstIds);
    const nextInstSet = new Set(nextInstIds);
    const allowedBatchIds = new Set(
      courseInstitutions.filter((inst) => nextInstSet.has(inst.id)).flatMap((inst) => inst.batches.map((b) => b.id))
    );
    setSelectedBatchIds((prev) => prev.filter((bId) => allowedBatchIds.has(bId)));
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
      .filter((id) => !addedBatchIds.includes(id));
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

  const validateStep1 = useCallback((): WizardErrors => {
    const next: WizardErrors = {};
    const title = values.title.trim();
    if (title.length < 2) next.title = "Enter a title of at least 2 characters.";
    else if (title.length > 200) next.title = "Keep the title within 200 characters.";
    if (values.description.length > 2000) {
      next.description = "Keep the description within 2000 characters.";
    }

    if (!editing) {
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
  }, [values, editing, activeCourseId, activeInstitutionIds.length, targetBatchIds.length, eligibleBatchIds.length]);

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
  const isDirty =
    JSON.stringify(values) !== initialSnapshotRef.current.values ||
    JSON.stringify(selectedBatchIds) !== JSON.stringify(autoSelectedBatchIds) ||
    JSON.stringify(
      draftQuestions.map((q) => [q.questionText, q.type, q.marks, q.sequence, q.options, q.expectedAnswer, q.explanation])
    ) !== initialSnapshotRef.current.questions;
  useEffect(() => {
    if (dirtyRef) dirtyRef.current = isDirty && !isReadOnly && savingMode === null;
  }, [dirtyRef, isDirty, isReadOnly, savingMode]);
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
      const hasValidPassing =
        Boolean(trimmedPassing) && Number.isFinite(Number(trimmedPassing)) && Number(trimmedPassing) > 0;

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
      { id: 1 as const, label: "Quiz details" },
      { id: 2 as const, label: "Questions" },
      { id: 3 as const, label: isReadOnly ? "Summary" : "Review & publish" },
    ],
    [isReadOnly]
  );

  const cardCls = "min-w-0 rounded-[8px] border border-[#E5E7EB] bg-white p-[18px]";
  const headingCls = "text-[15px] font-semibold leading-5 text-[#142B49]";
  const inputCls = "h-9 max-sm:min-h-11 rounded-[6px] text-[13px] max-sm:text-base";
  const linkBtnCls =
    "h-7 px-2 text-[12px] font-medium text-[#8C4438] hover:bg-[#FDF3F0] hover:text-[#8C4438]";
  const navBtnCls = "h-9 max-sm:min-h-10 rounded-[6px] px-3.5 text-[13px] font-medium";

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

  return (
    <form ref={formRef} onSubmit={(e) => e.preventDefault()} noValidate className="flex w-full min-w-0 flex-col gap-4">
      {/* Compact sticky stepper */}
      <nav
        aria-label="Quiz wizard steps"
        className="sticky top-0 z-20 -my-1 bg-[#FDF1EE] py-2"
      >
        <ol className="flex w-full max-w-[560px] items-center gap-2">
          {steps.map((item, idx) => {
            const isCompleted = step > item.id;
            const isCurrent = step === item.id;
            const canJump = !saving && (isCompleted || editing);
            return (
              <li key={item.id} className={cn("flex min-w-0 items-center gap-2", idx < steps.length - 1 && "flex-1")}>
                <button
                  type="button"
                  disabled={!canJump}
                  onClick={() => {
                    if (canJump) goToStep(item.id);
                  }}
                  aria-current={isCurrent ? "step" : undefined}
                  className={cn(
                    "inline-flex min-w-0 items-center gap-2 rounded-[6px] py-0.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]",
                    canJump ? "cursor-pointer" : "cursor-default"
                  )}
                >
                  <span
                    className={cn(
                      "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[12px] font-semibold tabular-nums transition-colors duration-150 motion-reduce:transition-none",
                      isCompleted || isCurrent
                        ? "border-[#DE896A] bg-[#DE896A] text-white"
                        : "border-[#E5E7EB] bg-white text-[#64748B]"
                    )}
                  >
                    {isCompleted ? <Check className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" /> : item.id}
                  </span>
                  <span
                    className={cn(
                      "truncate text-[13px] leading-4",
                      isCurrent
                        ? "font-semibold text-[#142B49]"
                        : isCompleted
                          ? "font-medium text-[#142B49]"
                          : "font-normal text-[#64748B]"
                    )}
                  >
                    {item.label}
                  </span>
                </button>
                {idx < steps.length - 1 && (
                  <span
                    aria-hidden="true"
                    className={cn(
                      "h-px min-w-4 flex-1 transition-colors duration-150",
                      step > item.id ? "bg-[#DE896A]" : "bg-[#CBD5E1]"
                    )}
                  />
                )}
              </li>
            );
          })}
        </ol>
      </nav>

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
          className="flex items-start gap-2 rounded-[8px] border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errors.form}</span>
        </div>
      )}

      {/* STEP 1: 60:40 — Quiz information | Academic scope (natural heights) */}
      {step === 1 && (
        <div
          key="step-1"
          className={`${assessmentsStyles.stepPanelEnter} grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start`}
        >
          <section aria-labelledby="qw-details-heading" className={cn(cardCls, "space-y-[14px]")}>
            <h2 id="qw-details-heading" className={headingCls}>
              Quiz information
            </h2>

            <Field id="qw-title" label="Quiz title" required error={errors.title}>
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
            </Field>

            <Field id="qw-desc" label="Description" error={errors.description}>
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
                  className="h-20 min-h-[80px] resize-y rounded-[6px] text-[13px] leading-[19px] max-sm:text-base"
                />
              )}
            </Field>

            <div className="grid grid-cols-1 gap-[14px] sm:grid-cols-2">
              <Field id="qw-attempts" label="Maximum attempts" required error={errors.maxAttempts}>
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
              </Field>

              <Field id="qw-duration" label="Duration (minutes)" error={errors.durationMinutes}>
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
              </Field>
            </div>

            <div className="space-y-[14px] border-t border-[#F1F5F9] pt-[14px]">
              <h3 className={headingCls}>Availability</h3>

              <Field id="qw-from" label="Available from" error={errors.availableFrom}>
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
                      min={editing ? undefined : today}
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
              </Field>

              <Field id="qw-deadline" label="Deadline" error={errors.deadline}>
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
                      min={values.availableFrom || (editing ? undefined : today)}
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
              </Field>
            </div>
          </section>

          <section aria-labelledby="qw-scope-heading" className={cn(cardCls, "space-y-[14px]")}>
            <h2 id="qw-scope-heading" className={headingCls}>
              Academic scope
            </h2>

            {editing ? (
              <div className="space-y-2 rounded-[8px] border border-[#E5E7EB] bg-[#F8FAFC] px-3.5 py-3">
                <div className="flex items-center gap-1.5 text-[12px] font-medium text-[#64748B]">
                  <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Fixed after creation</span>
                </div>
                <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div>
                    <dt className="text-[12px] text-[#64748B]">Course</dt>
                    <dd className="mt-0.5 break-words text-[13px] font-medium text-[#142B49]">{selectedCourseName}</dd>
                  </div>
                  <div>
                    <dt className="text-[12px] text-[#64748B]">Institution</dt>
                    <dd className="mt-0.5 break-words text-[13px] font-medium text-[#142B49]">
                      {String(quiz?.institutionName ?? "—")}
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-[12px] text-[#64748B]">Batch</dt>
                    <dd className="mt-0.5 break-words text-[13px] font-medium text-[#142B49]">
                      {String(quiz?.batchName ?? "—")}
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
                  className="h-8 bg-white px-3 text-[12.5px]"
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
                <p className="font-medium text-[#142B49]">No courses assigned</p>
                <p className="mt-0.5 text-[12px] text-[#64748B]">
                  No active batches are assigned to your trainer profile yet. Once an administrator assigns you to a batch, its course and institutions will appear here.
                </p>
              </div>
            ) : (
              <div className="space-y-[14px]">
                <Field id="qw-course" label="Course" required error={errors.courseId}>
                  {(p) =>
                    courseOptions.length === 1 ? (
                      <div
                        id={p.id}
                        className="flex min-h-9 items-center rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-1.5 text-[13px] text-[#142B49]"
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
                </Field>

                {activeCourseId && courseInstitutions.length > 0 && (
                  <Field id="qw-institutions" label="Institutions" required error={errors.institutionIds}>
                    {(p) => (
                      <InstitutionMultiSelect
                        id={p.id}
                        describedBy={p.describedBy}
                        invalid={p.invalid}
                        disabled={saving}
                        institutions={courseInstitutions}
                        selectedIds={new Set(activeInstitutionIds)}
                        onChange={handleInstitutionsChange}
                      />
                    )}
                  </Field>
                )}

                {activeCourseId && (
                  <div className="space-y-1.5">
                    <span className="block text-[12.5px] font-medium leading-[18px] text-[#142B49]">
                      Batches <span className="text-[#DE896A]">*</span>
                    </span>
                    {courseInstitutions.length === 0 ? (
                      <p className="rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-2 text-[12px] text-[#64748B]">
                        No eligible batches for this course.
                      </p>
                    ) : visibleInstitutions.length === 0 ? (
                      <p className="rounded-[6px] border border-dashed border-[#CBD5E1] px-3 py-2.5 text-[12px] text-[#64748B]">
                        Select one or more institutions above to view and pick eligible batches.
                      </p>
                    ) : (
                      <>
                        <BatchSelectionList
                          institutions={visibleInstitutions}
                          selected={new Set(selectedBatchIds)}
                          added={new Set(addedBatchIds)}
                          failures={batchFailures}
                          disabled={saving}
                          noun="quiz"
                          hideSingleInstitutionHeader
                          hideFooterSummary
                          scrollAreaClassName="max-h-[220px]"
                          onToggleBatch={toggleBatch}
                          onToggleInstitution={toggleInstitutionBatches}
                        />
                        <p className="text-[12px] leading-4 text-[#64748B]" aria-live="polite">
                          {totalSelectedBatchCount === 0
                            ? "No batches selected"
                            : `${selectedInstitutionCount} ${selectedInstitutionCount === 1 ? "institution" : "institutions"} · ${totalSelectedBatchCount} ${totalSelectedBatchCount === 1 ? "batch" : "batches"} selected`}
                        </p>
                      </>
                    )}
                    {errors.batchIds && (
                      <p role="alert" className="text-[12px] font-medium text-destructive">
                        {errors.batchIds}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {/* STEP 2: Question-building workspace */}
      {step === 2 && (
        <div key="step-2" className={assessmentsStyles.stepPanelEnter}>
          {sortedQuestions.length === 0 ? (
            <section
              aria-label="Question paper"
              className={cn(
                cardCls,
                "flex min-h-[200px] flex-col items-center justify-center gap-1 text-center"
              )}
            >
              <span
                aria-hidden="true"
                className="mb-1.5 flex h-9 w-9 items-center justify-center rounded-[8px] bg-[#F1F5F9] text-[#64748B]"
              >
                <FileText className="h-[18px] w-[18px]" />
              </span>
              <h2 className={headingCls}>
                {isReadOnly ? "No questions recorded" : "Build your question paper"}
              </h2>
              <p className="text-[12.5px] text-[#64748B]">
                {isReadOnly
                  ? "This quiz has no questions recorded."
                  : "Add questions manually or import them from Excel."}
              </p>
              {!isReadOnly && (
                <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                  <Button
                    type="button"
                    onClick={openAddQuestion}
                    disabled={saving}
                    className="h-9 gap-1.5 rounded-[6px] px-3.5 text-[13px] font-medium"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Add question
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setImportOpen(true)}
                    disabled={saving}
                    className="h-9 gap-1.5 rounded-[6px] px-3.5 text-[13px] font-medium text-[#142B49]"
                  >
                    <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                    Import Excel
                  </Button>
                </div>
              )}
            </section>
          ) : (
            <section aria-label="Question paper" className="overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] px-[18px] py-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h2 className={headingCls}>Question paper</h2>
                  <div className="flex items-center gap-3 text-[12px] text-[#64748B] tabular-nums">
                    <span>{questionCountLabel}</span>
                    <span aria-hidden="true" className="h-3.5 w-px bg-[#E5E7EB]" />
                    <span>{totalMarksLabel}</span>
                  </div>
                </div>
                {!isReadOnly && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setImportOpen(true)}
                      disabled={saving}
                      className="h-9 gap-1.5 rounded-[6px] px-3 text-[13px] font-medium text-[#142B49]"
                    >
                      <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                      Import Excel
                    </Button>
                    <Button
                      type="button"
                      onClick={openAddQuestion}
                      disabled={saving || sortedQuestions.length >= 200}
                      className="h-9 gap-1.5 rounded-[6px] px-3.5 text-[13px] font-medium"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Add question
                    </Button>
                  </div>
                )}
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
                archiveLabel="Remove question"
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

      {/* STEP 3: Review & publish */}
      {step === 3 && (
        <div key="step-3" className={`${assessmentsStyles.stepPanelEnter} space-y-4`}>
          <section aria-label="Quiz overview" className={cn(cardCls, "space-y-3.5")}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="break-words text-[16px] font-semibold leading-6 text-[#142B49]">
                  {values.title.trim() || "Untitled quiz"}
                </h2>
                {values.description.trim() && (
                  <p className="mt-0.5 line-clamp-2 whitespace-pre-wrap break-words text-[12px] leading-[18px] text-[#64748B]">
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
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 border-t border-[#F1F5F9] pt-3.5 sm:grid-cols-3 xl:grid-cols-5">
              {overviewItems.map((item) => (
                <div key={item.label} className="min-w-0">
                  <dt className="text-[12px] leading-4 text-[#64748B]">{item.label}</dt>
                  <dd className="mt-0.5 break-words text-[13px] font-medium leading-5 text-[#142B49] tabular-nums">
                    {item.value}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,13fr)_minmax(0,7fr)] lg:items-start">
            <section aria-label="Question paper" className={cn(cardCls, "space-y-3.5")}>
              <div className="flex items-center justify-between gap-2">
                <h2 className={headingCls}>Question paper</h2>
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
                <>
                  <div className="grid grid-cols-3 divide-x divide-[#E5E7EB] rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC]">
                    {[
                      { label: "Total questions", value: String(sortedQuestions.length) },
                      { label: "Total marks", value: formatMarks(calculatedTotalMarks) },
                      {
                        label: "Passing percentage",
                        value: passingPercentage !== null ? `${passingPercentage}%` : "—",
                      },
                    ].map((cell) => (
                      <div key={cell.label} className="min-w-0 px-3.5 py-2.5">
                        <p className="text-[12px] leading-4 text-[#64748B]">{cell.label}</p>
                        <p className="mt-0.5 text-[16px] font-semibold leading-6 tabular-nums text-[#142B49]">
                          {cell.value}
                        </p>
                      </div>
                    ))}
                  </div>

                  <Field id="qw-passing" label="Passing marks" required error={errors.passingMarks}>
                    {(p) => (
                      <div className="flex items-center gap-2.5">
                        <Input
                          id={p.id}
                          aria-describedby={p.describedBy}
                          aria-invalid={p.invalid}
                          error={p.invalid}
                          type="number"
                          step="any"
                          min="0.01"
                          max={calculatedTotalMarks}
                          disabled={isReadOnly || saving}
                          value={values.passingMarks}
                          onChange={(e) => setField("passingMarks")(e.target.value)}
                          className={cn(inputCls, "w-28 tabular-nums")}
                        />
                        <span className="text-[13px] font-medium tabular-nums text-[#64748B]">
                          / {formatMarks(calculatedTotalMarks)}
                        </span>
                      </div>
                    )}
                  </Field>

                  <div className="overflow-hidden rounded-[6px] border border-[#E5E7EB]">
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
                  </div>
                </>
              ) : (
                <div className="flex min-h-[120px] flex-col items-center justify-center gap-2 rounded-[6px] border border-dashed border-[#E5E7EB] px-4 py-6 text-center">
                  <p className="text-[13px] font-medium text-[#142B49]">No questions added yet</p>
                  <p className="text-[12px] text-[#64748B]">
                    Add at least one question to publish. You can still save an empty draft.
                  </p>
                  {!isReadOnly && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => goToStep(2)}
                      disabled={saving}
                      className="h-8 gap-1.5 rounded-[6px] px-3 text-[12.5px]"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Add questions
                    </Button>
                  )}
                </div>
              )}
            </section>

            <section aria-label="Distribution" className={cn(cardCls, "space-y-3")}>
              <div className="flex items-center justify-between gap-2">
                <h2 className={headingCls}>Distribution</h2>
                {!editing && (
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

              {editing ? (
                <div className="space-y-0.5">
                  <p className="flex items-start gap-2 text-[13px] font-semibold leading-snug text-[#142B49]">
                    <Building2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#64748B]" aria-hidden="true" />
                    <span className="min-w-0 break-words">
                      {String(quiz?.institutionName ?? "Assigned institution")}
                    </span>
                  </p>
                  <p className="break-words pl-[22px] text-[12.5px] text-[#64748B]">
                    {String(quiz?.batchName ?? "—")}
                  </p>
                </div>
              ) : selectedGroups.length > 0 ? (
                <>
                  <div className="flex items-center gap-3 text-[12px] tabular-nums text-[#64748B]">
                    <span>
                      {selectedInstitutionCount} {selectedInstitutionCount === 1 ? "institution" : "institutions"}
                    </span>
                    <span aria-hidden="true" className="h-3.5 w-px bg-[#E5E7EB]" />
                    <span>
                      {totalSelectedBatchCount} {totalSelectedBatchCount === 1 ? "batch" : "batches"}
                    </span>
                  </div>
                  <ul className="space-y-2.5">
                    {selectedGroups.map((group) => (
                      <li key={group.id}>
                        <p className="flex items-start gap-2 text-[13px] font-semibold leading-snug text-[#142B49]">
                          <Building2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#64748B]" aria-hidden="true" />
                          <span className="min-w-0 break-words">{group.name}</span>
                        </p>
                        <ul className="mt-1 space-y-0.5 pl-[22px]">
                          {group.batches.map((b) => (
                            <li key={b.id} className="break-words text-[12.5px] leading-5 text-[#475569]">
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

              <p className="border-t border-[#F1F5F9] pt-3 text-[12px] leading-[18px] text-[#64748B]">
                This quiz will be available only to eligible trainees in the selected batches, according to its configured schedule.
              </p>
            </section>
          </div>
        </div>
      )}

      {/* Compact sticky action bar */}
      <div className="sticky bottom-0 z-20 flex flex-wrap items-center justify-end gap-2 rounded-[8px] border border-[#E5E7EB] bg-white/95 px-3.5 py-2.5 backdrop-blur-sm">
        {step > 1 && (
          <Button
            type="button"
            variant="outline"
            onClick={() => goToStep(step === 3 ? 2 : 1)}
            disabled={saving}
            className={navBtnCls}
          >
            <ArrowLeft className="mr-1.5 h-4 w-4 shrink-0" aria-hidden="true" />
            Previous
          </Button>
        )}

        {step === 1 && (
          <Button
            type="button"
            onClick={handleStep1Next}
            disabled={!editing && !isReadOnly && scopeState !== "ready"}
            className={navBtnCls}
          >
            Next
            <ArrowRight className="ml-1.5 h-4 w-4 shrink-0" aria-hidden="true" />
          </Button>
        )}

        {step === 2 && (
          <Button type="button" onClick={handleStep2Next} disabled={parsingWorkbook} className={navBtnCls}>
            Next
            <ArrowRight className="ml-1.5 h-4 w-4 shrink-0" aria-hidden="true" />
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
              className={navBtnCls}
            >
              Publish quiz
            </Button>
          </>
        )}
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
