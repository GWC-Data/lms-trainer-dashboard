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
  FolderOpen,
  Image as ImageIcon,
  Link2,
  Lock,
  MapPin,
  Presentation,
  RefreshCw,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { toast } from "sonner";
import { StatusBadge } from "@/components/data/StatusBadge";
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
import { listAll, mutate, uploadMultipart } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { parseApiError } from "@/lib/apiErrors";
import { cn } from "@/lib/utils";
import { useAppSelector } from "@/store/hooks";
import styles from "./MaterialForm.module.css";

type ResourceSource = "UPLOAD" | "LINK";

interface Values {
  title: string;
  description: string;
  type: string;
  source: ResourceSource;
  institutionId: string;
  courseId: string;
  batchId: string;
  courseModuleId: string;
  externalUrl: string;
  status: string;
}

type Errors = Partial<Record<keyof Values | "file" | "form", string>>;

/** Trainer UI exposes Document and Link material types. */
const MATERIAL_TYPES = [
  { value: "DOCUMENT", label: "Document" },
  { value: "LINK", label: "Link" },
];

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
const MAX_FILE_BYTES = 50 * 1024 * 1024; // 50 MB default backend limit (`MATERIAL_MAX_FILE_MB`)

const empty: Values = {
  title: "",
  description: "",
  type: "DOCUMENT",
  source: "UPLOAD",
  institutionId: "",
  courseId: "",
  batchId: "",
  courseModuleId: "",
  externalUrl: "",
  status: "ACTIVE",
};

// Backend validates string length (5-2000); enforce http(s) here so unsafe schemes cannot be saved.
const isHttpUrl = (value: string) => {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
};

const iconForFile = (file: File) => {
  const mime = file.type.toLowerCase();
  const ext = `.${file.name.split(".").pop()?.toLowerCase() ?? ""}`;
  if (mime.startsWith("image/") || [".jpg", ".jpeg", ".png", ".webp", ".gif"].includes(ext)) {
    return ImageIcon;
  }
  if (mime.includes("presentation") || mime.includes("powerpoint") || ext === ".ppt" || ext === ".pptx") {
    return Presentation;
  }
  if (ext === ".pdf" || ext === ".doc" || ext === ".docx" || ext === ".txt" || mime.includes("pdf") || mime.includes("word")) {
    return FileText;
  }
  return FileIcon;
};

const isCanceledRequest = (cause: unknown): boolean => {
  if (!cause || typeof cause !== "object") return false;
  const err = cause as { name?: string; code?: string };
  return err.name === "CanceledError" || err.name === "AbortError" || err.code === "ERR_CANCELED";
};

export interface MaterialLockedContext {
  courseId: string;
  courseName: string;
  courseModuleId: string;
  moduleTitle: string;
  moduleSequence?: number;
}

export interface MaterialFormProps {
  row: Row | null;
  open: boolean;
  onClose: () => void;
  /** Default institution filter inherited from the Materials list when opening creation. */
  institutionId?: string;
  /** Locks Course and Module when opened from Module Details while keeping Institution/Batch scoped. */
  lockedContext?: MaterialLockedContext;
  /** Optional callback invoked with the newly created/uploaded material record. */
  onCreated?: (material: Row) => void;
}

/**
 * Shared Add / Edit learning material dialog used by both Learning Materials and Module Details.
 * Supports direct multipart upload to POST /materials/upload, external links via POST /materials,
 * edits via PUT /materials/:id, and strict Institution -> Course -> Batch -> Module scope cascading.
 */
