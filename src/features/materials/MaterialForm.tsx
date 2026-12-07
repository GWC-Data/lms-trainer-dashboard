"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import {
  AlertCircle,
  Info,
  File as FileIcon,
  FileText,
  Image as ImageIcon,
  Link2,
  Presentation,
  RefreshCw,
  Trash2,
  Undo2,
  UploadCloud,
} from "lucide-react";
import { toast } from "sonner";
import { AttachmentField, FileInfoRow } from "@/components/forms/AttachmentField";
import { FormCard } from "@/components/forms/FormCard";
import { FormField } from "@/components/forms/FormField";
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
import { isBatchEligibleForNewContent } from "@/lib/batchStatus";
import { useElementWidth } from "@/hooks/useElementWidth";
import { cn } from "@/lib/utils";
import { useAppSelector } from "@/store/hooks";
import { BatchPanel, InstitutionPanel } from "@/features/academic/ModuleScopePanels";
import { ModuleChoice, type PanelInstitution } from "./BatchAssignmentPanel";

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

export interface MaterialLockedContext {
  courseId: string;
  courseName: string;
  courseModuleId: string;
  moduleTitle: string;
  moduleSequence?: number;
  /** A customised copy belongs to one batch: when given, the material can only be added to that batch. */
  batchId?: string;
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

const storedFileTypeLabel = (row: Row | null): string | null => {
  const mime = String(row?.mimeType ?? "").toLowerCase();
  const name = String(row?.fileName ?? "").toLowerCase();
  if (mime === "application/pdf" || name.endsWith(".pdf")) return "PDF";
  if (mime.includes("wordprocessingml") || name.endsWith(".docx")) return "DOCX";
  if (mime === "application/msword" || name.endsWith(".doc")) return "DOC";
  if (mime.includes("presentationml") || name.endsWith(".pptx")) return "PPTX";
  if (mime.startsWith("image/")) return "Image";
  const ext = /\.([a-z0-9]+)$/i.exec(name);
  return ext ? ext[1].toUpperCase() : null;
};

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
  const [formRef, formWidth] = useElementWidth<HTMLFormElement>();
  const user = useAppSelector((state) => state.auth.user);
  const canReadModules = user?.permissions?.includes("module:read") ?? false;

