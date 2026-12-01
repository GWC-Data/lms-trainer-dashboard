"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Download,
  Info,
  Loader2,
  Plus,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import { DropdownSelect } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/forms/Field";
import { AssessmentQuestionsTable } from "@/features/workspace/AssessmentQuestionsTable";
import { QuestionEditorDialog, type QuestionSavePayload } from "@/features/workspace/QuestionEditorDialog";
import { QuestionViewDialog } from "@/features/workspace/QuestionViewDialog";
import { formatMarks, formatQuestionType, readQuestionText } from "@/features/workspace/questionUtils";
import type { Row } from "@/features/workspace/resources";
import { downloadAuthenticatedFile, listAll, mutate } from "@/features/workspace/api";
import { parseApiError } from "@/lib/apiErrors";
import { dateOnly, endOfDayIso, startOfDayIso } from "@/lib/dateOnly";
import { apiClient } from "@/services/api/apiClient";
import { QuizWorkbookDropzone } from "./QuizWorkbookDropzone";
import assessmentsStyles from "./Assessments.module.css";

interface WizardValues {
  title: string;
  description: string;
  courseId: string;
  batchId: string;
  passingMarks: string;
  maxAttempts: string;
  durationMinutes: string;
  availableFrom: string;
  deadline: string;
}

type WizardErrors = Partial<Record<keyof WizardValues | "form", string>>;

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

const SERVER_FIELD: Record<string, keyof WizardValues> = {
  title: "title",
  description: "description",
  courseId: "courseId",
  batchId: "batchId",
  passingMarks: "passingMarks",
  maxAttempts: "maxAttempts",
  durationMinutes: "durationMinutes",
  scheduledStart: "availableFrom",
  scheduledEnd: "deadline",
};

const STEPS = [
  { id: 1 as const, label: "Quiz details" },
  { id: 2 as const, label: "Questions" },
  { id: 3 as const, label: "Review & create" },
];

const emptyValues = (): WizardValues => ({
  title: "",
  description: "",
  courseId: "",
  batchId: "",
  passingMarks: "",
  maxAttempts: "1",
  durationMinutes: "",
  availableFrom: "",
  deadline: "",
});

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

let draftKeyCounter = 0;
const nextDraftQuestionId = () => {
  draftKeyCounter += 1;
  return `draft-q-${draftKeyCounter}`;
};