export default function MaterialForm({
  row,
  open,
  onClose,
  institutionId: defaultInstitutionId,
  lockedContext,
  onCreated,
}: MaterialFormProps) {
  const editing = Boolean(row);
  const user = useAppSelector((state) => state.auth.user);
  const canReadModules = user?.permissions?.includes("module:read") ?? false;

  const [values, setValues] = useState<Values>(empty);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);

  const submittingRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [courses, setCourses] = useState<Row[]>([]);
  const [batches, setBatches] = useState<Row[]>([]);
  const [modules, setModules] = useState<Row[]>([]);
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [loadingModules, setLoadingModules] = useState(false);
  const [optionsError, setOptionsError] = useState("");

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setSaving(false);
    setUploadProgress(0);
    setSelectedFile(null);
    setIsDragOver(false);
    submittingRef.current = false;
    abortControllerRef.current = null;

    if (row) {
      setValues({
        title: String(row.title ?? ""),
        description: String(row.description ?? ""),
        type: String(row.type ?? "DOCUMENT"),
        source: row.hasFile === true || row.fileName ? "UPLOAD" : "LINK",
        institutionId: String(row.institutionId ?? ""),
        courseId: String(row.courseId ?? ""),
        batchId: String(row.batchId ?? ""),
        courseModuleId: String(row.courseModuleId ?? ""),
        externalUrl: String(row.externalUrl ?? ""),
        status: String(row.status ?? "ACTIVE"),
      });
    } else {
      setValues({
        ...empty,
        institutionId: defaultInstitutionId ?? "",
        courseId: lockedContext?.courseId ?? "",
        courseModuleId: lockedContext?.courseModuleId ?? "",
      });
    }
  }, [
    open,
    row,
    defaultInstitutionId,
    lockedContext?.courseId,
    lockedContext?.courseModuleId,
  ]);

  // Fetch trainer-authorised courses and batches on create.
  useEffect(() => {
    if (!open || editing) return;
    let cancelled = false;
    setLoadingOptions(true);
    setOptionsError("");
    Promise.all([listAll("/courses"), listAll("/batches")])
      .then(([courseRows, batchRows]) => {
        if (cancelled) return;
        const scopedBatches = lockedContext?.courseId
          ? batchRows.filter((b) => String(b.courseId ?? "") === lockedContext.courseId)
          : batchRows;
        setCourses(courseRows);
        setBatches(scopedBatches);
      })
      .catch((cause) => {
        if (cancelled) return;
        setCourses([]);
        setBatches([]);
        setOptionsError(parseApiError(cause, "Unable to load your assigned courses and batches.").message);
      })
      .finally(() => {
        if (!cancelled) setLoadingOptions(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, editing, lockedContext?.courseId]);

  // Authorized institutions derived strictly from batch.institutionId.
  const institutions = useMemo(() => {
    const map = new Map<string, string>();
    for (const batch of batches) {
      const id = String(batch.institutionId ?? "");
      if (id) map.set(id, String(batch.institutionName ?? "Institution"));
    }
    return Array.from(map, ([id, name]) => ({ id, name })).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
  }, [batches]);

  // Keep selected institution valid; auto-select if 1 exists (or fallback to first assigned institution).
  const activeInstitutionId = useMemo(() => {
    if (institutions.length === 0) return "";
    if (values.institutionId && institutions.some((i) => i.id === values.institutionId)) {
      return values.institutionId;
    }
    if (defaultInstitutionId && institutions.some((i) => i.id === defaultInstitutionId)) {
      return defaultInstitutionId;
    }
    return institutions[0].id;
  }, [institutions, values.institutionId, defaultInstitutionId]);

  // Courses authorised to the trainer within the selected institution (matched strictly by courseId).
  const institutionCourses = useMemo(() => {
    if (!activeInstitutionId) return [];
    const allowedCourseIds = new Set(
      batches
        .filter((b) => String(b.institutionId ?? "") === activeInstitutionId)
        .map((b) => String(b.courseId ?? ""))
        .filter(Boolean)
    );
    const matched = courses.filter((c) => allowedCourseIds.has(String(c.id)));
    return [...matched].sort((a, b) =>
      String(a.name ?? "").localeCompare(String(b.name ?? ""))
    );
  }, [batches, courses, activeInstitutionId]);

  // Authorised batches within BOTH the selected institution AND selected course.
  const activeCourseId = lockedContext?.courseId ?? values.courseId;
  const eligibleBatches = useMemo(() => {
    if (!activeInstitutionId || !activeCourseId) return [];
    return batches
      .filter(
        (b) =>
          String(b.institutionId ?? "") === activeInstitutionId &&
          String(b.courseId ?? "") === activeCourseId
      )
      .sort((a, b) => String(a.name ?? "").localeCompare(String(b.name ?? "")));
  }, [batches, activeInstitutionId, activeCourseId]);

  // Automatically select the batch when exactly one eligible batch exists; otherwise require a valid choice.
  const effectiveBatchId = useMemo(() => {
    if (eligibleBatches.length === 1) return String(eligibleBatches[0].id);
    if (values.batchId && eligibleBatches.some((b) => String(b.id) === values.batchId)) {
      return values.batchId;
    }
    return "";
  }, [eligibleBatches, values.batchId]);

  // Load modules for the active course when creating (unless locked) or editing.
  useEffect(() => {
    if (!open || !canReadModules || !activeCourseId || lockedContext) {
      setModules([]);
      setLoadingModules(false);
      return;
    }
    let cancelled = false;
    setLoadingModules(true);
    // Shared modules plus this batch's own - never another batch's modules.
    const moduleBatchId = editing ? String(row?.batchId ?? "") : effectiveBatchId;
    listAll(
      `/courses/${encodeURIComponent(activeCourseId)}/modules`,
      moduleBatchId ? { batchId: moduleBatchId } : {}
    )
      .then((rows) => {
        if (!cancelled) setModules(rows);
      })
      .catch(() => {
        if (!cancelled) setModules([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingModules(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, canReadModules, activeCourseId, lockedContext, editing, row?.batchId, effectiveBatchId]);

  const setField = <K extends keyof Values>(key: K) => (value: Values[K]) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined, form: undefined }));
  };

  const handleInstitutionChange = (nextInstitutionId: string) => {
    setValues((prev) => ({
      ...prev,
      institutionId: nextInstitutionId,
      courseId: lockedContext ? prev.courseId : "",
      batchId: "",
      courseModuleId: lockedContext ? prev.courseModuleId : "",
    }));
    setErrors((prev) => ({
      ...prev,
      institutionId: undefined,
      courseId: undefined,
      batchId: undefined,
      courseModuleId: undefined,
      form: undefined,
    }));
  };

  const handleCourseChange = (nextCourseId: string) => {
    setValues((prev) => ({
      ...prev,
      courseId: nextCourseId,
      batchId: "",
      courseModuleId: "",
    }));
    setErrors((prev) => ({
      ...prev,
      courseId: undefined,
      batchId: undefined,
      courseModuleId: undefined,
      form: undefined,
    }));
  };

  const handleFileCandidate = useCallback(
    (candidate: File | null) => {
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
          file: "Unsupported file format. Allowed: PDF, Word (.doc/.docx), PowerPoint (.ppt/.pptx), Text (.txt), and Images (JPG, PNG, WEBP, GIF).",
        }));
        return;
      }

      setSelectedFile(candidate);
      setErrors((prev) => ({ ...prev, file: undefined, form: undefined }));
      setValues((prev) => {
        if (prev.title.trim()) return prev;
        const suggested = candidate.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
        return suggested.length >= 2 ? { ...prev, title: suggested.slice(0, 200) } : prev;
      });
    },
    []
  );

  const onDropFile = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragOver(false);
    if (saving) return;
    const dropped = event.dataTransfer.files?.[0] ?? null;
    handleFileCandidate(dropped);
  };

  const hasStoredFile = Boolean(editing && (row?.hasFile === true || row?.fileName || row?.filePath));

  const validate = (): Errors => {
    const next: Errors = {};
    const title = values.title.trim();
    if (title.length < 2) next.title = "Enter a title of at least 2 characters.";
    else if (title.length > 200) next.title = "Keep the title within 200 characters.";

    if (values.description.length > 2000) {
      next.description = "Keep the description within 2000 characters.";
    }

    if (editing) {
      const url = values.externalUrl.trim();
      if (!url && !hasStoredFile) {
        next.externalUrl = "Enter a valid URL starting with http:// or https://.";
      } else if (url) {
        if (url.length > 2000) {
          next.externalUrl = "The link is too long (2000 characters at most).";
        } else if (!isHttpUrl(url)) {
          next.externalUrl = "Enter a valid URL starting with http:// or https://.";
        }
      }
      return next;
    }

    if (values.source === "UPLOAD") {
      if (!selectedFile) {
        next.file = "Select a file from your device to upload.";
      }
    } else {
      const url = values.externalUrl.trim();
      if (!url) {
        next.externalUrl = "Enter the resource URL starting with http:// or https://.";
      } else if (url.length > 2000) {
        next.externalUrl = "The URL is too long (2000 characters at most).";
      } else if (!isHttpUrl(url)) {
        next.externalUrl = "Enter a full URL starting with http:// or https://.";
      }
    }

    if (!activeInstitutionId) {
      next.institutionId = "No institution assignment found for your account.";
    }
    if (!activeCourseId) {
      next.courseId = "Choose a course.";
    }
    if (!effectiveBatchId) {
      next.batchId =
        activeCourseId && eligibleBatches.length === 0
          ? "No authorized batch is assigned to you for this institution and course."
          : "Choose the batch that will see this material.";
    }

    return next;
  };

  const handleRequestClose = () => {
    if (saving) {
      if (abortControllerRef.current && !editing && values.source === "UPLOAD") {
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

    try {
      const trimmedTitle = values.title.trim();
      const trimmedDesc = values.description.trim();

      if (editing) {
        const trimmedUrl = values.externalUrl.trim();
        await mutate("put", `/materials/${encodeURIComponent(String(row!.id))}`, {
          title: trimmedTitle,
          type: values.type,
          status: values.status,
          ...(trimmedUrl ? { externalUrl: trimmedUrl } : {}),
          ...(trimmedDesc ? { description: trimmedDesc } : {}),
          ...(values.courseModuleId ? { courseModuleId: values.courseModuleId } : {}),
        });
        toast.success("Material saved.");
        onClose();
        return;
      }

      const resolvedModuleId = lockedContext?.courseModuleId ?? values.courseModuleId;

      if (values.source === "UPLOAD" && selectedFile) {
        const formData = new FormData();
        formData.append("file", selectedFile);
        formData.append("title", trimmedTitle);
        formData.append("type", values.type || "DOCUMENT");
        formData.append("institutionId", activeInstitutionId);
        formData.append("courseId", activeCourseId);
        formData.append("batchId", effectiveBatchId);
        if (resolvedModuleId) formData.append("courseModuleId", resolvedModuleId);
        if (trimmedDesc) formData.append("description", trimmedDesc);

        const res = await uploadMultipart(
          "/materials/upload",
          formData,
          setUploadProgress,
          controller.signal
        );
        toast.success("Learning material uploaded.");
        onCreated?.(res.data);
        onClose();
        return;
      }

      const res = await mutate("post", "/materials", {
        title: trimmedTitle,
        type: values.type || "LINK",
        externalUrl: values.externalUrl.trim(),
        batchId: effectiveBatchId,
        ...(resolvedModuleId ? { courseModuleId: resolvedModuleId } : {}),
        ...(trimmedDesc ? { description: trimmedDesc } : {}),
      });
      toast.success("Learning material added.");
      onCreated?.(res.data);
      onClose();
    } catch (cause) {
      if (isCanceledRequest(cause)) return;
      const parsed = parseApiError(cause, "Unable to save this material.");
      const mapped: Errors = {};
      for (const key of [
        "title",
        "description",
        "type",
        "institutionId",
        "courseId",
        "batchId",
        "courseModuleId",
        "externalUrl",
        "status",
      ] as const) {
        if (parsed.fieldErrors[key]) mapped[key] = parsed.fieldErrors[key];
      }
      setErrors({ ...mapped, form: parsed.message });
    } finally {
      abortControllerRef.current = null;
      submittingRef.current = false;
      setSaving(false);
    }
  };

  const visibilityHint = editing
    ? "Course and batch assignments remain fixed after creation."
    : effectiveBatchId
      ? values.courseModuleId || lockedContext?.courseModuleId
        ? "Visible to enrolled trainees in the selected batch under this module."
        : "Visible to enrolled trainees in the selected batch."
      : "Select an institution, course, and batch to define who sees this material.";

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
          "flex max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-[880px] flex-col overflow-hidden rounded-[8px] bg-white p-0 sm:w-[calc(100%-2rem)] data-[state=open]:animate-none data-[state=closed]:animate-none"
        )}
      >
        <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {/* Header */}
          <DialogHeader className="shrink-0 flex-row items-center gap-3 space-y-0 border-b border-[#E5E7EB] bg-white px-5 py-4 pr-12">
            <span
              aria-hidden="true"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]"
            >
              <FolderOpen className="h-[18px] w-[18px]" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <DialogTitle className="text-[20px] font-semibold leading-[26px] text-[#142B49]">
                  {editing ? "Edit learning material" : "Add learning material"}
                </DialogTitle>
                {editing && row?.status != null && <StatusBadge status={row.status} showDot />}
              </div>
              <DialogDescription className="mt-0.5 text-[12px] leading-4 text-[#64748B]">
                {editing
                  ? "Update material metadata, module link, or availability."
                  : "Share learning resources with your trainees."}
              </DialogDescription>
            </div>
          </DialogHeader>

          {/* Scrollable 60:40 Body */}
          <DialogBody className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5">
            {errors.form && (
              <div
                role="alert"
                className="rounded-[8px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-700"
              >
                {errors.form}
              </div>
            )}
            {optionsError && (
              <div
                role="alert"
                className="rounded-[8px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-700"
              >
                {optionsError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-5 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] md:items-start">
              {/* Left Section (~60%): Resource Details */}
              <section aria-labelledby="m-sec-details" className="min-w-0 space-y-4">
                <h3
                  id="m-sec-details"
                  className="text-[14.5px] font-semibold leading-[20px] text-[#142B49]"
                >
                  Resource details
                </h3>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-[minmax(0,1fr)_168px]">
                  <Field id="m-title" label="Material title" required error={errors.title}>
                    {(p) => (
                      <Input
                        id={p.id}
                        aria-describedby={p.describedBy}
                        aria-invalid={p.invalid}
                        error={p.invalid}
                        maxLength={200}
                        disabled={saving}
                        placeholder="e.g. Week 2 study guide"
                        value={values.title}
                        onChange={(e) => setField("title")(e.target.value)}
                        className="h-9 max-sm:min-h-11 rounded-[6px] text-[13.5px] max-sm:text-base"
                      />
                    )}
                  </Field>

                  <Field id="m-type" label="Material type">
                    {(p) => (
                      <DropdownSelect
                        id={p.id}
                        describedBy={p.describedBy}
                        invalid={p.invalid}
                        disabled={saving}
                        value={values.type}
                        onValueChange={setField("type")}
                        className="h-9 max-sm:min-h-11 rounded-[6px] text-[13.5px] max-sm:text-base"
                        options={
                          editing &&
                          values.type &&
                          !MATERIAL_TYPES.some((item) => item.value === values.type)
                            ? [
                                ...MATERIAL_TYPES,
                                {
                                  value: values.type,
                                  label:
                                    values.type.charAt(0) + values.type.slice(1).toLowerCase(),
                                },
                              ]
                            : MATERIAL_TYPES
                        }
                      />
                    )}
                  </Field>
                </div>

                {/* Resource Source Selector (Create only) */}
                {!editing && (
                  <div className="space-y-1.5">
                    <span className="block text-[13px] font-medium leading-[18px] text-[#142B49]">
                      Resource source
                    </span>
                    <div
                      role="radiogroup"
                      aria-label="Resource source"
                      className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
                    >
                      <button
                        type="button"
                        role="radio"
                        aria-checked={values.source === "UPLOAD"}
                        disabled={saving}
                        onClick={() => {
                          setValues((prev) => ({ ...prev, source: "UPLOAD" }));
                          setErrors((prev) => ({
                            ...prev,
                            externalUrl: undefined,
                            form: undefined,
                          }));
                        }}
                        className={cn(
                          "flex items-start gap-2.5 rounded-[8px] border px-3 py-2.5 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] motion-reduce:transition-none",
                          values.source === "UPLOAD"
                            ? "border-[#DE896A] bg-[#FDF3F0]"
                            : "border-[#E5E7EB] bg-white hover:border-[#CBD5E1]"
                        )}
                      >
                        <span
                          className={cn(
                            "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] transition-colors duration-150",
                            values.source === "UPLOAD"
                              ? "bg-white text-[#DE896A]"
                              : "bg-[#F8FAFC] text-[#64748B]"
                          )}
                          aria-hidden="true"
                        >
                          <UploadCloud className="h-4 w-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-[13px] font-semibold leading-4 text-[#142B49]">
                            Upload file
                          </span>
                          <span className="mt-0.5 block text-[12px] leading-4 text-[#64748B]">
                            From your device
                          </span>
                        </span>
                      </button>

                      <button
                        type="button"
                        role="radio"
                        aria-checked={values.source === "LINK"}
                        disabled={saving}
                        onClick={() => {
                          setValues((prev) => ({ ...prev, source: "LINK" }));
                          setErrors((prev) => ({ ...prev, file: undefined, form: undefined }));
                        }}
                        className={cn(
                          "flex items-start gap-2.5 rounded-[8px] border px-3 py-2.5 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] motion-reduce:transition-none",
                          values.source === "LINK"
                            ? "border-[#DE896A] bg-[#FDF3F0]"
                            : "border-[#E5E7EB] bg-white hover:border-[#CBD5E1]"
                        )}
                      >
                        <span
                          className={cn(
                            "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] transition-colors duration-150",
                            values.source === "LINK"
                              ? "bg-white text-[#DE896A]"
                              : "bg-[#F8FAFC] text-[#64748B]"
                          )}
                          aria-hidden="true"
                        >
                          <Link2 className="h-4 w-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-[13px] font-semibold leading-4 text-[#142B49]">
                            External link
                          </span>
                          <span className="mt-0.5 block text-[12px] leading-4 text-[#64748B]">
                            Website, Drive or SharePoint
                          </span>
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Conditional Source Area */}
                {!editing && values.source === "UPLOAD" ? (
                  <div key="upload-source" className={cn(styles.fieldEnter, "space-y-1.5")}>
                    <span className="block text-[13px] font-medium leading-[18px] text-[#142B49]">
                      Document file <span className="text-[#DE896A]">*</span>
                    </span>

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
                          "flex cursor-pointer flex-col items-center justify-center rounded-[8px] border border-dashed px-5 py-6 text-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] motion-reduce:transition-none",
                          isDragOver
                            ? "border-[#DE896A] bg-[#FDF3F0]"
                            : errors.file
                              ? "border-red-300 bg-red-50/40"
                              : "border-[#CBD5E1] bg-white hover:border-[#DE896A]/70 hover:bg-[#FDF3F0]/40"
                        )}
                      >
                        <span
                          className="flex h-10 w-10 items-center justify-center rounded-[8px] border border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]"
                          aria-hidden="true"
                        >
                          <UploadCloud className="h-5 w-5" />
                        </span>
                        <p className="mt-2.5 text-[13.5px] font-medium text-[#142B49]">
                          Drag and drop your file here
                        </p>
                        <p className="mt-1 text-[12px] text-[#64748B]">
                          or{" "}
                          <span className="font-semibold text-[#8C4438] underline underline-offset-2">
                            browse files
                          </span>
                        </p>
                        <p className="mt-2 text-[12px] leading-4 text-[#64748B]">
                          PDF, Word (.doc, .docx), PowerPoint (.ppt, .pptx), Text (.txt), or Images (JPG, PNG, WEBP, GIF) · Max 50 MB
                        </p>
                      </div>
                    ) : (
                      <div
                        className={cn(
                          styles.fieldEnter,
                          "space-y-3 rounded-[8px] border border-[#E5E7EB] bg-white p-3.5"
                        )}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 flex-1 items-start gap-2.5">
                            <span
                              className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] border border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]"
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
                                className="h-8 gap-1 rounded-[6px] px-2.5 text-[12px]"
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
                                  setErrors((prev) => ({ ...prev, file: undefined }));
                                }}
                                aria-label="Remove selected file"
                                className="h-8 w-8 rounded-[6px] text-[#64748B] hover:bg-red-50 hover:text-red-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </Button>
                            </div>
                          )}
                        </div>

                        {saving && (
                          <div className="space-y-1.5" role="status" aria-live="polite">
                            <div className="flex items-center justify-between text-[12px] text-[#64748B]">
                              <span>
                                {uploadProgress < 100
                                  ? "Uploading file…"
                                  : "Saving to library…"}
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
                ) : (
                  <div key="link-source" className={cn(styles.fieldEnter, "space-y-3")}>
                    {editing && hasStoredFile && (
                      <div className="flex items-center gap-3 rounded-[8px] border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] border border-[#E5E7EB] bg-white text-[#DE896A]">
                          <FileText className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13px] font-medium text-[#142B49]" title={String(row?.fileName ?? "")}>
                            {String(row?.fileName ?? "Attached file")}
                          </p>
                          <p className="text-[12px] text-[#64748B] tabular-nums">
                            {typeof row?.sizeBytes === "number" && row.sizeBytes > 0
                              ? `${formatFileSize(row.sizeBytes)} · Stored document`
                              : "Stored document"}
                          </p>
                        </div>
                      </div>
                    )}

                    <Field
                      id="m-url"
                      label="Resource URL"
                      required={!hasStoredFile}
                      error={errors.externalUrl}
                      hint={
                        editing && hasStoredFile
                          ? "Optional external mirror link (website, Google Drive, or SharePoint)."
                          : "Hosted document, website, Google Drive, or SharePoint link."
                      }
                    >
                      {(p) => (
                        <div className="relative">
                          <Link2
                            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
                            aria-hidden="true"
                          />
                          <Input
                            id={p.id}
                            type="url"
                            inputMode="url"
                            disabled={saving}
                            aria-describedby={p.describedBy}
                            aria-invalid={p.invalid}
                            error={p.invalid}
                            placeholder="https://"
                            className="h-9 max-sm:min-h-11 rounded-[6px] pl-9 text-[13.5px] max-sm:text-base"
                            value={values.externalUrl}
                            onChange={(e) => setField("externalUrl")(e.target.value)}
                          />
                        </div>
                      )}
                    </Field>
                  </div>
                )}

                <Field id="m-desc" label="Description" error={errors.description}>
                  {(p) => (
                    <Textarea
                      id={p.id}
                      aria-describedby={p.describedBy}
                      aria-invalid={p.invalid}
                      error={p.invalid}
                      rows={2}
                      maxLength={2000}
                      disabled={saving}
                      placeholder="Optional summary or notes for trainees"
                      value={values.description}
                      onChange={(e) => setField("description")(e.target.value)}
                      className="min-h-[72px] resize-y rounded-[6px] text-[13.5px] leading-[19px] max-sm:text-base"
                    />
                  )}
                </Field>
              </section>

              {/* Right Section (~40%): Neutral Assignment Settings */}
              <aside
                aria-labelledby="m-sec-assignment"
                className="min-w-0 space-y-3.5 rounded-[8px] border border-[#E5E7EB] bg-[#F8FAFC] p-4"
              >
                <h3
                  id="m-sec-assignment"
                  className="text-[14.5px] font-semibold leading-[20px] text-[#142B49]"
                >
                  Assignment settings
                </h3>

                {editing ? (
                  <>
                    <div className="space-y-1.5 rounded-[8px] border border-[#E5E7EB] bg-white px-3 py-2.5">
                      <div className="flex items-center gap-1.5 text-[12px] font-medium text-[#64748B]">
                        <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Fixed after creation</span>
                      </div>
                      <dl className="space-y-1 pt-0.5 text-[13px]">
                        {row?.institutionName ? (
                          <div className="flex items-baseline justify-between gap-2">
                            <dt className="shrink-0 text-[12px] text-[#64748B]">Institution</dt>
                            <dd className="min-w-0 break-words text-right font-medium text-[#142B49]">
                              {String(row.institutionName)}
                            </dd>
                          </div>
                        ) : null}
                        <div className="flex items-baseline justify-between gap-2">
                          <dt className="shrink-0 text-[12px] text-[#64748B]">Course</dt>
                          <dd className="min-w-0 break-words text-right font-medium text-[#142B49]">
                            {String(row?.courseName ?? "—")}
                          </dd>
                        </div>
                        <div className="flex items-baseline justify-between gap-2">
                          <dt className="shrink-0 text-[12px] text-[#64748B]">Batch</dt>
                          <dd className="min-w-0 break-words text-right font-medium text-[#142B49]">
                            {row?.batchId ? String(row?.batchName ?? "—") : "All batches"}
                          </dd>
                        </div>
                      </dl>
                    </div>

                    {canReadModules && (
                      <Field
                        id="m-module"
                        label="Module (optional)"
                        error={errors.courseModuleId}
                      >
                        {(p) => (
                          <DropdownSelect
                            id={p.id}
                            describedBy={p.describedBy}
                            invalid={p.invalid}
                            disabled={saving || loadingModules || modules.length === 0}
                            value={values.courseModuleId}
                            onValueChange={setField("courseModuleId")}
                            placeholder={loadingModules ? "Loading modules..." : "No module"}
                            className="h-9 max-sm:min-h-11 rounded-[6px] bg-white text-[13.5px] max-sm:text-base"
                            options={[
                              {
                                value: "",
                                label: loadingModules ? "Loading modules..." : "No module",
                              },
                              ...modules.map((m) => ({
                                value: String(m.id),
                                label: `${String(m.sequence)}. ${String(m.title)}`,
                              })),
                            ]}
                          />
                        )}
                      </Field>
                    )}

                    <Field
                      id="m-status"
                      label="Status"
                      hint="Archived materials are hidden from trainees."
                    >
                      {(p) => (
                        <DropdownSelect
                          id={p.id}
                          describedBy={p.describedBy}
                          invalid={p.invalid}
                          disabled={saving}
                          value={values.status}
                          onValueChange={setField("status")}
                          className="h-9 max-sm:min-h-11 rounded-[6px] bg-white text-[13.5px] max-sm:text-base"
                          options={[
                            { value: "ACTIVE", label: "Active" },
                            { value: "INACTIVE", label: "Inactive" },
                            { value: "ARCHIVED", label: "Archived" },
                          ]}
                        />
                      )}
                    </Field>
                  </>
                ) : (
                  <>
                    {/* 1. Institution */}
                    <Field
                      id="m-institution"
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
                              className="h-3.5 w-3.5 shrink-0 text-[#64748B]"
                              aria-hidden="true"
                            />
                            <span className="truncate font-medium">{institutions[0].name}</span>
                          </div>
                        ) : (
                          <DropdownSelect
                            id={p.id}
                            describedBy={p.describedBy}
                            invalid={p.invalid}
                            disabled={saving || loadingOptions || institutions.length === 0}
                            value={activeInstitutionId}
                            onValueChange={handleInstitutionChange}
                            placeholder={
                              loadingOptions
                                ? "Loading institutions..."
                                : institutions.length === 0
                                  ? "No institutions assigned"
                                  : "Select an institution"
                            }
                            className="h-9 max-sm:min-h-11 rounded-[6px] bg-white text-[13.5px] max-sm:text-base"
                            options={
                              institutions.length > 0
                                ? institutions.map((i) => ({ value: i.id, label: i.name }))
                                : [{ value: "", label: loadingOptions ? "Loading institutions..." : "No institutions assigned" }]
                            }
                          />
                        )
                      }
                    </Field>

                    {/* 2. Course */}
                    {lockedContext ? (
                      <div className="space-y-1.5">
                        <span className="block text-[13px] font-medium leading-[18px] text-[#142B49]">
                          Course
                        </span>
                        <div
                          className="flex h-9 items-center justify-between gap-2 rounded-[6px] border border-[#E5E7EB] bg-white px-3 text-[13.5px] text-[#142B49]"
                          title={lockedContext.courseName}
                        >
                          <span className="truncate font-medium">{lockedContext.courseName}</span>
                          <Lock className="h-3.5 w-3.5 shrink-0 text-[#64748B]" aria-hidden="true" />
                        </div>
                      </div>
                    ) : (
                      <Field id="m-course" label="Course" required error={errors.courseId}>
                        {(p) => (
                          <DropdownSelect
                            id={p.id}
                            describedBy={p.describedBy}
                            invalid={p.invalid}
                            disabled={
                              saving ||
                              loadingOptions ||
                              !activeInstitutionId ||
                              institutionCourses.length === 0
                            }
                            value={values.courseId}
                            onValueChange={handleCourseChange}
                            placeholder={
                              loadingOptions
                                ? "Loading courses..."
                                : institutionCourses.length === 0
                                  ? "No courses assigned"
                                  : "Select a course"
                            }
                            className="h-9 max-sm:min-h-11 rounded-[6px] bg-white text-[13.5px] max-sm:text-base"
                            options={[
                              {
                                value: "",
                                label: loadingOptions
                                  ? "Loading courses..."
                                  : institutionCourses.length === 0
                                    ? "No courses in this institution"
                                    : "Select a course",
                              },
                              ...institutionCourses.map((c) => ({
                                value: String(c.id),
                                label: String(c.name),
                              })),
                            ]}
                          />
                        )}
                      </Field>
                    )}

                    {/* 3. Batch (strictly scoped, no unrestricted All batches option) */}
                    <Field
                      id="m-batch"
                      label="Batch"
                      required
                      error={errors.batchId}
                      hint={
                        activeCourseId && !loadingOptions && eligibleBatches.length === 0
                          ? "No authorized batch is assigned to you for this selection."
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
                              !activeCourseId ||
                              loadingOptions ||
                              eligibleBatches.length === 0
                            }
                            value={effectiveBatchId}
                            onValueChange={(next) => {
                              setField("batchId")(next);
                              setField("courseModuleId")("");
                            }}
                            placeholder={
                              !activeCourseId
                                ? "Choose a course first"
                                : loadingOptions
                                  ? "Loading batches..."
                                  : eligibleBatches.length === 0
                                    ? "No batches available"
                                    : "Select a batch"
                            }
                            className="h-9 max-sm:min-h-11 rounded-[6px] bg-white text-[13.5px] max-sm:text-base"
                            options={[
                              {
                                value: "",
                                label: !activeCourseId
                                  ? "Choose a course first"
                                  : loadingOptions
                                    ? "Loading batches..."
                                    : eligibleBatches.length === 0
                                      ? "No batches available"
                                      : "Select a batch",
                              },
                              ...eligibleBatches.map((b) => ({
                                value: String(b.id),
                                label: String(b.name),
                                description: b.code ? String(b.code) : undefined,
                              })),
                            ]}
                          />
                        )
                      }
                    </Field>

                    {/* 4. Module */}
                    {lockedContext ? (
                      <div className="space-y-1.5">
                        <span className="block text-[13px] font-medium leading-[18px] text-[#142B49]">
                          Module
                        </span>
                        <div
                          className="flex h-9 items-center justify-between gap-2 rounded-[6px] border border-[#E5E7EB] bg-white px-3 text-[13.5px] text-[#142B49]"
                          title={lockedContext.moduleTitle}
                        >
                          <span className="truncate font-medium">
                            {lockedContext.moduleSequence != null
                              ? `${lockedContext.moduleSequence}. ${lockedContext.moduleTitle}`
                              : lockedContext.moduleTitle}
                          </span>
                          <Lock className="h-3.5 w-3.5 shrink-0 text-[#64748B]" aria-hidden="true" />
                        </div>
                      </div>
                    ) : canReadModules ? (
                      <Field
                        id="m-module"
                        label="Module (optional)"
                        error={errors.courseModuleId}
                        hint={
                          activeCourseId && !loadingModules && modules.length === 0
                            ? "No modules yet; listed under batch resources."
                            : undefined
                        }
                      >
                        {(p) => (
                          <DropdownSelect
                            id={p.id}
                            describedBy={p.describedBy}
                            invalid={p.invalid}
                            disabled={
                              saving || !activeCourseId || loadingModules || modules.length === 0
                            }
                            value={values.courseModuleId}
                            onValueChange={setField("courseModuleId")}
                            placeholder={loadingModules ? "Loading modules..." : "No module"}
                            className="h-9 max-sm:min-h-11 rounded-[6px] bg-white text-[13.5px] max-sm:text-base"
                            options={[
                              {
                                value: "",
                                label: loadingModules ? "Loading modules..." : "No module",
                              },
                              ...modules.map((m) => ({
                                value: String(m.id),
                                label: `${String(m.sequence)}. ${String(m.title)}`,
                              })),
                            ]}
                          />
                        )}
                      </Field>
                    ) : null}
                  </>
                )}

                <p className="border-t border-[#E5E7EB] pt-3 text-[12px] leading-[17px] text-[#64748B]">
                  {visibilityHint}
                </p>
              </aside>
            </div>
          </DialogBody>

          {/* Sticky Footer */}
          <DialogFooter className="shrink-0 border-t border-[#E5E7EB] bg-white px-5 py-3.5 sm:flex-row sm:justify-end sm:gap-2.5">
            <Button
              type="button"
              variant="outline"
              onClick={handleRequestClose}
              disabled={saving && (editing || values.source !== "UPLOAD")}
              className="h-9 max-sm:min-h-11 rounded-[6px] px-4 text-[13px] font-medium"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              isLoading={saving}
              disabled={saving}
              className="h-9 max-sm:min-h-11 rounded-[6px] px-4 text-[13px] font-medium"
            >
              {editing
                ? "Save changes"
                : saving && values.source === "UPLOAD"
                  ? uploadProgress < 100
                    ? `Uploading (${uploadProgress}%)`
                    : "Saving material…"
                  : "Add material"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
