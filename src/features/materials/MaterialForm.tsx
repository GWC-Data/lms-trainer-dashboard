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
import { createPortal } from "react-dom";
import {
  AlertCircle,
  BookOpen,
  Building2,
  File as FileIcon,
  FileText,
  Image as ImageIcon,
  Layers,
  Link2,
  Lock,
  Presentation,
  RefreshCw,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { formatFileSize } from "@/components/ui/FileDropzone";
import { Input } from "@/components/ui/Input";
import type { DropdownOption } from "@/components/ui/Select";
import { DropdownSelect } from "@/components/ui/Select";
import { Skeleton } from "@/components/ui/Skeleton";
import { Textarea } from "@/components/ui/textarea";
import { listAll, mutate, uploadMultipart } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { parseApiError } from "@/lib/apiErrors";
import { isBatchCancelled } from "@/lib/batchStatus";
import { cn } from "@/lib/utils";
import { useAppSelector } from "@/store/hooks";
import {
  BatchSelectionList,
  InstitutionMultiSelect,
  ModuleChoice,
  type PanelInstitution,
} from "./BatchAssignmentPanel";
import styles from "./MaterialForm.module.css";

type ResourceSource = "UPLOAD" | "LINK";

interface Values {
  title: string;
  description: string;
  source: ResourceSource;
  courseId: string;
  courseModuleId: string;
  externalUrl: string;
  status: string;
}

type Errors = Partial<Record<keyof Values | "institutionIds" | "batchId" | "file" | "form", string>>;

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
const configuredMaxMb = Number(process.env.NEXT_PUBLIC_MATERIAL_MAX_FILE_MB);
const MAX_FILE_MB = Number.isFinite(configuredMaxMb) && configuredMaxMb > 0 ? configuredMaxMb : 50;
const MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024;

const emptyValues: Values = {
  title: "",
  description: "",
  source: "UPLOAD",
  courseId: "",
  courseModuleId: "",
  externalUrl: "",
  status: "ACTIVE",
};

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

function FormField({
  id,
  label,
  required,
  optional,
  error,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  optional?: boolean;
  error?: string;
  children: (props: { id: string; describedBy?: string; invalid: boolean }) => React.ReactNode;
}) {
  const describedBy = error ? `${id}-error` : undefined;
  return (
    <div className="min-w-0 space-y-1.5">
      <label htmlFor={id} className="block text-[13px] font-medium leading-[18px] text-[#142B49]">
        {label}
        {required && <span className="text-[#DE896A]"> *</span>}
        {optional && <span className="ml-1.5 text-[11.5px] font-normal text-[#64748B]">(optional)</span>}
      </label>
      {children({ id, describedBy, invalid: Boolean(error) })}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-[12px] font-medium leading-4 text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export interface MaterialLockedContext {
  courseId: string;
  courseName: string;
  courseModuleId: string;
  moduleTitle: string;
  moduleSequence?: number;
}

export interface MaterialFormProps {
  /** Existing material when editing; omit (or null) to create a new one. */
  row?: Row | null;
  /** Cancel pressed (or an in-flight upload aborted). The parent decides where to go. */
  onCancel: () => void;
  /** A create or save succeeded. `material` is the created record (undefined after an edit). */
  onSaved: (material?: Row) => void;
  /** Must be referentially stable. Reports whether unsaved changes exist. */
  onDirtyChange?: (dirty: boolean) => void;
  /**
   * When given, Cancel and the submit button render into this element (e.g. the page header) instead of an inline
   * bar under the form. The buttons are tied to the form through the `form` attribute.
   */
  actionsContainer?: HTMLElement | null;
  /** Optional initial institution hint; never restricts eligible institutions. */
  institutionId?: string;
  /** Locks Course and Module when used from Module Details while keeping Institution/Batch scoped. */
  lockedContext?: MaterialLockedContext;
}

const FORM_ID = "material-form";

const initialValues = (row: Row | null, lockedContext: MaterialLockedContext | undefined): Values =>
  row
    ? {
        title: String(row.title ?? ""),
        description: String(row.description ?? ""),
        source: row.hasFile === true || row.fileName ? "UPLOAD" : "LINK",
        courseId: String(row.courseId ?? ""),
        courseModuleId: String(row.courseModuleId ?? ""),
        externalUrl: String(row.externalUrl ?? ""),
        status: String(row.status ?? "ACTIVE"),
      }
    : {
        ...emptyValues,
        courseId: lockedContext?.courseId ?? "",
        courseModuleId: lockedContext?.courseModuleId ?? "",
      };

/**
 * Page-level Add / Edit learning material form using a 55:45 layout, simplified Resource details,
 * and cascading Course -> Institutions -> Batches -> Module academic scope.
 */
export default function MaterialForm({
  row = null,
  onCancel,
  onSaved,
  onDirtyChange,
  actionsContainer,
  institutionId,
  lockedContext,
}: MaterialFormProps) {
  const editing = Boolean(row);
  const user = useAppSelector((state) => state.auth.user);
  const canReadModules = user?.permissions?.includes("module:read") ?? false;

  const [initial] = useState<Values>(() => initialValues(row, lockedContext));
  const [values, setValues] = useState<Values>(initial);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);

  const submittingRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const institutionPresetRef = useRef(false);

  const [batches, setBatches] = useState<Row[]>([]);
  const [loadingOptions, setLoadingOptions] = useState(!row);
  const [optionsError, setOptionsError] = useState("");
  const [optionsTick, setOptionsTick] = useState(0);

  // Load all active assigned batches across institutions; never filtered by the URL institutionId param.
  useEffect(() => {
    if (editing) return;
    let cancelled = false;
    setLoadingOptions(true);
    setOptionsError("");
    listAll("/batches")
      .then((rows) => {
        if (cancelled) return;
        const usable = rows.filter((b) => !isBatchCancelled(b));
        setBatches(lockedContext?.courseId ? usable.filter((b) => String(b.courseId ?? "") === lockedContext.courseId) : usable);
      })
      .catch((cause) => {
        if (cancelled) return;
        setBatches([]);
        setOptionsError(parseApiError(cause, "Unable to load your assigned batches.").message);
      })
      .finally(() => {
        if (!cancelled) setLoadingOptions(false);
      });
    return () => {
      cancelled = true;
    };
  }, [editing, lockedContext?.courseId, optionsTick]);

  // Courses the trainer teaches, keyed strictly by courseId.
  const courseOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const batch of batches) {
      const id = String(batch.courseId ?? "");
      if (id) map.set(id, String(batch.courseName ?? "Course"));
    }
    return Array.from(map, ([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [batches]);

  const activeCourseId = useMemo(() => {
    if (lockedContext) return lockedContext.courseId;
    if (editing) return values.courseId;
    if (courseOptions.length === 1) return courseOptions[0].id;
    return courseOptions.some((c) => c.id === values.courseId) ? values.courseId : "";
  }, [lockedContext, editing, courseOptions, values.courseId]);

  // All institutions & batches where the trainer is assigned to the selected course.
  const courseInstitutions = useMemo<PanelInstitution[]>(() => {
    if (!activeCourseId) return [];
    const map = new Map<string, PanelInstitution>();
    for (const b of batches) {
      if (String(b.courseId ?? "") !== activeCourseId) continue;
      const instId = String(b.institutionId ?? "");
      const batchId = String(b.id ?? "");
      if (!instId || !batchId) continue;
      let group = map.get(instId);
      if (!group) {
        group = { id: instId, name: String(b.institutionName ?? "Institution"), batches: [] };
        map.set(instId, group);
      }
      group.batches.push({ id: batchId, name: String(b.name ?? "Batch"), code: b.code ? String(b.code) : undefined });
    }
    const groups = Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
    for (const g of groups) g.batches.sort((a, b) => a.name.localeCompare(b.name));
    return groups;
  }, [batches, activeCourseId]);

  const [selectedInstitutionIds, setSelectedInstitutionIds] = useState<string[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [added, setAdded] = useState<string[]>([]);
  const [failures, setFailures] = useState<Record<string, string>>({});
  const [sharedModuleId, setSharedModuleId] = useState("");
  const [batchModuleIds, setBatchModuleIds] = useState<Record<string, string>>({});
  const [scopeEdited, setScopeEdited] = useState(false);

  // Pre-seed initial institution from query param if present without restricting multi-institution choice.
  useEffect(() => {
    if (editing || institutionPresetRef.current || !institutionId || courseInstitutions.length <= 1) return;
    if (!courseInstitutions.some((i) => i.id === institutionId)) return;
    institutionPresetRef.current = true;
    setSelectedInstitutionIds((prev) => (prev.length > 0 ? prev : [institutionId]));
  }, [editing, institutionId, courseInstitutions]);

  // Auto-select the institution when only one is available for the selected course.
  const activeInstitutionIds = useMemo(() => {
    if (courseInstitutions.length === 1) return [courseInstitutions[0].id];
    const allowed = new Set(courseInstitutions.map((i) => i.id));
    return selectedInstitutionIds.filter((id) => allowed.has(id));
  }, [courseInstitutions, selectedInstitutionIds]);

  const visibleInstitutions = useMemo(() => {
    const activeSet = new Set(activeInstitutionIds);
    return courseInstitutions.filter((inst) => activeSet.has(inst.id));
  }, [courseInstitutions, activeInstitutionIds]);

  const visibleBatchIds = useMemo(
    () => visibleInstitutions.flatMap((i) => i.batches.map((b) => b.id)),
    [visibleInstitutions]
  );

  // Only batches within the selected institutions that have not been added yet are targeted.
  const targetIds = useMemo(
    () => selectedIds.filter((id) => visibleBatchIds.includes(id) && !added.includes(id)),
    [selectedIds, visibleBatchIds, added]
  );

  // Auto-select sole eligible batch when the course only has one batch total.
  useEffect(() => {
    const allIds = courseInstitutions.flatMap((i) => i.batches.map((b) => b.id));
    if (editing || allIds.length !== 1) return;
    const only = allIds[0];
    setSelectedIds((prev) => (prev.length > 0 || added.includes(only) ? prev : [only]));
  }, [editing, courseInstitutions, added]);

  // Fetch modules per selected batch (shared modules + each batch's own modules).
  const [modulesByBatch, setModulesByBatch] = useState<Record<string, Row[]>>({});
  const [loadingModules, setLoadingModules] = useState(false);
  const editBatchKey = String(row?.batchId ?? "");
  const targetKey = targetIds.join(",");
  useEffect(() => {
    const keys = editing ? [editBatchKey] : targetKey ? targetKey.split(",") : [];
    if (!canReadModules || !activeCourseId || lockedContext || keys.length === 0) {
      setModulesByBatch({});
      setLoadingModules(false);
      return;
    }
    let cancelled = false;
    setLoadingModules(true);
    Promise.all(
      keys.map(async (key) => {
        const list = await listAll(`/courses/${encodeURIComponent(activeCourseId)}/modules`, key ? { batchId: key } : {});
        return [key, list] as const;
      })
    )
      .then((entries) => {
        if (!cancelled) setModulesByBatch(Object.fromEntries(entries));
      })
      .catch(() => {
        if (!cancelled) setModulesByBatch({});
      })
      .finally(() => {
        if (!cancelled) setLoadingModules(false);
      });
    return () => {
      cancelled = true;
    };
  }, [canReadModules, activeCourseId, lockedContext, editing, editBatchKey, targetKey]);

  const modules = modulesByBatch[editBatchKey] ?? [];
  const moduleLabel = (m: Row) => `${String(m.sequence)}. ${String(m.title)}`;
  const specificModules = (batchId: string) =>
    (modulesByBatch[batchId] ?? []).filter((m) => String(m.batchId ?? "") === batchId);

  const sharedModules = useMemo(() => {
    const lists = targetIds.map((id) => modulesByBatch[id]).filter((l): l is Row[] => Array.isArray(l));
    if (lists.length === 0) return [];
    return lists[0].filter((m) => !m.batchId && lists.every((l) => l.some((x) => String(x.id) === String(m.id))));
  }, [targetIds, modulesByBatch]);
  const sharedChoice = sharedModules.some((m) => String(m.id) === sharedModuleId) ? sharedModuleId : "";

  const moduleFor = (batchId: string): string => {
    if (lockedContext) return lockedContext.courseModuleId;
    if (!canReadModules) return "";
    const own = batchModuleIds[batchId];
    if (own && specificModules(batchId).some((m) => String(m.id) === own)) return own;
    return sharedChoice;
  };

  const scopeState: "loading" | "error" | "empty" | "ready" = editing
    ? "ready"
    : loadingOptions
      ? "loading"
      : optionsError
        ? "error"
        : batches.length === 0
          ? "empty"
          : "ready";

  const hasStoredFile = Boolean(editing && (row?.hasFile === true || row?.fileName || row?.filePath));

  const isFormValid = useMemo(() => {
    const trimmedTitle = values.title.trim();
    if (trimmedTitle.length < 2 || trimmedTitle.length > 200) return false;
    if (values.description.length > 2000) return false;

    const trimmedUrl = values.externalUrl.trim();
    if (editing) {
      if (!trimmedUrl && !hasStoredFile) return false;
      if (trimmedUrl && (trimmedUrl.length > 2000 || !isHttpUrl(trimmedUrl))) return false;
      return true;
    }

    if (values.source === "UPLOAD") {
      if (!selectedFile) return false;
    } else {
      if (!trimmedUrl || trimmedUrl.length > 2000 || !isHttpUrl(trimmedUrl)) return false;
    }

    if (scopeState !== "ready" || !activeCourseId || activeInstitutionIds.length === 0 || targetIds.length === 0) {
      return false;
    }

    return true;
  }, [
    values.title,
    values.description,
    values.externalUrl,
    values.source,
    editing,
    hasStoredFile,
    selectedFile,
    scopeState,
    activeCourseId,
    activeInstitutionIds.length,
    targetIds.length,
  ]);

  const dirty = editing
    ? values.title !== initial.title ||
      values.description !== initial.description ||
      values.externalUrl !== initial.externalUrl ||
      values.courseModuleId !== initial.courseModuleId ||
      values.status !== initial.status
    : Boolean(selectedFile) ||
      values.title !== initial.title ||
      values.description !== initial.description ||
      values.externalUrl !== initial.externalUrl ||
      values.source !== initial.source ||
      sharedModuleId !== "" ||
      Object.values(batchModuleIds).some(Boolean) ||
      scopeEdited;

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  const setField = <K extends keyof Values>(key: K) => (value: Values[K]) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined, form: undefined }));
  };

  const handleCourseChange = (nextCourseId: string) => {
    setScopeEdited(true);
    setValues((prev) => ({ ...prev, courseId: nextCourseId, courseModuleId: "" }));
    setSelectedInstitutionIds([]);
    setSelectedIds([]);
    setAdded([]);
    setFailures({});
    setSharedModuleId("");
    setBatchModuleIds({});
    setErrors((prev) => ({
      ...prev,
      courseId: undefined,
      institutionIds: undefined,
      batchId: undefined,
      courseModuleId: undefined,
      form: undefined,
    }));
  };

  const handleInstitutionsChange = (nextInstIds: string[]) => {
    setScopeEdited(true);
    setSelectedInstitutionIds(nextInstIds);
    const nextInstSet = new Set(nextInstIds);
    const allowedBatches = new Set(
      courseInstitutions.filter((inst) => nextInstSet.has(inst.id)).flatMap((inst) => inst.batches.map((b) => b.id))
    );
    setSelectedIds((prev) => prev.filter((id) => allowedBatches.has(id)));
    setFailures((prev) => {
      const next: Record<string, string> = {};
      for (const [bId, msg] of Object.entries(prev)) {
        if (allowedBatches.has(bId)) next[bId] = msg;
      }
      return next;
    });
    setBatchModuleIds((prev) => {
      const next: Record<string, string> = {};
      for (const [bId, modId] of Object.entries(prev)) {
        if (allowedBatches.has(bId)) next[bId] = modId;
      }
      return next;
    });
    setErrors((prev) => ({ ...prev, institutionIds: undefined, batchId: undefined, form: undefined }));
  };

  const clearBatchErrors = () => setErrors((prev) => ({ ...prev, batchId: undefined, form: undefined }));

  const toggleBatch = (batchId: string, next: boolean) => {
    setScopeEdited(true);
    setSelectedIds((prev) =>
      lockedContext ? (next ? [batchId] : []) : next ? (prev.includes(batchId) ? prev : [...prev, batchId]) : prev.filter((id) => id !== batchId)
    );
    clearBatchErrors();
  };

  const toggleInstitution = (instId: string, next: boolean) => {
    setScopeEdited(true);
    const ids = (courseInstitutions.find((i) => i.id === instId)?.batches ?? [])
      .map((b) => b.id)
      .filter((id) => !added.includes(id));
    setSelectedIds((prev) => (next ? Array.from(new Set([...prev, ...ids])) : prev.filter((id) => !ids.includes(id))));
    clearBatchErrors();
  };

  const handleFileCandidate = useCallback((candidate: File | null) => {
    if (!candidate) return;
    if (candidate.size === 0) {
      setErrors((prev) => ({ ...prev, file: "This file appears to be empty. Choose a non-empty file." }));
      return;
    }
    if (candidate.size > MAX_FILE_BYTES) {
      setErrors((prev) => ({
        ...prev,
        file: `File exceeds the maximum upload size of ${formatFileSize(MAX_FILE_BYTES)}.`,
      }));
      return;
    }
    const ext = candidate.name.includes(".") ? `.${candidate.name.split(".").pop()!.toLowerCase()}` : "";
    const mimeOk = candidate.type ? ACCEPTED_MIMES.has(candidate.type.toLowerCase()) : false;
    const extOk = ACCEPTED_EXTENSIONS.includes(ext);
    if (!extOk || (candidate.type && !mimeOk && candidate.type !== "application/octet-stream")) {
      setErrors((prev) => ({
        ...prev,
        file: "Unsupported format. Allowed: PDF, Word, PowerPoint, Text, and Images.",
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
  }, []);

  const onDropFile = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragOver(false);
    if (saving) return;
    handleFileCandidate(event.dataTransfer.files?.[0] ?? null);
  };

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
        if (url.length > 2000) next.externalUrl = "The link is too long (2000 characters at most).";
        else if (!isHttpUrl(url)) next.externalUrl = "Enter a valid URL starting with http:// or https://.";
      }
      return next;
    }

    if (values.source === "UPLOAD") {
      if (!selectedFile) next.file = "Select a file from your device to upload.";
    } else {
      const url = values.externalUrl.trim();
      if (!url) next.externalUrl = "Enter a URL starting with http:// or https://.";
      else if (url.length > 2000) next.externalUrl = "The URL is too long (2000 characters at most).";
      else if (!isHttpUrl(url)) next.externalUrl = "Enter a full URL starting with http:// or https://.";
    }

    if (!activeCourseId) next.courseId = "Choose a course.";
    if (activeCourseId && activeInstitutionIds.length === 0) next.institutionIds = "Select at least one institution.";
    if (targetIds.length === 0) {
      next.batchId =
        activeCourseId && courseInstitutions.length === 0
          ? "No authorized batch is assigned to you for this course."
          : "Select at least one batch.";
    }

    return next;
  };

  const handleCancel = () => {
    if (saving) {
      if (abortControllerRef.current && !editing && values.source === "UPLOAD") {
        abortControllerRef.current.abort();
        toast.info("Upload cancelled.");
        submittingRef.current = false;
        setSaving(false);
        setUploadProgress(0);
        onDirtyChange?.(false);
        onCancel();
      }
      return;
    }
    onCancel();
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
        const editType = row?.type ? String(row.type) : hasStoredFile ? "DOCUMENT" : "LINK";
        await mutate("put", `/materials/${encodeURIComponent(String(row!.id))}`, {
          title: trimmedTitle,
          type: editType,
          status: values.status,
          ...(trimmedUrl ? { externalUrl: trimmedUrl } : {}),
          ...(trimmedDesc ? { description: trimmedDesc } : {}),
          ...(values.courseModuleId ? { courseModuleId: values.courseModuleId } : {}),
        });
        onDirtyChange?.(false);
        toast.success("Material saved.");
        onSaved();
        return;
      }

      // Automatically determine backend material type from Resource source.
      const resolvedType = values.source === "UPLOAD" ? "DOCUMENT" : "LINK";

      setFailures({});
      const targets = targetIds.map((id) => ({ batchId: id, courseModuleId: moduleFor(id) }));
      const institutionOf = (id: string) => String(batches.find((b) => String(b.id) === id)?.institutionId ?? "");

      if (targets.length > 1) {
        const formData = new FormData();
        if (values.source === "UPLOAD" && selectedFile) formData.append("file", selectedFile);
        formData.append("title", trimmedTitle);
        formData.append("type", resolvedType);
        formData.append("courseId", activeCourseId);
        formData.append(
          "targets",
          JSON.stringify(targets.map((t) => ({ batchId: t.batchId, ...(t.courseModuleId ? { courseModuleId: t.courseModuleId } : {}) })))
        );
        if (trimmedDesc) formData.append("description", trimmedDesc);
        if (values.source === "LINK") formData.append("externalUrl", values.externalUrl.trim());

        const res = await uploadMultipart("/materials/distribute", formData, setUploadProgress, controller.signal);
        const outcome = res.data as unknown as { results?: Array<{ batchId: string; status: string; message?: string }> };
        const results = outcome.results ?? [];
        const okIds = results.filter((r) => r.status !== "FAILED").map((r) => r.batchId);
        const failed = results.filter((r) => r.status === "FAILED");
        if (failed.length === 0) {
          onDirtyChange?.(false);
          toast.success(`Learning material added to ${okIds.length} batches.`);
          onSaved();
          return;
        }
        setAdded((prev) => Array.from(new Set([...prev, ...okIds])));
        setSelectedIds((prev) => prev.filter((id) => !okIds.includes(id)));
        setFailures(Object.fromEntries(failed.map((f) => [f.batchId, f.message || "Could not be saved."])));
        setErrors({
          form:
            okIds.length > 0
              ? `Added to ${okIds.length} of ${targets.length} batches. ${failed.length} failed — fix the issue and try again.`
              : "The material could not be added to any of the selected batches.",
        });
        if (okIds.length > 0) toast.warning("Material added to some batches only.");
        return;
      }

      const batchId = targets[0].batchId;
      const resolvedModuleId = targets[0].courseModuleId;

      if (values.source === "UPLOAD" && selectedFile) {
        const formData = new FormData();
        formData.append("file", selectedFile);
        formData.append("title", trimmedTitle);
        formData.append("type", resolvedType);
        formData.append("institutionId", institutionOf(batchId));
        formData.append("courseId", activeCourseId);
        formData.append("batchId", batchId);
        if (resolvedModuleId) formData.append("courseModuleId", resolvedModuleId);
        if (trimmedDesc) formData.append("description", trimmedDesc);

        const res = await uploadMultipart("/materials/upload", formData, setUploadProgress, controller.signal);
        onDirtyChange?.(false);
        toast.success("Learning material uploaded.");
        onSaved(res.data);
        return;
      }

      const res = await mutate("post", "/materials", {
        title: trimmedTitle,
        type: resolvedType,
        externalUrl: values.externalUrl.trim(),
        batchId,
        ...(resolvedModuleId ? { courseModuleId: resolvedModuleId } : {}),
        ...(trimmedDesc ? { description: trimmedDesc } : {}),
      });
      onDirtyChange?.(false);
      toast.success("Learning material added.");
      onSaved(res.data);
    } catch (cause) {
      if (isCanceledRequest(cause)) return;
      const parsed = parseApiError(cause, "Unable to save this material.");
      const mapped: Errors = {};
      for (const key of ["title", "description", "courseId", "batchId", "courseModuleId", "externalUrl", "status"] as const) {
        if (parsed.fieldErrors[key]) mapped[key] = parsed.fieldErrors[key];
      }
      setErrors({ ...mapped, form: parsed.message });
    } finally {
      abortControllerRef.current = null;
      submittingRef.current = false;
      setSaving(false);
    }
  };

  const SelectedFileIcon = selectedFile ? iconForFile(selectedFile) : FileText;
  const btn = "h-9 max-sm:min-h-11 max-sm:flex-1 rounded-[6px] px-4 text-[13px] font-medium";
  const actions = (
    <>
      <Button type="button" variant="outline" onClick={handleCancel} disabled={saving && (editing || values.source !== "UPLOAD")} className={btn}>
        Cancel
      </Button>
      <Button type="submit" form={FORM_ID} isLoading={saving} disabled={saving || !isFormValid} className={btn}>
        {editing
          ? "Save changes"
          : saving && values.source === "UPLOAD"
            ? uploadProgress < 100
              ? `Uploading (${uploadProgress}%)`
              : "Saving material…"
            : "Add material"}
      </Button>
    </>
  );

  return (
    <>
      <form id={FORM_ID} onSubmit={submit} noValidate className="min-w-0 space-y-3">
        {errors.form && (
          <div role="alert" className="rounded-[8px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-700">
            {errors.form}
          </div>
        )}

        {scopeState === "error" && (
          <div
            role="alert"
            className="flex flex-col gap-2 rounded-[8px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-700 sm:flex-row sm:items-center sm:justify-between"
          >
            <span className="flex min-w-0 items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 break-words">{optionsError}</span>
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setOptionsTick((n) => n + 1)}
              className="h-8 shrink-0 gap-1 rounded-[6px] px-2.5 text-[12px]"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              Try again
            </Button>
          </div>
        )}

        {scopeState === "empty" && (
          <div role="status" className="rounded-[8px] border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[13px] text-amber-800">
            You are not assigned to any institution, course or batch yet. Ask your administrator to assign you to a batch.
          </div>
        )}

        {/* 65:35 two-column layout (matches Add Module) */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,65fr)_minmax(0,35fr)] lg:items-start">
          {/* Left card (55%): Resource details */}
          <section
            aria-labelledby="m-sec-details"
            className="min-w-0 overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white"
          >
            <div className="flex items-center gap-2 border-b border-[#E5E7EB] px-4 py-3">
              <FileText className="h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
              <h2 id="m-sec-details" className="text-[15px] font-semibold leading-5 text-[#142B49]">
                Resource details
              </h2>
            </div>
            <div className="space-y-3.5 p-4">

            <FormField id="m-title" label="Material title" required error={errors.title}>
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
                  className="h-9 max-sm:min-h-11 rounded-[6px] text-[14px] text-[#142B49] max-sm:text-base"
                />
              )}
            </FormField>

            {!editing && (
              <div className="space-y-1.5">
                <span className="block text-[13px] font-medium leading-[18px] text-[#142B49]">
                  Resource source <span className="text-[#DE896A]">*</span>
                </span>
                <div role="radiogroup" aria-label="Resource source" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={values.source === "UPLOAD"}
                    disabled={saving}
                    onClick={() => {
                      setValues((prev) => ({ ...prev, source: "UPLOAD" }));
                      setErrors((prev) => ({ ...prev, externalUrl: undefined, form: undefined }));
                    }}
                    className={cn(
                      "flex h-full items-center gap-2.5 rounded-[6px] border px-3 py-2 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] motion-reduce:transition-none",
                      values.source === "UPLOAD"
                        ? "border-[#DE896A] bg-[#FDF8F6]"
                        : "border-[#E5E7EB] bg-white hover:border-[#CBD5E1] hover:bg-[#F8FAFC]"
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] border transition-colors duration-150",
                        values.source === "UPLOAD"
                          ? "border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]"
                          : "border-[#E5E7EB] bg-[#F8FAFC] text-[#64748B]"
                      )}
                      aria-hidden="true"
                    >
                      <UploadCloud className="h-4 w-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[13px] font-semibold leading-[18px] text-[#142B49]">
                        Upload file
                      </span>
                      <span className="block text-[12px] leading-4 text-[#64748B]">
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
                      "flex h-full items-center gap-2.5 rounded-[6px] border px-3 py-2 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] motion-reduce:transition-none",
                      values.source === "LINK"
                        ? "border-[#DE896A] bg-[#FDF8F6]"
                        : "border-[#E5E7EB] bg-white hover:border-[#CBD5E1] hover:bg-[#F8FAFC]"
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] border transition-colors duration-150",
                        values.source === "LINK"
                          ? "border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]"
                          : "border-[#E5E7EB] bg-[#F8FAFC] text-[#64748B]"
                      )}
                      aria-hidden="true"
                    >
                      <Link2 className="h-4 w-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[13px] font-semibold leading-[18px] text-[#142B49]">
                        External link
                      </span>
                      <span className="block text-[12px] leading-4 text-[#64748B]">
                        Website, Drive or SharePoint
                      </span>
                    </span>
                  </button>
                </div>
              </div>
            )}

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
                      "flex min-h-[92px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-[6px] border border-dashed px-4 py-3 text-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] motion-reduce:transition-none",
                      isDragOver
                        ? "border-[#DE896A] bg-[#FDF3F0]"
                        : errors.file
                          ? "border-red-300 bg-red-50/40"
                          : "border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#94A3B8] hover:bg-[#F1F5F9]/60"
                    )}
                  >
                    <UploadCloud
                      className={cn("h-[18px] w-[18px]", isDragOver ? "text-[#DE896A]" : "text-[#64748B]")}
                      aria-hidden="true"
                    />
                    <p className="text-[13px] font-medium leading-[18px] text-[#142B49]">
                      Drag and drop your file here, or{" "}
                      <span
                        className={cn(
                          "font-semibold underline underline-offset-2",
                          isDragOver ? "text-[#8C4438]" : "text-[#DE896A]"
                        )}
                      >
                        browse
                      </span>
                    </p>
                    <p className="text-[12px] leading-4 text-[#64748B]">
                      PDF, Word, PowerPoint, text or image · Max {formatFileSize(MAX_FILE_BYTES)}
                    </p>
                  </div>
                ) : (
                  <div
                    className={cn(
                      styles.fieldEnter,
                      "space-y-3 rounded-[8px] border border-[#E5E7EB] bg-[#F8FAFC] p-3"
                    )}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <span
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] border border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]"
                          aria-hidden="true"
                        >
                          <SelectedFileIcon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13px] font-medium leading-[18px] text-[#142B49]" title={selectedFile.name}>
                            {selectedFile.name}
                          </p>
                          <p className="text-[12px] leading-4 tabular-nums text-[#64748B]">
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
                            className="h-8 gap-1 rounded-[6px] bg-white px-2.5 text-[12px]"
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
                          <span>{uploadProgress < 100 ? "Uploading file…" : "Saving material…"}</span>
                          <span className="font-medium tabular-nums text-[#142B49]">{uploadProgress}%</span>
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
                  <p role="alert" className="text-[12px] font-medium leading-4 text-destructive">
                    {errors.file}
                  </p>
                )}
              </div>
            ) : (
              <div key="link-source" className={cn(styles.fieldEnter, "space-y-3")}>
                {editing && hasStoredFile && (
                  <div className="flex items-center gap-2.5 rounded-[8px] border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] border border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]">
                      <FileText className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium leading-[18px] text-[#142B49]" title={String(row?.fileName ?? "Attached file")}>
                        {String(row?.fileName ?? "Attached file")}
                      </p>
                      <p className="text-[12px] leading-4 text-[#64748B] tabular-nums">
                        {typeof row?.sizeBytes === "number" && row.sizeBytes > 0
                          ? `${formatFileSize(row.sizeBytes)} · Stored file`
                          : "Stored file"}
                      </p>
                    </div>
                  </div>
                )}

                <FormField
                  id="m-url"
                  label={editing && hasStoredFile ? "External link (optional)" : "Resource URL"}
                  required={!hasStoredFile}
                  error={errors.externalUrl}
                >
                  {(p) => (
                    <div className="relative">
                      <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" aria-hidden="true" />
                      <Input
                        id={p.id}
                        type="url"
                        inputMode="url"
                        disabled={saving}
                        aria-describedby={p.describedBy}
                        aria-invalid={p.invalid}
                        error={p.invalid}
                        placeholder="https://drive.google.com/... or https://..."
                        className="h-9 max-sm:min-h-11 rounded-[6px] pl-9 text-[14px] text-[#142B49] max-sm:text-base"
                        value={values.externalUrl}
                        onChange={(e) => setField("externalUrl")(e.target.value)}
                      />
                    </div>
                  )}
                </FormField>
              </div>
            )}

            <FormField id="m-desc" label="Description" optional error={errors.description}>
              {(p) => (
                <Textarea
                  id={p.id}
                  aria-describedby={p.describedBy}
                  aria-invalid={p.invalid}
                  error={p.invalid}
                  rows={3}
                  maxLength={2000}
                  disabled={saving}
                  placeholder="Optional summary or notes for trainees"
                  value={values.description}
                  onChange={(e) => setField("description")(e.target.value)}
                  className="h-20 min-h-[80px] resize-y rounded-[6px] text-[14px] leading-[20px] text-[#142B49] max-sm:text-base"
                />
              )}
            </FormField>
            </div>
          </section>

          {/* Right card (35%): Academic scope (Course -> Institutions -> Batches -> Module) */}
          <aside
            aria-labelledby="m-sec-scope"
            className="min-w-0 overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white"
          >
            <div className="flex items-center gap-2 border-b border-[#E5E7EB] px-4 py-3">
              <Layers className="h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
              <h2 id="m-sec-scope" className="text-[15px] font-semibold leading-5 text-[#142B49]">
                Academic scope
              </h2>
            </div>
            <div className="space-y-3.5 p-4">

            {editing ? (
              <>
                <div className="space-y-2 rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3.5 py-2.5">
                  <div className="flex items-center gap-1.5 text-[12px] font-medium text-[#64748B]">
                    <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Fixed after creation</span>
                  </div>
                  <dl className="space-y-1.5 text-[13px]">
                    {[
                      ["Institution", row?.institutionName ? String(row.institutionName) : undefined],
                      ["Course", String(row?.courseName ?? "—")],
                      ["Batch", row?.batchId ? String(row?.batchName ?? "—") : "All batches"],
                    ].map(([label, value]) =>
                      value ? (
                        <div key={label} className="flex items-baseline justify-between gap-3">
                          <dt className="shrink-0 text-[12px] text-[#64748B]">{label}</dt>
                          <dd className="min-w-0 break-words text-right font-medium text-[#142B49]">{value}</dd>
                        </div>
                      ) : null
                    )}
                  </dl>
                </div>

                {canReadModules && (
                  <FormField id="m-module" label="Module (optional)" error={errors.courseModuleId}>
                    {(p) => {
                      const sharedEdit = modules
                        .filter((m) => !m.batchId)
                        .map((m): DropdownOption => ({
                          value: String(m.id),
                          label: moduleLabel(m),
                          group: "Shared curriculum",
                        }));
                      const batchEdit = modules
                        .filter((m) => Boolean(m.batchId))
                        .map((m): DropdownOption => ({
                          value: String(m.id),
                          label: moduleLabel(m),
                          group: row?.batchName ? `${String(row.batchName)} modules` : "Batch-specific modules",
                        }));
                      return (
                        <DropdownSelect
                          id={p.id}
                          describedBy={p.describedBy}
                          invalid={p.invalid}
                          disabled={saving || loadingModules || modules.length === 0}
                          value={values.courseModuleId}
                          onValueChange={setField("courseModuleId")}
                          placeholder={loadingModules ? "Loading modules..." : "No module"}
                          className="h-9 max-sm:min-h-11 rounded-[6px] bg-white text-[14px] max-sm:text-base"
                          options={[
                            { value: "", label: loadingModules ? "Loading modules..." : "No module" },
                            ...sharedEdit,
                            ...batchEdit,
                          ]}
                        />
                      );
                    }}
                  </FormField>
                )}

                <FormField id="m-status" label="Status">
                  {(p) => (
                    <DropdownSelect
                      id={p.id}
                      describedBy={p.describedBy}
                      invalid={p.invalid}
                      disabled={saving}
                      value={values.status}
                      onValueChange={setField("status")}
                      className="h-9 max-sm:min-h-11 rounded-[6px] bg-white text-[14px] max-sm:text-base"
                      options={[
                        { value: "ACTIVE", label: "Active" },
                        { value: "INACTIVE", label: "Inactive" },
                        { value: "ARCHIVED", label: "Archived" },
                      ]}
                    />
                  )}
                </FormField>
              </>
            ) : scopeState === "loading" ? (
              <div className="space-y-3" role="status" aria-label="Loading academic scope">
                <Skeleton className="h-9 w-full rounded-[6px]" />
                <Skeleton className="h-9 w-full rounded-[6px]" />
                <Skeleton className="h-20 w-full rounded-[6px]" />
              </div>
            ) : (
              <>
                {/* Step 1: Course */}
                {lockedContext ? (
                  <div className="space-y-1.5">
                    <span className="block text-[13px] font-medium leading-[18px] text-[#142B49]">Course</span>
                    <div className="flex items-start gap-2 py-0.5 text-[14px] leading-snug text-[#142B49]">
                      <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
                      <span className="min-w-0 break-words font-medium">{lockedContext.courseName}</span>
                    </div>
                  </div>
                ) : (
                  <FormField id="m-course" label="Course" required error={errors.courseId}>
                    {(p) =>
                      courseOptions.length === 1 ? (
                        <div
                          id={p.id}
                          className="flex items-start gap-2 py-0.5 text-[14px] leading-snug text-[#142B49]"
                        >
                          <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
                          <span className="min-w-0 break-words font-medium">{courseOptions[0].name}</span>
                        </div>
                      ) : (
                        <DropdownSelect
                          id={p.id}
                          describedBy={p.describedBy}
                          invalid={p.invalid}
                          disabled={saving || scopeState !== "ready"}
                          value={activeCourseId}
                          onValueChange={handleCourseChange}
                          placeholder={scopeState === "empty" ? "No courses assigned" : "Select a course"}
                          className="h-9 max-sm:min-h-11 rounded-[6px] bg-white text-[14px] max-sm:text-base"
                          options={[
                            { value: "", label: scopeState === "empty" ? "No courses assigned" : "Select a course" },
                            ...courseOptions.map((c) => ({ value: c.id, label: c.name })),
                          ]}
                        />
                      )
                    }
                  </FormField>
                )}

                {/* Step 2: Institutions (dedicated field below Course; auto-selected when only one) */}
                {activeCourseId && courseInstitutions.length > 0 && (
                  <FormField id="m-institutions" label="Institutions" required error={errors.institutionIds}>
                    {(p) =>
                      courseInstitutions.length === 1 ? (
                        <div
                          id={p.id}
                          className="flex items-start gap-2 py-0.5 text-[14px] leading-snug text-[#142B49]"
                        >
                          <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
                          <span className="min-w-0 break-words font-medium">{courseInstitutions[0].name}</span>
                        </div>
                      ) : (
                        <InstitutionMultiSelect
                          id={p.id}
                          describedBy={p.describedBy}
                          invalid={p.invalid}
                          disabled={saving}
                          institutions={courseInstitutions}
                          selectedIds={new Set(activeInstitutionIds)}
                          onChange={handleInstitutionsChange}
                        />
                      )
                    }
                  </FormField>
                )}

                {/* Step 3: Batches (grouped by institution only when multiple institutions selected) */}
                {activeCourseId && (
                  <div className="space-y-1.5">
                    <span className="block text-[13px] font-medium leading-[18px] text-[#142B49]">
                      Batches <span className="text-[#DE896A]">*</span>
                    </span>
                    {courseInstitutions.length === 0 ? (
                      <p className="rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-2 text-[12px] text-[#64748B]">
                        No eligible batches for this course.
                      </p>
                    ) : visibleInstitutions.length === 0 ? (
                      <p className="rounded-[6px] border border-dashed border-[#CBD5E1] px-3 py-2.5 text-[12px] text-[#64748B]">
                        Select one or more institutions above to view eligible batches.
                      </p>
                    ) : (
                      <BatchSelectionList
                        institutions={visibleInstitutions}
                        selected={new Set(targetIds)}
                        added={new Set(added)}
                        failures={failures}
                        single={Boolean(lockedContext)}
                        disabled={saving}
                        hideSingleInstitutionHeader
                        hideFooterSummary
                        scrollAreaClassName="max-h-[240px] [scrollbar-gutter:auto]"
                        onToggleBatch={toggleBatch}
                        onToggleInstitution={toggleInstitution}
                      />
                    )}
                    {errors.batchId && (
                      <p role="alert" className="text-[12px] font-medium leading-4 text-destructive">
                        {errors.batchId}
                      </p>
                    )}
                  </div>
                )}

                {!activeCourseId && scopeState === "ready" && (
                  <p className="rounded-[6px] border border-dashed border-[#CBD5E1] px-3 py-2.5 text-[12px] text-[#64748B]">
                    Select a course above to choose institutions and batches.
                  </p>
                )}

                {/* Step 4: Module (single grouped dropdown for 1 batch; shared + optional overrides for multiple) */}
                {lockedContext ? (
                  <ModuleChoice
                    loading={false}
                    sharedOptions={[]}
                    sharedValue=""
                    onShared={() => undefined}
                    batchRows={[]}
                    onBatchModule={() => undefined}
                    lockedLabel={
                      lockedContext.moduleSequence != null
                        ? `${lockedContext.moduleSequence}. ${lockedContext.moduleTitle}`
                        : lockedContext.moduleTitle
                    }
                  />
                ) : canReadModules && targetIds.length === 1 ? (
                  (() => {
                    const onlyBatchId = targetIds[0];
                    const onlyBatchName =
                      courseInstitutions.flatMap((i) => i.batches).find((b) => b.id === onlyBatchId)?.name ?? "Batch";
                    const singleShared: DropdownOption[] = sharedModules.map((m) => ({
                      value: String(m.id),
                      label: moduleLabel(m),
                      group: "Shared curriculum",
                    }));
                    const singleOwn: DropdownOption[] = specificModules(onlyBatchId).map((m) => ({
                      value: String(m.id),
                      label: moduleLabel(m),
                      group: `${onlyBatchName} modules`,
                    }));
                    return (
                      <ModuleChoice
                        loading={loadingModules}
                        disabled={saving}
                        singleBatch={{
                          options: [...singleShared, ...singleOwn],
                          value: moduleFor(onlyBatchId),
                          onChange: (val) => {
                            if (!val) {
                              setSharedModuleId("");
                              setBatchModuleIds((prev) => ({ ...prev, [onlyBatchId]: "" }));
                            } else if (specificModules(onlyBatchId).some((m) => String(m.id) === val)) {
                              setSharedModuleId("");
                              setBatchModuleIds((prev) => ({ ...prev, [onlyBatchId]: val }));
                            } else {
                              setBatchModuleIds((prev) => ({ ...prev, [onlyBatchId]: "" }));
                              setSharedModuleId(val);
                            }
                          },
                        }}
                        sharedOptions={[]}
                        sharedValue=""
                        onShared={() => undefined}
                        batchRows={[]}
                        onBatchModule={() => undefined}
                      />
                    );
                  })()
                ) : canReadModules && targetIds.length > 1 ? (
                  <ModuleChoice
                    loading={loadingModules}
                    disabled={saving}
                    sharedOptions={sharedModules.map((m) => ({ value: String(m.id), label: moduleLabel(m) }))}
                    sharedValue={sharedChoice}
                    onShared={(v) => setSharedModuleId(v)}
                    batchRows={targetIds.flatMap((id) => {
                      const options = specificModules(id).map((m) => ({ value: String(m.id), label: moduleLabel(m) }));
                      if (options.length === 0) return [];
                      const batchName = courseInstitutions.flatMap((i) => i.batches).find((b) => b.id === id)?.name ?? "Batch";
                      return [{ batchId: id, batchName, options, value: batchModuleIds[id] ?? "" }];
                    })}
                    onBatchModule={(id, v) => setBatchModuleIds((prev) => ({ ...prev, [id]: v }))}
                  />
                ) : null}
              </>
            )}
            </div>
            {!editing && scopeState === "ready" && activeCourseId && (
              <div className="border-t border-[#E5E7EB] bg-[#F8FAFC] px-4 py-2.5">
                <p className="text-[12.5px] font-medium tabular-nums text-[#0F172A]" aria-live="polite">
                  {targetIds.length === 0
                    ? "No batches selected"
                    : `${visibleInstitutions.filter((i) => i.batches.some((b) => targetIds.includes(b.id))).length} ${
                        visibleInstitutions.filter((i) => i.batches.some((b) => targetIds.includes(b.id))).length === 1
                          ? "institution"
                          : "institutions"
                      } · ${targetIds.length} ${targetIds.length === 1 ? "batch" : "batches"} selected`}
                </p>
              </div>
            )}
          </aside>
        </div>

        {actionsContainer === undefined && <div className="flex flex-wrap justify-end gap-2.5 pt-1">{actions}</div>}
      </form>
      {actionsContainer ? createPortal(actions, actionsContainer) : null}
    </>
  );
}
