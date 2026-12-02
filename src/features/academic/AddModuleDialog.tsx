"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
} from "react";
import {
  File as FileIcon,
  FileText,
  Image as ImageIcon,
  Layers,
  MapPin,
  Presentation,
  RefreshCw,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { toast } from "sonner";
import { Field } from "@/components/forms/Field";
import { Button } from "@/components/ui/Button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/Dialog";
import { formatFileSize } from "@/components/ui/FileDropzone";
import { Input } from "@/components/ui/Input";
import { DropdownSelect } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/textarea";
import { mutate, uploadMultipart } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { parseApiError } from "@/lib/apiErrors";
import { cn } from "@/lib/utils";
import styles from "./ModuleDetailPage.module.css";

interface InstitutionOption {
  id: string;
  name: string;
}

interface Values {
  institutionId: string;
  courseId: string;
  batchId: string;
  title: string;
  sequence: string;
  durationHours: string;
  description: string;
}

type Errors = Partial<Record<keyof Values | "file" | "form", string>>;

/** Matches backend `DOCUMENT_MIME_TYPES` & `EXTENSION_MIME_MAP` in `src/middleware/uploadConfig.ts`. */
const ACCEPTED_MIME_TO_EXT: Record<string, string[]> = {
  "application/pdf": [".pdf"],
  "application/msword": [".doc"],
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
  "application/vnd.ms-powerpoint": [".ppt"],
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": [".pptx"],
  "text/plain": [".txt"],
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "image/webp": [".webp"],
  "image/gif": [".gif"],
};

const ACCEPTED_EXTENSIONS = Object.values(ACCEPTED_MIME_TO_EXT).flat();
const ACCEPTED_MIMES = new Set(Object.keys(ACCEPTED_MIME_TO_EXT));
const MAX_FILE_BYTES = 50 * 1024 * 1024;

const iconForFile = (file: File) => {
  const mime = file.type.toLowerCase();
  const ext = `.${file.name.split(".").pop()?.toLowerCase() ?? ""}`;
  if (mime.startsWith("image/") || [".jpg", ".jpeg", ".png", ".webp", ".gif"].includes(ext)) {
    return ImageIcon;
  }
  if (mime.includes("presentation") || mime.includes("powerpoint") || ext === ".ppt" || ext === ".pptx") {
    return Presentation;
  }
  if (
    ext === ".pdf" ||
    ext === ".doc" ||
    ext === ".docx" ||
    ext === ".txt" ||
    mime.includes("pdf") ||
    mime.includes("word")
  ) {
    return FileText;
  }
  return FileIcon;
};

const isCanceledRequest = (cause: unknown): boolean => {
  if (!cause || typeof cause !== "object") return false;
  const err = cause as { name?: string; code?: string };
  return err.name === "CanceledError" || err.name === "AbortError" || err.code === "ERR_CANCELED";
};

/**
 * Suggested order for a new module of `batchId`. Ordering is unique per scope (the shared curriculum, and each batch on its
 * own), but the shared modules are listed first, so the suggestion continues after both: the number the trainee sees as "next".
 * The server enforces uniqueness (a conflict comes back as a 409), so this is only a convenience, never the guarantee.
 */
const nextSequenceForScope = (courseId: string, batchId: string, existingModules: Row[]): string => {
  if (!courseId) return "1";
  let maxSeq = 0;
  for (const mod of existingModules) {
    if (String(mod.courseId ?? "") !== courseId) continue;
    const moduleBatch = String(mod.batchId ?? "");
    if (moduleBatch && moduleBatch !== batchId) continue;
    const seq = Number(mod.sequence ?? 0);
    if (Number.isFinite(seq) && seq > maxSeq) maxSeq = seq;
  }
  return String(Math.min(999, maxSeq + 1));
};

export interface AddModuleDialogProps {
  open: boolean;
  onClose: () => void;
  onCreated?: () => void;
  institutions: InstitutionOption[];
  courses: Row[];
  batches: Row[];
  existingModules: Row[];
  defaultInstitutionId?: string;
  defaultCourseId?: string;
  defaultBatchId?: string;
}

/**
 * Add module dialog (/trainer/content/modules).
 * Institution -> Course -> Batch are all required: the module is created for ONE batch via
 * POST /courses/:courseId/modules ({ batchId }) and is visible only to that batch. When a file is attached it is
 * uploaded to that module (same course, institution and batch) via POST /materials/upload, using the module id the
 * API returns in `meta.moduleId` - never inferred from the sequence.
 */
export default function AddModuleDialog({
  open,
  onClose,
  onCreated,
  institutions,
  courses,
  batches,
  existingModules,
  defaultInstitutionId = "",
  defaultCourseId = "",
  defaultBatchId = "",
}: AddModuleDialogProps) {
  const [values, setValues] = useState<Values>({
    institutionId: "",
    courseId: "",
    batchId: "",
    title: "",
    sequence: "1",
    durationHours: "",
    description: "",
  });
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [sequenceEdited, setSequenceEdited] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);

  const submittingRef = useRef(false);
  const wasOpenRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const createdModuleRef = useRef<{ courseId: string; moduleId: string } | null>(null);

  const coursesForInstitution = useMemo(() => {
    const sorted = [...courses].sort((a, b) =>
      String(a.name ?? "").localeCompare(String(b.name ?? ""))
    );
    return (instId: string): Row[] => {
      if (institutions.length === 0 || !instId) return sorted;
      const allowedIds = new Set<string>();
      for (const batch of batches) {
        if (String(batch.institutionId ?? "") !== instId) continue;
        const cId = String(batch.courseId ?? "");
        if (cId) allowedIds.add(cId);
      }
      return sorted.filter((c) => allowedIds.has(String(c.id)));
    };
  }, [courses, batches, institutions.length]);

  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!justOpened) return;

    const initialInst =
      institutions.length === 1
        ? institutions[0].id
        : institutions.some((i) => i.id === defaultInstitutionId)
          ? defaultInstitutionId
          : institutions[0]?.id ?? "";

    const allowedCourses = coursesForInstitution(initialInst);
    const initialCourse =
      defaultCourseId && allowedCourses.some((c) => String(c.id) === defaultCourseId)
        ? defaultCourseId
        : allowedCourses.length === 1
          ? String(allowedCourses[0].id)
          : "";

    const initialBatch =
      initialCourse &&
      batches.some(
        (b) =>
          String(b.id) === defaultBatchId &&
          String(b.courseId ?? "") === initialCourse &&
          String(b.institutionId ?? "") === initialInst
      )
        ? defaultBatchId
        : "";

    setValues({
      institutionId: initialInst,
      courseId: initialCourse,
      batchId: initialBatch,
      title: "",
      sequence: nextSequenceForScope(initialCourse, initialBatch, existingModules),
      durationHours: "",
      description: "",
    });
    setSelectedFile(null);
    setIsDragOver(false);
    setUploadProgress(0);
    setSequenceEdited(false);
    setErrors({});
    setSaving(false);
    submittingRef.current = false;
    abortControllerRef.current = null;
    createdModuleRef.current = null;
  }, [
    open,
    institutions,
    batches,
    defaultInstitutionId,
    defaultCourseId,
    defaultBatchId,
    coursesForInstitution,
    existingModules,
  ]);

  const activeInstitutionId = institutions.some((i) => i.id === values.institutionId)
    ? values.institutionId
    : institutions[0]?.id ?? "";

  const availableCourses = useMemo(
    () => coursesForInstitution(activeInstitutionId),
    [coursesForInstitution, activeInstitutionId]
  );

  const eligibleBatches = useMemo(() => {
    if (!values.courseId) return [];
    return batches
      .filter((b) => {
        if (String(b.courseId ?? "") !== values.courseId) return false;
        if (activeInstitutionId && String(b.institutionId ?? "") !== activeInstitutionId) {
          return false;
        }
        return true;
      })
      .sort((a, b) => String(a.name ?? "").localeCompare(String(b.name ?? "")));
  }, [batches, activeInstitutionId, values.courseId]);

  const effectiveBatchId = useMemo(() => {
    if (eligibleBatches.length === 1) return String(eligibleBatches[0].id);
    if (values.batchId && eligibleBatches.some((b) => String(b.id) === values.batchId)) {
      return values.batchId;
    }
    return "";
  }, [eligibleBatches, values.batchId]);

  // Order numbers already taken by this batch's own modules (the shared curriculum has its own, separate numbering).
  const usedSequencesForBatch = useMemo(() => {
    const set = new Set<number>();
    if (!values.courseId || !effectiveBatchId) return set;
    for (const mod of existingModules) {
      if (String(mod.courseId ?? "") !== values.courseId) continue;
      if (String(mod.batchId ?? "") !== effectiveBatchId) continue;
      const seq = Number(mod.sequence);
      if (Number.isInteger(seq) && seq > 0) set.add(seq);
    }
    return set;
  }, [values.courseId, effectiveBatchId, existingModules]);

  // Keep the suggested order in step with the chosen course/batch until the trainer types their own.
  useEffect(() => {
    if (!open || sequenceEdited || createdModuleRef.current) return;
    const suggestion = nextSequenceForScope(values.courseId, effectiveBatchId, existingModules);
    setValues((prev) => (prev.sequence === suggestion ? prev : { ...prev, sequence: suggestion }));
  }, [open, sequenceEdited, values.courseId, effectiveBatchId, existingModules]);

  const handleInstitutionChange = (nextInstId: string) => {
    const nextCourses = coursesForInstitution(nextInstId);
    const keepCourse = nextCourses.some((c) => String(c.id) === values.courseId)
      ? values.courseId
      : nextCourses.length === 1
        ? String(nextCourses[0].id)
        : "";

    createdModuleRef.current = null;
    setValues((prev) => ({
      ...prev,
      institutionId: nextInstId,
      courseId: keepCourse,
      batchId: "",
    }));
    setErrors((prev) => ({
      ...prev,
      institutionId: undefined,
      courseId: undefined,
      batchId: undefined,
      sequence: undefined,
      form: undefined,
    }));
  };

  const handleCourseChange = (nextCourseId: string) => {
    createdModuleRef.current = null;
    setValues((prev) => ({
      ...prev,
      courseId: nextCourseId,
      batchId: "",
    }));
    setErrors((prev) => ({
      ...prev,
      courseId: undefined,
      batchId: undefined,
      sequence: undefined,
      form: undefined,
    }));
  };

  const setField = <K extends keyof Values>(key: K) => (value: Values[K]) => {
    if (key === "sequence") setSequenceEdited(true);
    setValues((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined, form: undefined }));
  };

  const handleFileCandidate = useCallback((candidate: File | null) => {
    if (!candidate) return;
    if (candidate.size === 0) {
      setErrors((prev) => ({
        ...prev,
        file: "This file appears to be empty. Choose a non-empty file.",
      }));
      return;
    }
    if (candidate.size > MAX_FILE_BYTES) {
      setErrors((prev) => ({
        ...prev,
        file: `File exceeds the maximum upload size of ${formatFileSize(MAX_FILE_BYTES)}.`,
      }));
      return;
    }
    const ext = candidate.name.includes(".")
      ? `.${candidate.name.split(".").pop()!.toLowerCase()}`
      : "";
    const mimeOk = candidate.type ? ACCEPTED_MIMES.has(candidate.type.toLowerCase()) : false;
    const extOk = ACCEPTED_EXTENSIONS.includes(ext);
    if (!extOk || (candidate.type && !mimeOk && candidate.type !== "application/octet-stream")) {
      setErrors((prev) => ({
        ...prev,
        file: "Unsupported file format. Allowed: PDF, Word (.doc/.docx), PowerPoint (.ppt/.pptx), Text (.txt), or Images (JPG, PNG, WEBP, GIF).",
      }));
      return;
    }

    setSelectedFile(candidate);
    setErrors((prev) => ({ ...prev, file: undefined, batchId: undefined, form: undefined }));
  }, []);

  const onDropFile = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragOver(false);
    if (saving) return;
    handleFileCandidate(event.dataTransfer.files?.[0] ?? null);
  };

  const validate = (): Errors => {
    const next: Errors = {};
    if (institutions.length > 0 && !activeInstitutionId) {
      next.institutionId = "Select an institution.";
    }
    if (!values.courseId) {
      next.courseId =
        availableCourses.length === 0
          ? "No assigned courses are available for this institution."
          : "Select a course.";
    }

    const title = values.title.trim();
    if (title.length < 2) next.title = "Enter a module title of at least 2 characters.";
    else if (title.length > 200) next.title = "Keep the title within 200 characters.";

    const seqNum = Number(values.sequence);
    if (!createdModuleRef.current) {
      if (!values.sequence.trim() || !Number.isInteger(seqNum) || seqNum < 1 || seqNum > 999) {
        next.sequence = "Enter a whole number between 1 and 999.";
      } else if (usedSequencesForBatch.has(seqNum)) {
        next.sequence = `Order ${seqNum} is already used by another module of this batch.`;
      }
    }

    if (values.durationHours.trim()) {
      const hrs = Number(values.durationHours);
      if (!Number.isFinite(hrs) || hrs < 0.25 || hrs > 1000) {
        next.durationHours = "Enter hours between 0.25 and 1000.";
      }
    }

    if (values.description.length > 2000) {
      next.description = "Keep the description within 2000 characters.";
    }

    // The batch is the visibility boundary, so it is always required - there is no "all batches" option.
    if (!effectiveBatchId) {
      next.batchId =
        !values.courseId
          ? "Select a course first."
          : eligibleBatches.length === 0
            ? "No batch of yours is assigned to this institution and course."
            : "Select the batch that will see this module.";
    }

    return next;
  };

  const handleRequestClose = () => {
    if (saving) {
      if (abortControllerRef.current && selectedFile) {
        abortControllerRef.current.abort();
        toast.info("Upload cancelled.");
        submittingRef.current = false;
        setSaving(false);
        setUploadProgress(0);
        onClose();
      }
      return;
    }
    onClose();
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (submittingRef.current || saving) return;

    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    submittingRef.current = true;
    setSaving(true);
    setUploadProgress(0);
    const controller = new AbortController();
    abortControllerRef.current = controller;

    let moduleJustCreated = false;
    try {
      let moduleId =
        createdModuleRef.current?.courseId === values.courseId
          ? createdModuleRef.current.moduleId
          : "";

      if (!moduleId) {
        const seq = Number(values.sequence);
        const payload: Record<string, unknown> = {
          title: values.title.trim(),
          sequence: seq,
          batchId: effectiveBatchId,
          ...(activeInstitutionId ? { institutionId: activeInstitutionId } : {}),
        };
        if (values.description.trim()) payload.description = values.description.trim();
        if (values.durationHours.trim()) payload.durationHours = Number(values.durationHours);

        const res = await mutate(
          "post",
          `/courses/${encodeURIComponent(values.courseId)}/modules`,
          payload
        );
        moduleJustCreated = true;

        // The API returns the id of the module it just created in `meta.moduleId` (the sequence is not unique
        // across scopes, so it cannot be used to find the new row).
        const createdId = res.meta?.moduleId;
        if (typeof createdId === "string" && createdId) {
          moduleId = createdId;
          createdModuleRef.current = { courseId: values.courseId, moduleId };
        }
      }

      if (selectedFile) {
        if (!moduleId) {
          onCreated?.();
          toast.success("Module created. Attach the file from Learning Materials.");
          onClose();
          return;
        }
        const formData = new FormData();
        formData.append("file", selectedFile);
        const cleanFileTitle = selectedFile.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
        formData.append(
          "title",
          cleanFileTitle.length >= 2 ? cleanFileTitle.slice(0, 200) : values.title.trim()
        );
        formData.append("type", "DOCUMENT");
        if (activeInstitutionId) formData.append("institutionId", activeInstitutionId);
        formData.append("courseId", values.courseId);
        formData.append("batchId", effectiveBatchId);
        formData.append("courseModuleId", moduleId);

        await uploadMultipart("/materials/upload", formData, setUploadProgress, controller.signal);
        toast.success("Module created and file uploaded.");
      } else {
        toast.success("Module created.");
      }

      onCreated?.();
      onClose();
    } catch (cause) {
      if (isCanceledRequest(cause)) return;
      if (moduleJustCreated) onCreated?.();
      const parsed = parseApiError(cause, "Unable to create this module.");
      const prefix =
        moduleJustCreated || createdModuleRef.current
          ? "Module created, but file upload failed: "
          : "";
      setErrors({
        title: parsed.fieldErrors.title,
        sequence:
          parsed.fieldErrors.sequence ??
          (parsed.status === 409 && !moduleJustCreated && !createdModuleRef.current ? parsed.message : undefined),
        durationHours: parsed.fieldErrors.durationHours,
        description: parsed.fieldErrors.description,
        batchId: parsed.fieldErrors.batchId,
        form: `${prefix}${parsed.message}`,
      });
    } finally {
      abortControllerRef.current = null;
      submittingRef.current = false;
      setSaving(false);
    }
  };

  const selectedCourseName =
    availableCourses.find((c) => String(c.id) === values.courseId)?.name ?? "";
  const selectedBatchName =
    eligibleBatches.find((b) => String(b.id) === effectiveBatchId)?.name ?? "";
  const SelectedFileIcon = selectedFile ? iconForFile(selectedFile) : FileText;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) handleRequestClose();
      }}
    >
      <DialogContent
        onInteractOutside={(e) => {
          if (saving) e.preventDefault();
        }}
        onEscapeKeyDown={(e) => {
          if (saving) e.preventDefault();
        }}
        className={cn(
          styles.dialogEnter,
          "flex max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-[840px] flex-col overflow-hidden rounded-[8px] bg-white p-0 sm:w-[calc(100%-2rem)] data-[state=open]:animate-none data-[state=closed]:animate-none"
        )}
      >
        <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {/* Header */}
          <DialogHeader className="shrink-0 flex-row items-center gap-3 space-y-0 border-b border-[#E5E7EB] bg-white px-5 py-4 pr-12">
            <span
              aria-hidden="true"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]"
            >
              <Layers className="h-[18px] w-[18px]" />
            </span>
            <div className="min-w-0 flex-1">
              <DialogTitle className="text-[19px] font-semibold leading-[25px] text-[#142B49]">
                Add module
              </DialogTitle>
              <DialogDescription className="mt-0.5 text-[12px] leading-4 text-[#64748B]">
                Create a course module and optionally attach a learning file.
              </DialogDescription>
            </div>
          </DialogHeader>

          {/* Balanced Two-Column Body */}
          <DialogBody className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5">
            {errors.form && (
              <div
                role="alert"
                className="rounded-[8px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-700"
              >
                {errors.form}
              </div>
            )}

            <div className="grid grid-cols-1 gap-5 md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] md:items-start">
              {/* Left Column: Module Details & Optional Material Upload */}
              <section aria-labelledby="mod-sec-details" className="min-w-0 space-y-4">
                <h3
                  id="mod-sec-details"
                  className="text-[14px] font-semibold leading-[20px] text-[#142B49]"
                >
                  Module details
                </h3>

                <Field id="mod-title" label="Module title" required error={errors.title}>
                  {(p) => (
                    <Input
                      id={p.id}
                      aria-describedby={p.describedBy}
                      aria-invalid={p.invalid}
                      error={p.invalid}
                      disabled={saving || Boolean(createdModuleRef.current)}
                      maxLength={200}
                      placeholder="e.g. Prompt Engineering Fundamentals"
                      value={values.title}
                      onChange={(e) => setField("title")(e.target.value)}
                      className="h-9 rounded-[6px] text-[13.5px]"
                    />
                  )}
                </Field>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field id="mod-sequence" label="Order" required error={errors.sequence}>
                    {(p) => (
                      <Input
                        id={p.id}
                        type="number"
                        min={1}
                        max={999}
                        step={1}
                        aria-describedby={p.describedBy}
                        aria-invalid={p.invalid}
                        error={p.invalid}
                        disabled={saving || Boolean(createdModuleRef.current)}
                        value={values.sequence}
                        onChange={(e) => setField("sequence")(e.target.value)}
                        className="h-9 rounded-[6px] text-[13.5px] tabular-nums"
                      />
                    )}
                  </Field>

                  <Field id="mod-duration" label="Duration (hours)" error={errors.durationHours}>
                    {(p) => (
                      <Input
                        id={p.id}
                        type="number"
                        min={0.25}
                        max={1000}
                        step="0.25"
                        aria-describedby={p.describedBy}
                        aria-invalid={p.invalid}
                        error={p.invalid}
                        disabled={saving || Boolean(createdModuleRef.current)}
                        placeholder="e.g. 4"
                        value={values.durationHours}
                        onChange={(e) => setField("durationHours")(e.target.value)}
                        className="h-9 rounded-[6px] text-[13.5px] tabular-nums"
                      />
                    )}
                  </Field>
                </div>

                <Field id="mod-desc" label="Description" error={errors.description}>
                  {(p) => (
                    <Textarea
                      id={p.id}
                      aria-describedby={p.describedBy}
                      aria-invalid={p.invalid}
                      error={p.invalid}
                      disabled={saving || Boolean(createdModuleRef.current)}
                      rows={2}
                      maxLength={2000}
                      placeholder="Optional overview or topics covered in this module"
                      value={values.description}
                      onChange={(e) => setField("description")(e.target.value)}
                      className="min-h-[68px] resize-y rounded-[6px] text-[13.5px] leading-[19px]"
                    />
                  )}
                </Field>

                {/* Optional Module Document Upload */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="block text-[13px] font-medium leading-[18px] text-[#142B49]">
                      Module file <span className="font-normal text-[#64748B]">(optional)</span>
                    </span>
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={ACCEPTED_EXTENSIONS.join(",")}
                    disabled={saving}
                    className="hidden"
                    onChange={(e) => {
                      handleFileCandidate(e.target.files?.[0] ?? null);
                      e.target.value = "";
                    }}
                  />

                  {!selectedFile ? (
                    <div
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (!saving) setIsDragOver(true);
                      }}
                      onDragLeave={(e) => {
                        e.preventDefault();
                        setIsDragOver(false);
                      }}
                      onDrop={onDropFile}
                      onClick={() => {
                        if (!saving) fileInputRef.current?.click();
                      }}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if ((e.key === "Enter" || e.key === " ") && !saving) {
                          e.preventDefault();
                          fileInputRef.current?.click();
                        }
                      }}
                      className={cn(
                        "flex cursor-pointer flex-col items-center justify-center rounded-[8px] border border-dashed px-4 py-4 text-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] motion-reduce:transition-none",
                        isDragOver
                          ? "border-[#DE896A] bg-[#FDF3F0]"
                          : errors.file
                            ? "border-red-300 bg-red-50/40"
                            : "border-[#CBD5E1] bg-white hover:border-[#DE896A]/70 hover:bg-[#FDF3F0]/40"
                      )}
                    >
                      <span
                        className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]"
                        aria-hidden="true"
                      >
                        <UploadCloud className="h-[18px] w-[18px]" />
                      </span>
                      <p className="mt-2 text-[13px] font-medium text-[#142B49]">
                        Drag and drop a file here, or{" "}
                        <span className="font-semibold text-[#8C4438] underline underline-offset-2">
                          browse
                        </span>
                      </p>
                      <p className="mt-1 text-[11.5px] leading-4 text-[#64748B]">
                        PDF, Word, PowerPoint, Text, or Images · Max 50 MB
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5 rounded-[8px] border border-[#E5E7EB] bg-white p-3">
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex min-w-0 flex-1 items-start gap-2.5">
                          <span
                            className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] border border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]"
                            aria-hidden="true"
                          >
                            <SelectedFileIcon className="h-4 w-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p
                              className="break-all text-[13px] font-medium leading-[18px] text-[#142B49]"
                              title={selectedFile.name}
                            >
                              {selectedFile.name}
                            </p>
                            <p className="mt-0.5 text-[12px] tabular-nums text-[#64748B]">
                              {formatFileSize(selectedFile.size)}
                            </p>
                          </div>
                        </div>

                        {!saving && (
                          <div className="flex shrink-0 items-center gap-1">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => fileInputRef.current?.click()}
                              className="h-7 gap-1 rounded-[6px] px-2 text-[12px]"
                            >
                              <RefreshCw className="h-3 w-3" aria-hidden="true" />
                              Replace
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => {
                                setSelectedFile(null);
                                setErrors((prev) => ({
                                  ...prev,
                                  file: undefined,
                                  batchId: undefined,
                                }));
                              }}
                              aria-label="Remove selected file"
                              className="h-7 w-7 rounded-[6px] text-[#64748B] hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>
                          </div>
                        )}
                      </div>

                      {saving && (
                        <div className="space-y-1" role="status" aria-live="polite">
                          <div className="flex items-center justify-between text-[12px] text-[#64748B]">
                            <span>
                              {uploadProgress < 100
                                ? "Uploading module file…"
                                : "Finalising module…"}
                            </span>
                            <span className="font-medium tabular-nums text-[#142B49]">
                              {uploadProgress}%
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E5E7EB]">
                            <div
                              className="h-full rounded-full bg-[#DE896A] transition-[width] duration-150 motion-reduce:transition-none"
                              style={{ width: `${uploadProgress}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {errors.file && (
                    <p role="alert" className="text-helper font-medium text-destructive">
                      {errors.file}
                    </p>
                  )}
                </div>
              </section>

              {/* Right Column: Warm-Tinted Academic Mapping Card */}
              <aside
                aria-labelledby="mod-sec-mapping"
                className="min-w-0 space-y-4 rounded-[8px] border border-[#F5D0C5]/80 bg-[#FDF8F6] p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3
                    id="mod-sec-mapping"
                    className="text-[14px] font-semibold leading-[20px] text-[#142B49]"
                  >
                    Academic mapping
                  </h3>
                </div>

                {institutions.length > 0 && (
                  <Field
                    id="mod-institution"
                    label="Institution"
                    required
                    error={errors.institutionId}
                  >
                    {(p) =>
                      institutions.length === 1 ? (
                        <div
                          id={p.id}
                          className="flex h-9 items-center gap-2 rounded-[6px] border border-[#E5E7EB] bg-white px-3 text-[13.5px] text-[#142B49]"
                          title={institutions[0].name}
                        >
                          <MapPin
                            className="h-3.5 w-3.5 shrink-0 text-[#DE896A]"
                            aria-hidden="true"
                          />
                          <span className="truncate font-medium">{institutions[0].name}</span>
                        </div>
                      ) : (
                        <DropdownSelect
                          id={p.id}
                          describedBy={p.describedBy}
                          invalid={p.invalid}
                          disabled={saving || Boolean(createdModuleRef.current)}
                          value={activeInstitutionId}
                          onValueChange={handleInstitutionChange}
                          className="h-9 rounded-[6px] bg-white text-[13.5px]"
                          options={institutions.map((i) => ({ value: i.id, label: i.name }))}
                        />
                      )
                    }
                  </Field>
                )}

                <Field id="mod-course" label="Course" required error={errors.courseId}>
                  {(p) => (
                    <DropdownSelect
                      id={p.id}
                      describedBy={p.describedBy}
                      invalid={p.invalid}
                      disabled={
                        saving || availableCourses.length === 0 || Boolean(createdModuleRef.current)
                      }
                      value={values.courseId}
                      onValueChange={handleCourseChange}
                      placeholder={
                        availableCourses.length === 0 ? "No courses available" : "Select a course"
                      }
                      className="h-9 rounded-[6px] bg-white text-[13.5px]"
                      options={[
                        {
                          value: "",
                          label:
                            availableCourses.length === 0
                              ? "No courses in this institution"
                              : "Select a course",
                        },
                        ...availableCourses.map((c) => ({
                          value: String(c.id),
                          label: String(c.name ?? "Course"),
                          description: c.code ? String(c.code) : undefined,
                        })),
                      ]}
                    />
                  )}
                </Field>

                {/* Batch: the visibility boundary of the module (required, no "all batches" option) */}
                {(
                  <Field
                    id="mod-batch"
                    label="Batch"
                    required
                    error={errors.batchId}
                    hint={
                      values.courseId && eligibleBatches.length === 0
                        ? "No batch of yours is assigned to this institution and course."
                        : undefined
                    }
                  >
                    {(p) =>
                      eligibleBatches.length === 1 ? (
                        <div
                          id={p.id}
                          className="flex h-9 items-center justify-between gap-2 rounded-[6px] border border-[#E5E7EB] bg-white px-3 text-[13.5px] text-[#142B49]"
                          title={String(eligibleBatches[0].name ?? "")}
                        >
                          <span className="truncate font-medium">
                            {String(eligibleBatches[0].name ?? "")}
                          </span>
                          {eligibleBatches[0].code ? (
                            <span className="shrink-0 text-[11.5px] tabular-nums text-[#64748B]">
                              {String(eligibleBatches[0].code)}
                            </span>
                          ) : null}
                        </div>
                      ) : (
                        <DropdownSelect
                          id={p.id}
                          describedBy={p.describedBy}
                          invalid={p.invalid}
                          disabled={
                            saving ||
                            !values.courseId ||
                            eligibleBatches.length === 0 ||
                            Boolean(createdModuleRef.current)
                          }
                          value={effectiveBatchId}
                          onValueChange={setField("batchId")}
                          placeholder={
                            !values.courseId
                              ? "Select a course first"
                              : eligibleBatches.length === 0
                                ? "No assigned batches"
                                : "Select a batch"
                          }
                          className="h-9 rounded-[6px] bg-white text-[13.5px]"
                          options={[
                            {
                              value: "",
                              label:
                                eligibleBatches.length === 0
                                  ? "No batches available"
                                  : "Select a batch",
                            },
                            ...eligibleBatches.map((b) => ({
                              value: String(b.id),
                              label: String(b.name ?? "Batch"),
                              description: b.code ? String(b.code) : undefined,
                            })),
                          ]}
                        />
                      )
                    }
                  </Field>
                )}

                {/* Concise Summary Note */}
                <div className="rounded-[6px] border border-[#E5E7EB] bg-white px-3 py-2.5 text-[12px] leading-[17px] text-[#64748B]">
                  {selectedCourseName && selectedBatchName ? (
                    <>
                      This module will be added to{" "}
                      <span className="font-medium text-[#142B49]">{String(selectedCourseName)}</span> for{" "}
                      <span className="font-medium text-[#142B49]">{String(selectedBatchName)}</span> only.{" "}
                      {selectedFile
                        ? "The attached file is uploaded to the same batch and module."
                        : "Trainees of other batches will not see it."}
                    </>
                  ) : (
                    "Select the institution, course and batch this module is for. It is visible only to that batch."
                  )}
                </div>
              </aside>
            </div>
          </DialogBody>

          {/* Footer */}
          <DialogFooter className="shrink-0 border-t border-[#E5E7EB] bg-white px-5 py-3.5 sm:flex-row sm:justify-end sm:gap-2.5">
            <Button
              type="button"
              variant="outline"
              onClick={handleRequestClose}
              disabled={saving && !selectedFile}
              className="h-9 rounded-[6px] px-4 text-[13px] font-medium"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              isLoading={saving}
              disabled={saving || availableCourses.length === 0}
              className="h-9 rounded-[6px] px-4 text-[13px] font-medium"
            >
              {saving && selectedFile
                ? uploadProgress < 100
                  ? `Uploading (${uploadProgress}%)`
                  : "Saving…"
                : createdModuleRef.current
                  ? "Retry upload"
                  : selectedFile
                    ? "Create & upload"
                    : "Create module"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