export function CreateQuizWizard({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [values, setValues] = useState<WizardValues>(emptyValues);
  const [errors, setErrors] = useState<WizardErrors>({});

  const [courses, setCourses] = useState<Row[]>([]);
  const [batches, setBatches] = useState<Row[]>([]);
  const [loadingCourses, setLoadingCourses] = useState(false);
  const [loadingBatches, setLoadingBatches] = useState(false);
  const [optionsError, setOptionsError] = useState("");

  // Step 2 temporary question paper state (never written to DB until explicit creation in Step 3)
  const [draftQuestions, setDraftQuestions] = useState<DraftQuestionRow[]>([]);
  const [questionModal, setQuestionModal] = useState<
    | { mode: "create"; row: null }
    | { mode: "edit"; row: DraftQuestionRow }
    | { mode: "view"; row: DraftQuestionRow }
    | null
  >(null);
  const [questionModalError, setQuestionModalError] = useState("");

  // Excel import state (parsed statelessly into draftQuestions)
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [parsingWorkbook, setParsingWorkbook] = useState(false);
  const [fileError, setFileError] = useState("");
  const [excelErrors, setExcelErrors] = useState<string[]>([]);
  const [importNotice, setImportNotice] = useState("");
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);

  // Submission & duplicate-prevention state
  const [savingMode, setSavingMode] = useState<"DRAFT" | "PUBLISHED" | null>(null);
  const submittingRef = useRef(false);
  const clientRequestIdRef = useRef<string>(makeClientRequestId());

  const saving = savingMode !== null;

  // Reset wizard state cleanly whenever opened
  useEffect(() => {
    if (!open) return;
    setStep(1);
    setValues(emptyValues());
    setErrors({});
    setDraftQuestions([]);
    setQuestionModal(null);
    setQuestionModalError("");
    setSelectedFile(null);
    setParsingWorkbook(false);
    setFileError("");
    setExcelErrors([]);
    setImportNotice("");
    setSavingMode(null);
    submittingRef.current = false;
    clientRequestIdRef.current = makeClientRequestId();
  }, [open]);

  // Load assigned courses once when creating
  useEffect(() => {
    if (!open) return;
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
    return () => {
      cancelled = true;
    };
  }, [open]);

  // Load batches scoped to chosen course
  useEffect(() => {
    if (!open || !values.courseId) {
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
    return () => {
      cancelled = true;
    };
  }, [open, values.courseId]);

  const courseBatches = useMemo(
    () => batches.filter((batch) => String(batch.courseId) === values.courseId),
    [batches, values.courseId]
  );

  const selectedCourseName = useMemo(() => {
    const match = courses.find((c) => String(c.id) === values.courseId);
    return match ? String(match.name ?? "") : "";
  }, [courses, values.courseId]);

  const selectedBatchLabel = useMemo(() => {
    const match = courseBatches.find((b) => String(b.id) === values.batchId);
    return match ? `${String(match.code ?? "")} · ${String(match.name ?? "")}`.replace(/^ · /, "") : "";
  }, [courseBatches, values.batchId]);

  const sortedQuestions = useMemo(
    () => [...draftQuestions].sort((a, b) => Number(a.sequence) - Number(b.sequence)),
    [draftQuestions]
  );

  const calculatedTotalMarks = useMemo(
    () => sortedQuestions.reduce((sum, q) => sum + Number(q.marks || 0), 0),
    [sortedQuestions]
  );

  const nextSequence = useMemo(() => {
    const maxSeq = sortedQuestions.reduce((max, q) => (q.sequence > max ? q.sequence : max), 0);
    return maxSeq + 1;
  }, [sortedQuestions]);

  const setField = (key: keyof WizardValues) => (value: string) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined, form: undefined }));
  };

  const validateStep1 = (): WizardErrors => {
    const next: WizardErrors = {};
    const title = values.title.trim();
    if (title.length < 2) next.title = "Enter a title of at least 2 characters.";
    else if (title.length > 200) next.title = "Keep the title within 200 characters.";
    if (values.description.length > 2000) next.description = "Keep the description within 2000 characters.";
    if (!values.courseId) next.courseId = "Choose a course.";
    if (!values.batchId) next.batchId = values.courseId ? "Choose a batch." : "Choose a course first.";

    const attempts = toInt(values.maxAttempts);
    if (!(attempts >= 1 && attempts <= 20)) next.maxAttempts = "Enter a whole number from 1 to 20.";
    if (values.durationMinutes.trim()) {
      const minutes = toInt(values.durationMinutes);
      if (!(minutes >= 1 && minutes <= 1440)) next.durationMinutes = "Enter whole minutes from 1 to 1440.";
    }
    if (values.availableFrom && values.deadline && values.deadline < values.availableFrom) {
      next.deadline = "The deadline cannot be before the available-from date.";
    }
    return next;
  };

  const validateFinal = (targetStatus: "DRAFT" | "PUBLISHED"): WizardErrors => {
    const next = validateStep1();
    if (targetStatus === "PUBLISHED" && sortedQuestions.length === 0) {
      next.form = "Add at least one question before publishing, or save this quiz as a draft.";
    }
    if (values.passingMarks.trim()) {
      const passing = Number(values.passingMarks);
      if (!Number.isFinite(passing) || passing < 0) {
        next.passingMarks = "Passing marks cannot be negative.";
      } else if (passing > calculatedTotalMarks) {
        next.passingMarks = `Passing marks cannot exceed total marks (${formatMarks(calculatedTotalMarks)}).`;
      }
    }
    return next;
  };

  const handleStep1Next = () => {
    const found = validateStep1();
    setErrors(found);
    if (Object.keys(found).length === 0) {
      setStep(2);
    }
  };

  const handleStep2Next = () => {
    setErrors((prev) => ({ ...prev, form: undefined }));
    setStep(3);
  };

  const handleDownloadTemplate = async () => {
    if (downloadingTemplate || saving) return;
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
    if (parsingWorkbook || saving) return;
    setFileError("");
    setExcelErrors([]);
    setImportNotice("");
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

      const importedMarks = parsed.reduce((sum, q) => sum + Number(q.marks || 0), 0);
      setImportNotice(
        `Imported ${parsed.length} ${parsed.length === 1 ? "question" : "questions"} (${formatMarks(importedMarks)} marks) from ${file.name}.`
      );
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

  const handleSaveDraftQuestion = async (payload: QuestionSavePayload) => {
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

  const handleFinalSubmit = async (targetStatus: "DRAFT" | "PUBLISHED") => {
    if (submittingRef.current || saving) return;

    const found = validateFinal(targetStatus);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      if (
        found.title ||
        found.description ||
        found.courseId ||
        found.batchId ||
        found.maxAttempts ||
        found.durationMinutes ||
        found.availableFrom ||
        found.deadline
      ) {
        setStep(1);
      }
      return;
    }

    submittingRef.current = true;
    setSavingMode(targetStatus);
    try {
      const body: Record<string, unknown> = {
        type: "QUIZ",
        courseId: values.courseId,
        batchId: values.batchId,
        title: values.title.trim(),
        ...(values.description.trim() ? { description: values.description.trim() } : {}),
        maxAttempts: Number(values.maxAttempts),
        ...(values.durationMinutes.trim() ? { durationMinutes: Number(values.durationMinutes) } : {}),
        ...(values.availableFrom ? { scheduledStart: startOfDayIso(values.availableFrom) } : {}),
        ...(values.deadline ? { scheduledEnd: endOfDayIso(values.deadline) } : {}),
        ...(sortedQuestions.length > 0 && values.passingMarks.trim()
          ? { passingMarks: Number(values.passingMarks) }
          : {}),
        status: targetStatus,
        clientRequestId: clientRequestIdRef.current,
        questions: sortedQuestions.map((q) => ({
          questionText: q.questionText,
          type: q.type,
          marks: Number(q.marks),
          sequence: Number(q.sequence),
          ...(q.options && q.options.length > 0 ? { options: q.options } : {}),
          ...(q.expectedAnswer ? { expectedAnswer: q.expectedAnswer } : {}),
          ...(q.explanation ? { explanation: q.explanation } : {}),
        })),
      };

      await mutate("post", "/assessments", body);

      toast.success(
        targetStatus === "PUBLISHED"
          ? `Quiz created and published with ${sortedQuestions.length} ${sortedQuestions.length === 1 ? "question" : "questions"}.`
          : sortedQuestions.length > 0
            ? `Quiz saved as a draft with ${sortedQuestions.length} ${sortedQuestions.length === 1 ? "question" : "questions"}.`
            : "Empty quiz saved as a draft."
      );
      onClose();
    } catch (cause) {
      const parsed = parseApiError(cause, "Unable to create this quiz.");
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
        mapped.batchId ||
        mapped.maxAttempts ||
        mapped.durationMinutes ||
        mapped.availableFrom ||
        mapped.deadline
      ) {
        setStep(1);
      }
    } finally {
      submittingRef.current = false;
      setSavingMode(null);
    }
  };

  const today = todayYmd();

  return (
    <>
      <Dialog open={open} onOpenChange={(next) => { if (!next && !saving) onClose(); }}>
        <DialogContent
          className={`${assessmentsStyles.wizardEnter} flex max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-[820px] flex-col overflow-hidden rounded-[10px] bg-white p-0 sm:w-[calc(100%-2rem)]`}
        >
          <form
            onSubmit={(e) => e.preventDefault()}
            noValidate
            className="flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            {/* Fixed Modal Header + Numbered Step Indicator */}
            <DialogHeader className="shrink-0 space-y-3 border-b border-[#E5E7EB] bg-white px-5 py-4 pr-12">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <DialogTitle className="text-[18px] font-semibold leading-[24px] text-[#102747]">
                    Create quiz
                  </DialogTitle>
                  <DialogDescription className="mt-0.5 text-[12px] font-normal text-[#64748B]">
                    Configure details, add or import questions, then review before saving.
                  </DialogDescription>
                </div>
              </div>

              <nav aria-label="Quiz creation steps" className="flex flex-wrap items-center gap-2 pt-0.5 sm:gap-3">
                {STEPS.map((item, idx) => {
                  const isCompleted = step > item.id;
                  const isCurrent = step === item.id;
                  const canJump = !saving && isCompleted;

                  return (
                    <div key={item.id} className="flex items-center gap-2 sm:gap-3">
                      <button
                        type="button"
                        disabled={!canJump}
                        onClick={() => {
                          if (canJump) setStep(item.id);
                        }}
                        aria-current={isCurrent ? "step" : undefined}
                        className={`inline-flex items-center gap-2 rounded-[6px] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] focus-visible:ring-offset-1 ${
                          canJump ? "cursor-pointer" : "cursor-default"
                        }`}
                      >
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[12px] font-semibold tabular-nums transition-colors duration-150 motion-reduce:transition-none ${
                            isCompleted
                              ? "border-[#DE896A] bg-[#DE896A] text-white"
                              : isCurrent
                                ? "border-[#DE896A] bg-[#DE896A] text-white ring-4 ring-[#DE896A]/15"
                                : "border-[#E5E7EB] bg-[#F8FAFC] text-[#64748B]"
                          }`}
                        >
                          {isCompleted ? (
                            <Check className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
                          ) : (
                            item.id
                          )}
                        </span>
                        <span
                          className={`text-[13px] leading-4 ${
                            isCurrent
                              ? "font-semibold text-[#102747]"
                              : isCompleted
                                ? "font-medium text-[#102747]"
                                : "font-normal text-[#64748B]"
                          }`}
                        >
                          {item.label}
                        </span>
                      </button>

                      {idx < STEPS.length - 1 && (
                        <span
                          aria-hidden="true"
                          className={`hidden h-px w-6 shrink-0 transition-colors duration-150 sm:block sm:w-10 ${
                            step > item.id ? "bg-[#DE896A]" : "bg-[#E5E7EB]"
                          }`}
                        />
                      )}
                    </div>
                  );
                })}
              </nav>
            </DialogHeader>

            {/* Single Independently Scrollable Body */}
            <DialogBody className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5">
              {errors.form && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-[8px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-700"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{errors.form}</span>
                </div>
              )}
              {optionsError && (
                <p
                  role="alert"
                  className="rounded-[8px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-700"
                >
                  {optionsError}
                </p>
              )}

              {step === 1 && (
                <div key="step-1" className={`${assessmentsStyles.stepPanelEnter} space-y-4`}>
                  <div className="space-y-4">
                    <Field id="qw-title" label="Quiz title" required error={errors.title}>
                      {(p) => (
                        <Input
                          id={p.id}
                          aria-describedby={p.describedBy}
                          aria-invalid={p.invalid}
                          error={p.invalid}
                          maxLength={200}
                          value={values.title}
                          onChange={(e) => setField("title")(e.target.value)}
                          placeholder="e.g. Module 1 assessment quiz"
                          className="h-9 max-sm:min-h-11 rounded-[6px] text-[13px]"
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
                          rows={2}
                          maxLength={2000}
                          value={values.description}
                          onChange={(e) => setField("description")(e.target.value)}
                          placeholder="Optional summary or instructions for trainees"
                          className="min-h-[68px] rounded-[6px] text-[13px]"
                        />
                      )}
                    </Field>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <Field
                        id="qw-course"
                        label="Course"
                        required
                        error={errors.courseId}
                        hint={
                          !loadingCourses && !optionsError && courses.length === 0
                            ? "No courses are assigned to your trainer profile yet."
                            : undefined
                        }
                      >
                        {(p) => (
                          <DropdownSelect
                            id={p.id}
                            describedBy={p.describedBy}
                            invalid={p.invalid}
                            disabled={loadingCourses || courses.length === 0}
                            value={values.courseId}
                            onValueChange={(val) => {
                              setValues((prev) => ({ ...prev, courseId: val, batchId: "" }));
                              setErrors((prev) => ({
                                ...prev,
                                courseId: undefined,
                                batchId: undefined,
                                form: undefined,
                              }));
                            }}
                            placeholder={
                              loadingCourses
                                ? "Loading courses..."
                                : courses.length === 0
                                  ? "No courses assigned"
                                  : "Select a course"
                            }
                            className="h-9 max-sm:min-h-11 rounded-[6px] text-[13px]"
                            options={[
                              {
                                value: "",
                                label: loadingCourses
                                  ? "Loading courses..."
                                  : courses.length === 0
                                    ? "No courses assigned"
                                    : "Select a course",
                              },
                              ...courses.map((course) => ({
                                value: String(course.id),
                                label: String(course.name),
                              })),
                            ]}
                          />
                        )}
                      </Field>

                      <Field
                        id="qw-batch"
                        label="Batch"
                        required
                        error={errors.batchId}
                        hint={
                          values.courseId && !loadingBatches && !optionsError && courseBatches.length === 0
                            ? "No batch of this course is assigned to you."
                            : undefined
                        }
                      >
                        {(p) => (
                          <DropdownSelect
                            id={p.id}
                            describedBy={p.describedBy}
                            invalid={p.invalid}
                            disabled={!values.courseId || loadingBatches || courseBatches.length === 0}
                            value={values.batchId}
                            onValueChange={setField("batchId")}
                            placeholder={
                              !values.courseId
                                ? "Choose a course first"
                                : loadingBatches
                                  ? "Loading batches..."
                                  : courseBatches.length === 0
                                    ? "No batches available"
                                    : "Select a batch"
                            }
                            className="h-9 max-sm:min-h-11 rounded-[6px] text-[13px]"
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
                              ...courseBatches.map((batch) => ({
                                value: String(batch.id),
                                label: `${String(batch.code)} · ${String(batch.name)}`,
                              })),
                            ]}
                          />
                        )}
                      </Field>
                    </div>
                  </div>

                  {/* Quiz Configuration */}
                  <section
                    aria-labelledby="qw-config-heading"
                    className="space-y-3 border-t border-[#F1F5F9] pt-4"
                  >
                    <h3
                      id="qw-config-heading"
                      className="text-[16px] font-semibold leading-[22px] text-[#102747]"
                    >
                      Quiz configuration
                    </h3>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <Field
                        id="qw-attempts"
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
                            className="h-9 max-sm:min-h-11 rounded-[6px] text-[13px] tabular-nums"
                          />
                        )}
                      </Field>

                      <Field
                        id="qw-duration"
                        label="Duration (minutes)"
                        error={errors.durationMinutes}
                        hint="Optional · 1 to 1440"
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
                            placeholder="Optional"
                            className="h-9 max-sm:min-h-11 rounded-[6px] text-[13px] tabular-nums"
                          />
                        )}
                      </Field>

                      <Field id="qw-from" label="Available from" error={errors.availableFrom}>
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
                              setErrors((prev) => ({ ...prev, availableFrom: undefined, deadline: undefined }));
                            }}
                            min={today}
                            clearable
                            placeholder="Select a date"
                          />
                        )}
                      </Field>

                      <Field id="qw-deadline" label="Deadline" error={errors.deadline}>
                        {(p) => (
                          <DatePicker
                            id={p.id}
                            describedBy={p.describedBy}
                            invalid={p.invalid}
                            value={values.deadline}
                            onChange={setField("deadline")}
                            min={values.availableFrom || today}
                            clearable
                            placeholder="Select a date"
                          />
                        )}
                      </Field>
                    </div>
                  </section>
                </div>
              )}

              {step === 2 && (
                <div key="step-2" className={`${assessmentsStyles.stepPanelEnter} space-y-4`}>
                  {/* Live Question Count + Calculated Total Marks Header */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[#E5E7EB] bg-[#FDF3F0] px-4 py-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h3 className="text-[16px] font-semibold leading-[22px] text-[#102747]">
                        Question paper
                      </h3>
                      <Badge tone="neutral" className="h-6 rounded-[6px] px-2 text-[12px] font-medium tabular-nums">
                        {sortedQuestions.length}{" "}
                        {sortedQuestions.length === 1 ? "question" : "questions"}
                      </Badge>
                      <Badge tone="orange" className="h-6 rounded-[6px] px-2 text-[12px] font-medium tabular-nums">
                        {formatMarks(calculatedTotalMarks)}{" "}
                        {calculatedTotalMarks === 1 ? "mark" : "marks"} total
                      </Badge>
                    </div>

                    <Button
                      type="button"
                      onClick={() => {
                        setQuestionModalError("");
                        setQuestionModal({ mode: "create", row: null });
                      }}
                      disabled={saving || parsingWorkbook || sortedQuestions.length >= 200}
                      className="h-9 max-sm:min-h-11 gap-1.5 rounded-[6px] px-3.5 text-[13px] font-medium"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>Add question</span>
                    </Button>
                  </div>

                  {/* Excel Import Section */}
                  <section
                    aria-labelledby="qw-import-heading"
                    className="space-y-2.5 rounded-[8px] border border-[#E5E7EB] bg-white p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <h4
                          id="qw-import-heading"
                          className="text-[14px] font-semibold leading-[20px] text-[#102747]"
                        >
                          Import from Excel
                        </h4>
                        <span className="rounded-[4px] border border-[#E5E7EB] bg-[#F8FAFC] px-1.5 py-0.5 text-[11px] font-medium text-[#64748B]">
                          Optional
                        </span>
                      </div>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void handleDownloadTemplate()}
                        disabled={saving || downloadingTemplate}
                        isLoading={downloadingTemplate}
                        className="h-8 max-sm:min-h-11 rounded-[6px] px-2.5 text-[12.5px] font-medium text-[#102747]"
                      >
                        {!downloadingTemplate && (
                          <Download className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {downloadingTemplate ? "Downloading..." : "Download template"}
                      </Button>
                    </div>

                    <p className="text-[12px] text-[#64748B]">
                      Upload an official `.xlsx` template to populate questions into this draft for review and editing before creating the quiz.
                    </p>

                    <QuizWorkbookDropzone
                      file={selectedFile}
                      disabled={saving || parsingWorkbook}
                      error={fileError}
                      onFileSelected={(file) => void handleFileSelected(file)}
                      onError={setFileError}
                      onRemove={() => {
                        setSelectedFile(null);
                        setFileError("");
                        setExcelErrors([]);
                        setImportNotice("");
                      }}
                    />

                    {parsingWorkbook && (
                      <div className="flex items-center gap-2 text-[12.5px] font-medium text-[#475569]">
                        <Loader2 className="h-4 w-4 animate-spin text-[#DE896A]" aria-hidden="true" />
                        <span>Validating workbook questions...</span>
                      </div>
                    )}

                    {importNotice && !fileError && (
                      <div
                        role="status"
                        className="flex items-center gap-2 rounded-[6px] border border-emerald-200 bg-emerald-50/75 px-3 py-2 text-[12.5px] font-medium text-emerald-800"
                      >
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                        <span>{importNotice}</span>
                      </div>
                    )}

                    {excelErrors.length > 0 && (
                      <div
                        role="alert"
                        className="space-y-1 rounded-[6px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[12px] text-red-700"
                      >
                        <p className="font-semibold">Workbook validation errors:</p>
                        <ul className="list-disc space-y-0.5 pl-4">
                          {excelErrors.map((msg, idx) => (
                            <li key={idx}>{msg}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </section>

                  {/* Visual Question List */}
                  <AssessmentQuestionsTable
                    rows={sortedQuestions}
                    loading={false}
                    hasParent
                    parentLabel="Quiz"
                    search=""
                    emptyTitle="No questions added yet"
                    emptyHint="Click Add question above or import an Excel template. You can also save an empty draft in the next step."
                    archiveLabel="Remove question"
                    canUpdate
                    canDelete
                    saving={saving}
                    onView={(row) =>
                      setQuestionModal({ mode: "view", row: row as DraftQuestionRow })
                    }
                    onEdit={(row) => {
                      setQuestionModalError("");
                      setQuestionModal({ mode: "edit", row: row as DraftQuestionRow });
                    }}
                    onArchive={(row) => {
                      setDraftQuestions((prev) => prev.filter((q) => q.id !== String(row.id)));
                    }}
                  />
                </div>
              )}

              {step === 3 && (
                <div key="step-3" className={`${assessmentsStyles.stepPanelEnter} space-y-4`}>
                  {/* Quiz Details Summary */}
                  <section className="rounded-[8px] border border-[#E5E7EB] bg-white p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2 border-b border-[#F1F5F9] pb-2.5">
                      <h3 className="text-[16px] font-semibold leading-[22px] text-[#102747]">
                        Quiz summary
                      </h3>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={saving}
                        onClick={() => setStep(1)}
                        className="h-7 px-2 text-[12.5px] font-medium text-[#8C4438] hover:bg-[#FDF3F0] hover:text-[#8C4438]"
                      >
                        Edit details
                      </Button>
                    </div>

                    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
                      <div>
                        <dt className="text-[12px] font-medium text-[#64748B]">Quiz title</dt>
                        <dd className="mt-0.5 text-[13px] font-medium text-[#102747] break-words">
                          {values.title.trim()}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[12px] font-medium text-[#64748B]">Course &amp; batch</dt>
                        <dd className="mt-0.5 text-[13px] font-medium text-[#102747] break-words">
                          {[selectedCourseName, selectedBatchLabel].filter(Boolean).join(" · ") || "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[12px] font-medium text-[#64748B]">Attempts &amp; duration</dt>
                        <dd className="mt-0.5 text-[13px] text-[#102747] tabular-nums">
                          {values.maxAttempts}{" "}
                          {Number(values.maxAttempts) === 1 ? "attempt" : "attempts"}
                          {values.durationMinutes.trim()
                            ? ` · ${values.durationMinutes.trim()} min`
                            : " · No time limit"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[12px] font-medium text-[#64748B]">Availability</dt>
                        <dd className="mt-0.5 text-[13px] text-[#102747] tabular-nums">
                          {values.availableFrom && values.deadline
                            ? `${values.availableFrom} to ${values.deadline}`
                            : values.availableFrom
                              ? `From ${values.availableFrom}`
                              : values.deadline
                                ? `Until ${values.deadline}`
                                : "Always open once published"}
                        </dd>
                      </div>
                      {values.description.trim() && (
                        <div className="sm:col-span-2">
                          <dt className="text-[12px] font-medium text-[#64748B]">Description</dt>
                          <dd className="mt-0.5 whitespace-pre-wrap break-words text-[13px] text-[#475569]">
                            {values.description.trim()}
                          </dd>
                        </div>
                      )}
                    </dl>
                  </section>

                  {/* Questions & Scoring Summary */}
                  <section className="rounded-[8px] border border-[#E5E7EB] bg-white p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F1F5F9] pb-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-[16px] font-semibold leading-[22px] text-[#102747]">
                          Questions &amp; scoring
                        </h3>
                        <Badge tone="neutral" className="h-5 rounded-[6px] px-2 text-[12px] font-medium tabular-nums">
                          {sortedQuestions.length}{" "}
                          {sortedQuestions.length === 1 ? "question" : "questions"}
                        </Badge>
                        <Badge tone="orange" className="h-5 rounded-[6px] px-2 text-[12px] font-medium tabular-nums">
                          {formatMarks(calculatedTotalMarks)}{" "}
                          {calculatedTotalMarks === 1 ? "mark" : "marks"}
                        </Badge>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={saving}
                        onClick={() => setStep(2)}
                        className="h-7 px-2 text-[12.5px] font-medium text-[#8C4438] hover:bg-[#FDF3F0] hover:text-[#8C4438]"
                      >
                        Edit questions
                      </Button>
                    </div>

                    {sortedQuestions.length > 0 ? (
                      <>
                        <div className="max-w-[260px]">
                          <Field
                            id="qw-passing"
                            label="Passing marks"
                            error={errors.passingMarks}
                            hint={`Optional · 0 to ${formatMarks(calculatedTotalMarks)}`}
                          >
                            {(p) => (
                              <Input
                                id={p.id}
                                aria-describedby={p.describedBy}
                                aria-invalid={p.invalid}
                                error={p.invalid}
                                type="number"
                                step="any"
                                min="0"
                                max={calculatedTotalMarks}
                                disabled={saving}
                                value={values.passingMarks}
                                onChange={(e) => setField("passingMarks")(e.target.value)}
                                placeholder="0"
                                className="h-9 max-sm:min-h-11 rounded-[6px] text-[13px] tabular-nums"
                              />
                            )}
                          </Field>
                        </div>

                        <ul className="divide-y divide-[#F1F5F9] rounded-[8px] border border-[#E5E7EB]">
                          {sortedQuestions.map((q) => (
                            <li
                              key={q.id}
                              className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-[13px]"
                            >
                              <div className="flex min-w-0 flex-1 items-center gap-3">
                                <span className="w-7 shrink-0 text-center font-medium text-[#64748B] tabular-nums">
                                  #{q.sequence}
                                </span>
                                <span className="min-w-0 flex-1 truncate font-medium text-[#102747]">
                                  {readQuestionText(q)}
                                </span>
                              </div>
                              <div className="flex shrink-0 items-center gap-2">
                                <Badge tone="neutral" className="h-5 rounded-[6px] px-1.5 text-[11px] font-medium">
                                  {formatQuestionType(q.type)}
                                </Badge>
                                <span className="w-14 text-right text-[12px] font-medium text-[#475569] tabular-nums">
                                  {formatMarks(q.marks)} {Number(q.marks) === 1 ? "mark" : "marks"}
                                </span>
                              </div>
                            </li>
                          ))}
                        </ul>
                      </>
                    ) : (
                      <div className="flex items-start gap-2.5 rounded-[8px] border border-amber-200 bg-amber-50/70 px-3.5 py-3 text-[12.5px] leading-[18px] text-amber-900">
                        <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                        <span>
                          No questions have been added yet. You can save an empty draft now and add questions later, or go back to Step 2 to add questions before publishing.
                        </span>
                      </div>
                    )}

                    {sortedQuestions.length > 0 && (
                      <div className="flex items-center gap-2 rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-2 text-[12px] text-[#64748B]">
                        <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          Use <strong>Save as draft</strong> to keep this quiz unpublished, or <strong>Create quiz</strong> to publish it immediately to the selected batch.
                        </span>
                      </div>
                    )}
                  </section>
                </div>
              )}
            </DialogBody>

            {/* Fixed Footer */}
            <DialogFooter className="shrink-0 flex flex-col-reverse gap-2 border-t border-[#E5E7EB] bg-white px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <Button
                key="wizard-cancel"
                type="button"
                variant="ghost"
                onClick={onClose}
                disabled={saving}
                className="h-9 max-sm:min-h-11 rounded-[6px] px-3 text-[13px] font-medium text-[#64748B] hover:text-[#102747]"
              >
                Cancel
              </Button>

              <div className="flex flex-col-reverse gap-2 max-sm:w-full max-sm:[&>button]:w-full sm:flex-row sm:items-center sm:gap-2.5">
                {step === 1 && (
                  <Button
                    key="wizard-step1-next"
                    type="button"
                    onClick={handleStep1Next}
                    className="h-9 max-sm:min-h-11 rounded-[6px] px-4 text-[13px] font-medium"
                  >
                    <span>Next</span>
                    <ArrowRight className="ml-1.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  </Button>
                )}

                {step === 2 && (
                  <>
                    <Button
                      key="wizard-step2-back"
                      type="button"
                      variant="outline"
                      onClick={() => setStep(1)}
                      className="h-9 max-sm:min-h-11 rounded-[6px] px-4 text-[13px] font-medium"
                    >
                      <ArrowLeft className="mr-1.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Back</span>
                    </Button>
                    <Button
                      key="wizard-step2-next"
                      type="button"
                      onClick={handleStep2Next}
                      disabled={parsingWorkbook}
                      className="h-9 max-sm:min-h-11 rounded-[6px] px-4 text-[13px] font-medium"
                    >
                      <span>Next</span>
                      <ArrowRight className="ml-1.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    </Button>
                  </>
                )}

                {step === 3 && (
                  <>
                    <Button
                      key="wizard-step3-back"
                      type="button"
                      variant="outline"
                      onClick={() => setStep(2)}
                      disabled={saving}
                      className="h-9 max-sm:min-h-11 rounded-[6px] px-4 text-[13px] font-medium"
                    >
                      <ArrowLeft className="mr-1.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Back</span>
                    </Button>
                    <Button
                      key="wizard-step3-draft"
                      type="button"
                      variant="outline"
                      onClick={() => void handleFinalSubmit("DRAFT")}
                      isLoading={savingMode === "DRAFT"}
                      disabled={saving}
                      className="h-9 max-sm:min-h-11 rounded-[6px] px-4 text-[13px] font-medium"
                    >
                      Save as draft
                    </Button>
                    <Button
                      key="wizard-step3-publish"
                      type="button"
                      onClick={() => void handleFinalSubmit("PUBLISHED")}
                      isLoading={savingMode === "PUBLISHED"}
                      disabled={saving || sortedQuestions.length === 0}
                      className="h-9 max-sm:min-h-11 rounded-[6px] px-4 text-[13px] font-medium"
                    >
                      Create quiz
                    </Button>
                  </>
                )}
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Temporary Question Preview Modal */}
      {questionModal?.mode === "view" && (
        <QuestionViewDialog
          open
          question={questionModal.row}
          assessmentTitle={values.title.trim() || "New quiz draft"}
          canUpdate
          onClose={() => setQuestionModal(null)}
          onEdit={(row) => {
            setQuestionModalError("");
            setQuestionModal({ mode: "edit", row: row as DraftQuestionRow });
          }}
        />
      )}

      {/* Temporary Visual Question Editor Modal */}
      {(questionModal?.mode === "create" || questionModal?.mode === "edit") && (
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
    </>
  );
}