  const [initial] = useState<Values>(() => initialValues(row, lockedContext));
  const [values, setValues] = useState<Values>(initial);
  // Create: the file being uploaded. Edit: a replacement (or first) file, sent only when the form is saved.
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  // Edit: the stored file is dropped on save (unless a replacement is chosen). Nothing is deleted before Save.
  const [removeStoredFile, setRemoveStoredFile] = useState(false);
  // Edit: the "needs a file or a link" message appears once the user has taken something away, or on submit.
  const [resourceTouched, setResourceTouched] = useState(false);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);

  const submittingRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const institutionPresetRef = useRef(false);

  const [batches, setBatches] = useState<Row[]>([]);
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [optionsError, setOptionsError] = useState("");
  const [optionsTick, setOptionsTick] = useState(0);

  // Load all active assigned batches across institutions; never filtered by the URL institutionId param.
  useEffect(() => {
    let cancelled = false;
    setLoadingOptions(true);
    setOptionsError("");
    listAll("/batches")
      .then((rows) => {
        if (cancelled) return;
        const usable = rows.filter(isBatchEligibleForNewContent);
        const forCourse = lockedContext?.courseId ? usable.filter((b) => String(b.courseId ?? "") === lockedContext.courseId) : usable;
        const lockedBatchId = lockedContext?.batchId;
        setBatches(lockedBatchId ? forCourse.filter((b) => String(b.id) === lockedBatchId) : forCourse);
        const lockedBatch = lockedBatchId ? forCourse.find((b) => String(b.id) === lockedBatchId) : undefined;
        if (lockedBatch) {
          setSelectedIds([String(lockedBatch.id)]);
          if (lockedBatch.institutionId) setSelectedInstitutionIds([String(lockedBatch.institutionId)]);
        }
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
  }, [editing, lockedContext?.courseId, lockedContext?.batchId, optionsTick]);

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
      // Edit: the material's own batch is its current assignment (shown separately); only OTHER batches can be added.
      if (editing && batchId === String(row?.batchId ?? "")) continue;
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
  }, [batches, activeCourseId, editing, row?.batchId]);

  const [selectedInstitutionIds, setSelectedInstitutionIds] = useState<string[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [added, setAdded] = useState<string[]>([]);
  const [failures, setFailures] = useState<Record<string, string>>({});
  const [sharedModuleId, setSharedModuleId] = useState("");
  const [batchModuleIds, setBatchModuleIds] = useState<Record<string, string>>({});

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
  // What the material would hold if saved now: a chosen file, or the stored one not marked for removal; a non-empty link.
  const fileAfter = Boolean(selectedFile) || (hasStoredFile && !removeStoredFile);
  const linkAfter = values.externalUrl.trim().length > 0;
  const resourceMissing = editing && !fileAfter && !linkAfter;
  const RESOURCE_REQUIRED = "Add a file or a link: a material needs at least one of them.";
  const resourceError = resourceMissing && resourceTouched ? RESOURCE_REQUIRED : undefined;
  // The "needs a file or a link" message is shown live (above); errors.file only keeps file-format / size problems.
  const fileError = errors.file && errors.file !== RESOURCE_REQUIRED ? errors.file : undefined;

  const isFormValid = useMemo(() => {
    const trimmedTitle = values.title.trim();
    if (trimmedTitle.length < 2 || trimmedTitle.length > 200) return false;
    if (values.description.length > 2000) return false;

    const trimmedUrl = values.externalUrl.trim();
    if (editing) {
      // An empty resource is not blocked here: Save stays pressable so it can report the inline error.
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
    selectedFile,
    scopeState,
    activeCourseId,
    activeInstitutionIds.length,
    targetIds.length,
  ]);

  // Dirty means "differs from what the form shows untouched": a locked or single course, a sole institution and a
  // sole batch are defaults, and putting any field back to its default makes the form clean again.
  const allCourseBatchIds = useMemo(() => courseInstitutions.flatMap((i) => i.batches.map((b) => b.id)), [courseInstitutions]);
  const defaultCourse = lockedContext?.courseId ?? (courseOptions.length === 1 ? courseOptions[0].id : "");
  const defaultInstitutions =
    courseInstitutions.length === 1
      ? [courseInstitutions[0].id]
      : institutionId && courseInstitutions.some((i) => i.id === institutionId)
        ? [institutionId]
        : [];
  const defaultBatches = allCourseBatchIds.length === 1 ? allCourseBatchIds : [];
  const sameSet = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((id) => b.includes(id));
  const currentBatches = selectedIds.filter((id) => allCourseBatchIds.includes(id));

  const dirty = editing
    ? values.title !== initial.title ||
      values.description !== initial.description ||
      values.externalUrl !== initial.externalUrl ||
      values.courseModuleId !== initial.courseModuleId ||
      values.status !== initial.status ||
      Boolean(selectedFile) ||
      removeStoredFile ||
      targetIds.length > 0
    : Boolean(selectedFile) ||
      values.title !== initial.title ||
      values.description !== initial.description ||
      values.externalUrl !== initial.externalUrl ||
      values.source !== initial.source ||
      sharedModuleId !== "" ||
      Object.values(batchModuleIds).some(Boolean) ||
      activeCourseId !== defaultCourse ||
      !sameSet(activeInstitutionIds, defaultInstitutions) ||
      !sameSet(currentBatches, defaultBatches) ||
      added.length > 0;

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  const setField = <K extends keyof Values>(key: K) => (value: Values[K]) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined, form: undefined }));
  };

  const handleCourseChange = (nextCourseId: string) => {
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
    setSelectedIds((prev) =>
      lockedContext ? (next ? [batchId] : []) : next ? (prev.includes(batchId) ? prev : [...prev, batchId]) : prev.filter((id) => id !== batchId)
    );
    clearBatchErrors();
  };

  const toggleInstitution = (instId: string, next: boolean) => {
    const ids = (courseInstitutions.find((i) => i.id === instId)?.batches ?? [])
      .map((b) => b.id)
      .filter((id) => !added.includes(id));
    setSelectedIds((prev) => (next ? Array.from(new Set([...prev, ...ids])) : prev.filter((id) => !ids.includes(id))));
    clearBatchErrors();
  };

  const toggleAllBatches = (next: boolean) => {
    const ids = visibleBatchIds.filter((id) => !added.includes(id));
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
      if (!fileAfter && !url) {
        next.file = RESOURCE_REQUIRED;
        setResourceTouched(true);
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

  // Whether this save carries file bytes (so it can be aborted and shows upload progress).
  const sendsFile = editing ? Boolean(selectedFile) : values.source === "UPLOAD";

  const handleCancel = () => {
    if (saving) {
      if (abortControllerRef.current && sendsFile) {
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
        // Clearing needs explicit flags: an omitted or empty externalUrl means "leave the link as it is" server-side.
        const clearLink = Boolean(initial.externalUrl.trim()) && !trimmedUrl;
        const dropFile = hasStoredFile && removeStoredFile && !selectedFile;
        const url = `/materials/${encodeURIComponent(String(row!.id))}`;

        if (selectedFile) {
          // A new file travels as multipart; the old stored object is removed by the server only after the save commits.
          const formData = new FormData();
          formData.append("file", selectedFile);
          formData.append("title", trimmedTitle);
          formData.append("status", values.status);
          if (trimmedUrl) formData.append("externalUrl", trimmedUrl);
          if (trimmedDesc) formData.append("description", trimmedDesc);
          if (values.courseModuleId) formData.append("courseModuleId", values.courseModuleId);
          if (clearLink) formData.append("removeLink", "true");
          if (targetIds.length > 0) formData.append("addBatchIds", JSON.stringify(targetIds));
          await uploadMultipart(url, formData, setUploadProgress, controller.signal, "put");
        } else {
          await mutate("put", url, {
            title: trimmedTitle,
            type: editType,
            status: values.status,
            ...(trimmedUrl ? { externalUrl: trimmedUrl } : {}),
            ...(clearLink ? { removeLink: true } : {}),
            ...(dropFile ? { removeFile: true } : {}),
            ...(trimmedDesc ? { description: trimmedDesc } : {}),
            ...(values.courseModuleId ? { courseModuleId: values.courseModuleId } : {}),
            // New assignments are saved in the same transaction as the edit; existing ones are never removed here.
            ...(targetIds.length > 0 ? { addBatchIds: targetIds } : {}),
          });
        }
        onDirtyChange?.(false);
        toast.success(
          targetIds.length > 0
            ? `Material saved and added to ${targetIds.length} more ${targetIds.length === 1 ? "batch" : "batches"}.`
            : "Material saved."
        );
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
      for (const key of ["title", "description", "courseId", "batchId", "courseModuleId", "externalUrl", "status", "file"] as const) {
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
  const btn = "min-w-[96px] max-sm:flex-1 px-4 active:translate-y-px motion-reduce:active:translate-y-0";
  const actions = (
    <>
      <Button type="button" variant="outline" onClick={handleCancel} disabled={saving && !sendsFile} className={btn}>
        Cancel
      </Button>
      <Button
        type="submit"
        form={FORM_ID}
        isLoading={saving}
        disabled={saving || !isFormValid || (editing && !dirty)}
        className={cn(btn, "disabled:border disabled:border-[#CBD5E1] disabled:bg-[#E2E8F0] disabled:text-[#475569] disabled:opacity-100")}
      >
        {editing
          ? saving && selectedFile
            ? uploadProgress < 100
              ? `Uploading (${uploadProgress}%)`
              : "Saving material…"
            : "Save changes"
          : saving && values.source === "UPLOAD"
            ? uploadProgress < 100
              ? `Uploading (${uploadProgress}%)`
              : "Saving material…"
            : "Add material"}
      </Button>
    </>
  );

  // Layout follows the width of the content area (viewport minus sidebar), not the viewport.
  const fieldText = "text-[14px]";

  const linkField = (label: string, optionalLink: boolean, bare = false) => (
    <FormField id="m-url" label={label} required={!optionalLink} optional={optionalLink} error={errors.externalUrl}>
      {(p) => (
        <div className="relative">
          {!bare && (
            <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" aria-hidden="true" />
          )}
          <Input
            id={p.id}
            type="url"
            inputMode="url"
            disabled={saving}
            aria-describedby={p.describedBy}
            aria-invalid={p.invalid}
            error={p.invalid}
            placeholder={bare ? "https://" : "https://example.com/resource"}
            className={cn(fieldText, "min-w-0 truncate", !bare && "pl-9")}
            value={values.externalUrl}
            onChange={(e) => {
              if (editing) setResourceTouched(true);
              setField("externalUrl")(e.target.value);
            }}
          />
          {editing && values.externalUrl.trim() && !saving && (
            <button
              type="button"
              onClick={() => {
                setResourceTouched(true);
                setField("externalUrl")("");
              }}
              className="mt-1.5 inline-flex items-center gap-1 text-[12px] font-medium text-[#64748B] hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
            >
              <Trash2 className="h-3 w-3" aria-hidden="true" />
              Remove link
            </button>
          )}
        </div>
      )}
    </FormField>
  );

  const selectSource = (value: ResourceSource) => {
    if (saving || values.source === value) return;
    setValues((prev) => ({ ...prev, source: value }));
    setErrors((prev) => ({
      ...prev,
      ...(value === "UPLOAD" ? { externalUrl: undefined } : { file: undefined }),
      form: undefined,
    }));
  };

  // Radiogroup keyboard model: arrows move the selection (and focus) between the two options.
  const onSourceKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const keys = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    const next: ResourceSource = values.source === "UPLOAD" ? "LINK" : "UPLOAD";
    selectSource(next);
    const radios = event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]');
    radios[next === "UPLOAD" ? 0 : 1]?.focus();
  };

  const segmentOption = (value: ResourceSource, title: string, Icon: typeof UploadCloud) => {
    const active = values.source === value;
    return (
      <button
        type="button"
        role="radio"
        aria-checked={active}
        tabIndex={active ? 0 : -1}
        disabled={saving}
        onClick={() => selectSource(value)}
        className={cn(
          "inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-[5px] px-3.5 text-[13px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] disabled:cursor-not-allowed disabled:opacity-50 max-sm:min-h-11 motion-reduce:transition-none",
          active ? "bg-white text-[#8C4438] ring-1 ring-[#DE896A]" : "text-[#64748B] hover:text-[#142B49]"
        )}
      >
        <Icon className="h-4 w-4 shrink-0 stroke-[1.75]" aria-hidden="true" />
        {title}
      </button>
    );
  };

  const descriptionField = (
    <FormField id="m-desc" label="Description" optional={!editing} error={errors.description}>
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
          className="h-[80px] min-h-[72px] leading-5"
        />
      )}
    </FormField>
  );

  const typeLabel = storedFileTypeLabel(row) ?? "FILE";
  const statusDot =
    values.status === "ACTIVE" ? "bg-emerald-600" : values.status === "INACTIVE" ? "bg-[#94A3B8]" : "bg-amber-600";

  const detailsCard = (
    <FormCard id="m-sec-details" title="Material details" plain>
      <div className={cn("grid gap-3.5", editing && formWidth >= 560 ? "grid-cols-[minmax(0,1fr)_200px]" : "grid-cols-1")}>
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
              className={fieldText}
            />
          )}
        </FormField>
        {editing && (
          <FormField id="m-status" label="Status">
            {(p) => (
              <div className="relative">
                <span
                  aria-hidden="true"
                  className={cn("pointer-events-none absolute left-3 top-1/2 z-10 h-2 w-2 -translate-y-1/2 rounded-full", statusDot)}
                />
                <DropdownSelect
                  id={p.id}
                  describedBy={p.describedBy}
                  invalid={p.invalid}
                  disabled={saving}
                  value={values.status}
                  onValueChange={setField("status")}
                  className={cn(fieldText, "pl-8")}
                  options={[
                    { value: "ACTIVE", label: "Active" },
                    { value: "INACTIVE", label: "Inactive" },
                    { value: "ARCHIVED", label: "Archived" },
                  ]}
                />
              </div>
            )}
          </FormField>
        )}
      </div>
      {descriptionField}
    </FormCard>
  );

  const resourceCard = (
    <FormCard id="m-sec-resource" title="Resource" plain>
      {!editing && (
        <div className="space-y-1.5">
          <span id="m-source-label" className="block text-[13px] font-medium leading-[18px] text-[#142B49]">
            Resource source <span className="text-[#DE896A]">*</span>
          </span>
          <div
            role="radiogroup"
            aria-labelledby="m-source-label"
            onKeyDown={onSourceKeyDown}
            className="flex w-full gap-0.5 rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] p-0.5 sm:inline-flex sm:w-auto"
          >
            {segmentOption("UPLOAD", "Upload file", UploadCloud)}
            {segmentOption("LINK", "External link", Link2)}
          </div>
        </div>
      )}

      <div key={editing ? "edit" : values.source} className="form-reveal space-y-3.5">
        {!editing && values.source === "UPLOAD" ? (
          <AttachmentField
            id="m-file"
            label="Document file"
            required
            file={selectedFile}
            fileIcon={SelectedFileIcon}
            onFile={handleFileCandidate}
            onRemove={() => {
              setSelectedFile(null);
              setErrors((prev) => ({ ...prev, file: undefined }));
            }}
            saving={saving}
            uploadProgress={uploadProgress}
            error={errors.file}
            accept={ACCEPTED_EXTENSIONS}
            supportedText={`PDF, Word, PowerPoint, Text or Images · Max ${formatFileSize(MAX_FILE_BYTES)}`}
            savingLabel="Saving material…"
          />
        ) : editing ? (
          <>
            <input
              ref={replaceInputRef}
              type="file"
              accept={ACCEPTED_EXTENSIONS.join(",")}
              aria-label="Choose a file for this material"
              tabIndex={-1}
              className="hidden"
              disabled={saving}
              onChange={(e) => {
                handleFileCandidate(e.target.files?.[0] ?? null);
                e.target.value = "";
              }}
            />
            <div className="space-y-1.5">
              <span className="block text-[13px] font-medium leading-[18px] text-[#142B49]">
                Document file{" "}
                <span className="text-[11.5px] font-normal text-[#64748B]">{linkAfter ? "(optional)" : "(or add a link below)"}</span>
              </span>
              <div
                className={cn(
                  "rounded-[6px] border p-3",
                  fileError ? "border-destructive bg-red-50/40" : "border-[#E5E7EB] bg-[#F8FAFC]"
                )}
              >
                {selectedFile ? (
                  <FileInfoRow
                    name={selectedFile.name}
                    detail={`${formatFileSize(selectedFile.size)} · ${
                      saving ? (uploadProgress < 100 ? `Uploading ${uploadProgress}%` : "Saving material…") : hasStoredFile ? "Replaces the current file when you save" : "Attached when you save"
                    }`}
                    icon={SelectedFileIcon}
                  >
                    {!saving && (
                      <div className="flex shrink-0 items-center gap-2">
                        <Button type="button" variant="outline" size="sm" onClick={() => replaceInputRef.current?.click()} className="gap-1.5">
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                          Choose another
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setSelectedFile(null);
                            setErrors((prev) => ({ ...prev, file: undefined }));
                          }}
                          className="gap-1.5"
                        >
                          <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                          {hasStoredFile ? "Keep current" : "Cancel"}
                        </Button>
                      </div>
                    )}
                  </FileInfoRow>
                ) : hasStoredFile && !removeStoredFile ? (
                  <FileInfoRow
                    name={String(row?.fileName ?? "Attached file")}
                    detail={`${typeLabel}${typeof row?.sizeBytes === "number" && row.sizeBytes > 0 ? ` · ${formatFileSize(row.sizeBytes)}` : ""} · Current file`}
                    icon={FileText}
                  >
                    <div className="flex shrink-0 items-center gap-2">
                      <Button type="button" variant="outline" size="sm" disabled={saving} onClick={() => replaceInputRef.current?.click()} className="gap-1.5">
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        Replace file
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={saving}
                        onClick={() => {
                          setRemoveStoredFile(true);
                          setResourceTouched(true);
                          setErrors((prev) => ({ ...prev, file: undefined }));
                        }}
                        className="gap-1.5 text-[#64748B] hover:border-red-300 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Remove file
                      </Button>
                    </div>
                  </FileInfoRow>
                ) : (
                  <FileInfoRow
                    name={hasStoredFile ? `${String(row?.fileName ?? "Current file")} will be removed` : "No file attached"}
                    detail={`PDF, Word, PowerPoint, Text or Images · Max ${formatFileSize(MAX_FILE_BYTES)}`}
                    icon={UploadCloud}
                  >
                    <div className="flex shrink-0 items-center gap-2">
                      <Button type="button" variant="outline" size="sm" disabled={saving} onClick={() => replaceInputRef.current?.click()} className="gap-1.5">
                        <UploadCloud className="h-3.5 w-3.5" aria-hidden="true" />
                        {hasStoredFile ? "Upload a different file" : "Add file"}
                      </Button>
                      {hasStoredFile && (
                        <Button type="button" variant="outline" size="sm" disabled={saving} onClick={() => setRemoveStoredFile(false)} className="gap-1.5">
                          <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Keep file
                        </Button>
                      )}
                    </div>
                  </FileInfoRow>
                )}
              </div>
              {fileError && (
                <p role="alert" className="form-reveal text-[12px] font-medium leading-4 text-destructive">
                  {fileError}
                </p>
              )}
            </div>
            {linkField("External link", fileAfter, true)}
            {resourceError && (
              <p role="alert" className="form-reveal flex items-start gap-1.5 text-[12px] font-medium leading-4 text-destructive">
                <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {resourceError}
              </p>
            )}
          </>
        ) : (
          linkField("Resource URL", false)
        )}
      </div>
    </FormCard>
  );

  const editModuleField = canReadModules ? (
    <FormField id="m-module" label="Module" optional error={errors.courseModuleId}>
      {(p) => {
        const sharedEdit = modules
          .filter((m) => !m.batchId)
          .map((m): DropdownOption => ({ value: String(m.id), label: moduleLabel(m), group: "Shared curriculum" }));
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
            className={fieldText}
            options={[{ value: "", label: loadingModules ? "Loading modules..." : "No module" }, ...sharedEdit, ...batchEdit]}
          />
        );
      }}
    </FormField>
  ) : null;

  const selectedModuleIsBatchOnly = Boolean(
    values.courseModuleId && modules.some((m) => String(m.id) === values.courseModuleId && m.batchId)
  );

  const scopePanels =
    activeCourseId && courseInstitutions.length > 0 ? (
      <div className={cn("grid gap-4", formWidth >= 720 ? "grid-cols-2" : "grid-cols-1")}>
        <div className="min-w-0 space-y-1.5">
          <InstitutionPanel
            institutions={courseInstitutions}
            selectedIds={activeInstitutionIds}
            locked={courseInstitutions.length === 1}
            infoWhenLocked
            disabled={saving}
            invalid={Boolean(errors.institutionIds)}
            onChange={handleInstitutionsChange}
          />
          {errors.institutionIds && (
            <p role="alert" className="text-[12px] font-medium leading-4 text-destructive">
              {errors.institutionIds}
            </p>
          )}
        </div>
        <div className="min-w-0 space-y-1.5">
          <BatchPanel
            institutions={visibleInstitutions}
            selected={new Set(targetIds)}
            added={new Set(added)}
            failures={failures}
            single={Boolean(lockedContext)}
            disabled={saving}
            invalid={Boolean(errors.batchId)}
            onToggleBatch={toggleBatch}
            onToggleInstitution={toggleInstitution}
            onToggleAll={toggleAllBatches}
          />
          {errors.batchId && (
            <p role="alert" className="text-[12px] font-medium leading-4 text-destructive">
              {errors.batchId}
            </p>
          )}
        </div>
      </div>
    ) : null;

  const editScope = (
    <>
      <div className="min-w-0">
        <p className="text-[12.5px] leading-4 text-[#64748B]">Course</p>
        <p className="mt-1 break-words text-[14px] font-semibold leading-5 text-[#142B49]">{String(row?.courseName ?? "—")}</p>
      </div>

      <div className="min-w-0 space-y-1.5">
        <p className="text-[13px] font-medium leading-[18px] text-[#142B49]">Current assignment</p>
        <div className="flex min-w-0 items-start justify-between gap-3 rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-2.5">
          <p className="min-w-0 break-words text-[14px] font-medium leading-5 text-[#142B49]">
            {[row?.institutionName, row?.batchId ? row?.batchName : "All batches"].filter(Boolean).map(String).join(" · ")}
          </p>
          <span className={cn("shrink-0 rounded-[4px] bg-[#F1F5F9] px-1.5 py-0.5 text-[12px] font-medium leading-4 text-[#64748B]")}>
            Kept
          </span>
        </div>
        <p className="text-[12px] leading-4 text-[#64748B]">
          This assignment stays as it is. To take the material off a batch, delete it from that batch&apos;s Learning Materials.
        </p>
      </div>

      {loadingOptions ? (
        <div className="space-y-3" role="status" aria-label="Loading batches">
          <Skeleton className="h-5 w-1/3 rounded-[6px]" />
          <Skeleton className="h-24 w-full rounded-[6px]" />
        </div>
      ) : courseInstitutions.length > 0 ? (
        <>
          <p className="text-[13px] font-medium leading-[18px] text-[#142B49]">
            Also add to <span className="text-[11.5px] font-normal text-[#64748B]">(optional)</span>
          </p>
          {scopePanels}
          {targetIds.length > 0 && selectedModuleIsBatchOnly && (
            <p className="text-[12px] leading-4 text-[#64748B]">
              This material&apos;s module belongs to its own batch only, so the copies in the other batches are filed without a module.
            </p>
          )}
        </>
      ) : (
        <p className="rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-3 text-[13px] text-[#64748B]">
          {optionsError || "No other eligible batches are available for this course."}
        </p>
      )}

      {editModuleField}
    </>
  );

  const courseRow = (name: string) => (
    <div className="rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-2.5">
      <p className="text-[12px] font-medium leading-4 text-[#64748B]">Course</p>
      <p className="mt-0.5 break-words text-[14px] font-medium leading-5 text-[#141413]">{name}</p>
    </div>
  );

  const createScope =
    scopeState === "loading" ? (
      <div className="space-y-4" role="status" aria-label="Loading academic scope">
        <Skeleton className="h-5 w-2/3 rounded-[6px]" />
        <Skeleton className="h-24 w-full rounded-[6px]" />
        <Skeleton className="h-24 w-full rounded-[6px]" />
      </div>
    ) : (
      <>
        {lockedContext ? (
          courseRow(lockedContext.courseName)
        ) : courseOptions.length === 1 ? (
          courseRow(courseOptions[0].name)
        ) : (
          <FormField id="m-course" label="Course" required error={errors.courseId}>
            {(p) => (
              <DropdownSelect
                id={p.id}
                describedBy={p.describedBy}
                invalid={p.invalid}
                disabled={saving || scopeState !== "ready"}
                value={activeCourseId}
                onValueChange={handleCourseChange}
                placeholder={scopeState === "empty" ? "No courses assigned" : "Select a course"}
                className={fieldText}
                options={[
                  { value: "", label: scopeState === "empty" ? "No courses assigned" : "Select a course" },
                  ...courseOptions.map((c) => ({ value: c.id, label: c.name })),
                ]}
              />
            )}
          </FormField>
        )}

        {!activeCourseId && scopeState === "ready" ? (
          <p className="rounded-[6px] border border-dashed border-[#CBD5E1] px-3 py-3 text-[13px] text-[#64748B]">
            Select a course above to choose institutions and batches.
          </p>
        ) : activeCourseId && courseInstitutions.length === 0 ? (
          <p className="rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-3 text-[13px] text-[#64748B]">
            No eligible batches available for this institution.
          </p>
        ) : activeCourseId ? (
          scopePanels
        ) : null}

        {/* Module: one grouped dropdown for a single batch; shared module + optional overrides for several */}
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

        {scopeState === "ready" && activeCourseId && (
          <p className="flex items-start gap-1.5 text-[12px] leading-4 text-[#64748B]">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Only eligible batches within your authorized institutions can be selected.</span>
          </p>
        )}
      </>
    );

  return (
    <>
      <form ref={formRef} id={FORM_ID} onSubmit={submit} noValidate className="min-w-0 space-y-4">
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
            <Button type="button" variant="outline" size="sm" onClick={() => setOptionsTick((n) => n + 1)} className="shrink-0 gap-1">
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

        {/* One compact workspace for Add and Edit: details, academic scope, resource. */}
        <div className="flex min-w-0 flex-col gap-4">
          {detailsCard}
          <FormCard
            id="m-sec-scope"
            title="Academic scope"
            plain
            aside={
              scopeState === "ready" && activeCourseId
                ? `${activeInstitutionIds.length} ${activeInstitutionIds.length === 1 ? "institution" : "institutions"} · ${targetIds.length} ${targetIds.length === 1 ? "batch" : "batches"}${editing ? " to add" : ""}`
                : undefined
            }
            className="[animation-delay:70ms]"
          >
            {editing ? editScope : createScope}
          </FormCard>
          {resourceCard}
        </div>

        {actionsContainer === undefined && <div className="flex flex-wrap justify-end gap-2.5 pt-1">{actions}</div>}
      </form>
      {actionsContainer ? createPortal(actions, actionsContainer) : null}
    </>
  );
}
