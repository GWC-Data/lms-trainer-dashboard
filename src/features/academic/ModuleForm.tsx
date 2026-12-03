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
  FileText,
  Info,
  Layers,
  Paperclip,
  RefreshCw,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { formatFileSize } from "@/components/ui/FileDropzone";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/label";
import { DropdownSelect } from "@/components/ui/Select";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/Skeleton";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  BatchSelectionList,
  InstitutionMultiSelect,
  type PanelInstitution,
} from "@/features/materials/BatchAssignmentPanel";
import styles from "@/features/materials/MaterialForm.module.css";
import { listAll, mutate, uploadMultipart } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { parseApiError } from "@/lib/apiErrors";
import { isBatchCancelled } from "@/lib/batchStatus";
import { emitDataChanged } from "@/lib/dataEvents";
import {
  DOCUMENT_ACCEPTED_EXTENSIONS,
  MAX_DOCUMENT_BYTES,
  iconForDocumentFile,
  isCanceledRequest,
  validateDocumentFile,
} from "@/lib/documentUpload";
import { cn } from "@/lib/utils";

const FORM_ID = "module-create-form";

interface Values {
  courseId: string;
  title: string;
  sequence: string;
  durationHours: string;
  description: string;
}

type Errors = Partial<
  Record<
    "courseId" | "institutionIds" | "batchId" | "title" | "sequence" | "durationHours" | "description" | "file" | "form",
    string
  >
>;

export interface ModuleFormProps {
  defaultInstitutionId?: string;
  defaultCourseId?: string;
  defaultBatchId?: string;
  onCancel: () => void;
  onSaved: () => void;
  /** Must be referentially stable. Reports whether unsaved user changes exist. */
  onDirtyChange?: (dirty: boolean) => void;
  actionsContainer?: HTMLElement | null;
}

const nextSequenceForTargets = (
  courseId: string,
  targetBatchIds: string[],
  courseModules: Row[]
): string => {
  if (!courseId) return "1";
  const targetSet = new Set(targetBatchIds);
  let maxSeq = 0;
  for (const mod of courseModules) {
    if (String(mod.courseId ?? "") !== courseId) continue;
    const modBatch = String(mod.batchId ?? "");
    if (modBatch && targetSet.size > 0 && !targetSet.has(modBatch)) continue;
    const seq = Number(mod.sequence ?? 0);
    if (Number.isFinite(seq) && seq > maxSeq) maxSeq = seq;
  }
  return String(Math.min(999, maxSeq + 1));
};

function FormField({
  id,
  label,
  required,
  optional,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  optional?: boolean;
  hint?: string;
  error?: string;
  children: (props: { id: string; describedBy?: string; invalid: boolean }) => React.ReactNode;
}) {
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={id} className="flex items-center gap-1.5 text-[13px] font-medium leading-[18px] text-[#142B49]">
        <span>
          {label}
          {required && <span className="ml-0.5 text-[#DE896A]">*</span>}
        </span>
        {optional && <span className="text-[11.5px] font-normal text-[#64748B]">(optional)</span>}
      </Label>
      {children({ id, describedBy, invalid: Boolean(error) })}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-[12px] font-medium leading-4 text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-[11.5px] leading-4 text-[#64748B]">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Page-level Add module form (`/trainer/content/modules/create`) with Shadcn UI primitives,
 * 65:35 workspace layout, separate attachment card, and Course -> Institutions -> Batches selection.
 */
export default function ModuleForm({
  defaultInstitutionId = "",
  defaultCourseId = "",
  defaultBatchId = "",
  onCancel,
  onSaved,
  onDirtyChange,
  actionsContainer,
}: ModuleFormProps) {
  const [values, setValues] = useState<Values>({
    courseId: defaultCourseId,
    title: "",
    sequence: "1",
    durationHours: "",
    description: "",
  });
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [sequenceEdited, setSequenceEdited] = useState(false);
  const [scopeEdited, setScopeEdited] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);

  const [batches, setBatches] = useState<Row[]>([]);
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [optionsError, setOptionsError] = useState("");
  const [optionsTick, setOptionsTick] = useState(0);

  const [courseModules, setCourseModules] = useState<Row[]>([]);
  const [loadingModules, setLoadingModules] = useState(false);

  const [selectedInstitutionIds, setSelectedInstitutionIds] = useState<string[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>(() => (defaultBatchId ? [defaultBatchId] : []));
  const [added, setAdded] = useState<string[]>([]);
  const [failures, setFailures] = useState<Record<string, string>>({});
  const [createdModulesByBatch, setCreatedModulesByBatch] = useState<Record<string, string>>({});

  const submittingRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const instPresetAppliedRef = useRef(false);

  // One cached lookup for assigned batches supplies courses, institutions, and batch eligibility.
  useEffect(() => {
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
        setOptionsError(parseApiError(cause, "Unable to load your assigned batches.").message);
      })
      .finally(() => {
        if (!cancelled) setLoadingOptions(false);
      });
    return () => {
      cancelled = true;
    };
  }, [optionsTick]);

  const scopeState: "loading" | "error" | "empty" | "ready" = loadingOptions
    ? "loading"
    : optionsError
      ? "error"
      : batches.length === 0
        ? "empty"
        : "ready";

  const courseOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of batches) {
      const id = String(b.courseId ?? "");
      if (id) map.set(id, String(b.courseName ?? "Course"));
    }
    return Array.from(map, ([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [batches]);

  const activeCourseId = useMemo(() => {
    if (courseOptions.length === 1) return courseOptions[0].id;
    return courseOptions.some((c) => c.id === values.courseId) ? values.courseId : "";
  }, [courseOptions, values.courseId]);

  useEffect(() => {
    if (!activeCourseId) {
      setCourseModules([]);
      setLoadingModules(false);
      return;
    }
    let cancelled = false;
    setLoadingModules(true);
    listAll(`/courses/${encodeURIComponent(activeCourseId)}/modules`)
      .then((rows) => {
        if (!cancelled) setCourseModules(rows);
      })
      .catch(() => {
        if (!cancelled) setCourseModules([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingModules(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeCourseId]);

  // All institutions & batches where the trainer teaches the selected course.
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

  // Treat URL `institutionId` (or `batchId`'s institution) only as initial selection.
  useEffect(() => {
    if (instPresetAppliedRef.current || courseInstitutions.length <= 1) return;
    const presetInstId =
      (defaultInstitutionId && courseInstitutions.some((i) => i.id === defaultInstitutionId)
        ? defaultInstitutionId
        : "") ||
      (defaultBatchId
        ? courseInstitutions.find((i) => i.batches.some((b) => b.id === defaultBatchId))?.id ?? ""
        : "");
    if (!presetInstId) return;
    instPresetAppliedRef.current = true;
    setSelectedInstitutionIds((prev) => (prev.length > 0 ? prev : [presetInstId]));
  }, [defaultInstitutionId, defaultBatchId, courseInstitutions]);

  // Auto-select sole institution when only one exists for the selected course.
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

  const courseBatchIds = useMemo(
    () => courseInstitutions.flatMap((i) => i.batches.map((b) => b.id)),
    [courseInstitutions]
  );

  const batchLookup = useMemo(() => {
    const map = new Map<string, { batchName: string; batchCode?: string; institutionId: string; institutionName: string }>();
    for (const inst of courseInstitutions) {
      for (const b of inst.batches) {
        map.set(b.id, {
          batchName: b.name,
          batchCode: b.code,
          institutionId: inst.id,
          institutionName: inst.name,
        });
      }
    }
    return map;
  }, [courseInstitutions]);

  const targetIds = useMemo(
    () => selectedIds.filter((id) => visibleBatchIds.includes(id) && !added.includes(id)),
    [selectedIds, visibleBatchIds, added]
  );

  // Auto-select the single eligible batch when only one exists across the course.
  useEffect(() => {
    if (courseBatchIds.length !== 1) return;
    const only = courseBatchIds[0];
    setSelectedIds((prev) => (prev.length > 0 || added.includes(only) ? prev : [only]));
  }, [courseBatchIds, added]);

  const usedSequencesByBatch = useMemo(() => {
    const map = new Map<string, Set<number>>();
    if (!activeCourseId) return map;
    for (const mod of courseModules) {
      if (String(mod.courseId ?? "") !== activeCourseId) continue;
      const bId = String(mod.batchId ?? "");
      if (!bId) continue;
      const seq = Number(mod.sequence);
      if (!Number.isInteger(seq) || seq <= 0) continue;
      let set = map.get(bId);
      if (!set) {
        set = new Set<number>();
        map.set(bId, set);
      }
      set.add(seq);
    }
    return map;
  }, [activeCourseId, courseModules]);

  const hasCreatedModules = Object.keys(createdModulesByBatch).length > 0;
  const allTargetsCreated = targetIds.length > 0 && targetIds.every((id) => Boolean(createdModulesByBatch[id]));

  const targetKey = targetIds.join(",");
  useEffect(() => {
    if (sequenceEdited || hasCreatedModules || loadingModules) return;
    const suggestion = nextSequenceForTargets(activeCourseId, targetKey ? targetKey.split(",") : [], courseModules);
    setValues((prev) => (prev.sequence === suggestion ? prev : { ...prev, sequence: suggestion }));
  }, [sequenceEdited, hasCreatedModules, loadingModules, activeCourseId, targetKey, courseModules]);

  const dirty =
    Boolean(selectedFile) ||
    values.title !== "" ||
    values.description !== "" ||
    values.durationHours !== "" ||
    sequenceEdited ||
    scopeEdited;

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  const isFormValid = useMemo(() => {
    if (allTargetsCreated && selectedFile) return true;
    const trimmedTitle = values.title.trim();
    if (trimmedTitle.length < 2 || trimmedTitle.length > 200) return false;

    const seqNum = Number(values.sequence);
    const seqValid = Boolean(values.sequence.trim()) && Number.isInteger(seqNum) && seqNum >= 1 && seqNum <= 999;
    if (!hasCreatedModules && !seqValid) return false;

    if (values.durationHours.trim()) {
      const hrs = Number(values.durationHours);
      if (!Number.isFinite(hrs) || hrs < 0.25 || hrs > 1000) return false;
    }

    if (values.description.length > 2000) return false;
    if (scopeState !== "ready" || !activeCourseId || activeInstitutionIds.length === 0 || targetIds.length === 0) {
      return false;
    }

    if (seqValid) {
      for (const batchId of targetIds) {
        if (createdModulesByBatch[batchId]) continue;
        if (usedSequencesByBatch.get(batchId)?.has(seqNum)) return false;
      }
    }

    return true;
  }, [
    allTargetsCreated,
    selectedFile,
    values.title,
    values.sequence,
    values.durationHours,
    values.description,
    hasCreatedModules,
    scopeState,
    activeCourseId,
    activeInstitutionIds.length,
    targetIds,
    createdModulesByBatch,
    usedSequencesByBatch,
  ]);

  const handleCourseChange = (nextCourseId: string) => {
    setScopeEdited(true);
    setValues((prev) => ({ ...prev, courseId: nextCourseId }));
    setSelectedInstitutionIds([]);
    setSelectedIds([]);
    setAdded([]);
    setFailures({});
    setCreatedModulesByBatch({});
    setErrors((prev) => ({
      ...prev,
      courseId: undefined,
      institutionIds: undefined,
      batchId: undefined,
      sequence: undefined,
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
    setErrors((prev) => ({ ...prev, institutionIds: undefined, batchId: undefined, form: undefined }));
  };

  const clearBatchErrors = () => setErrors((prev) => ({ ...prev, batchId: undefined, sequence: undefined, form: undefined }));

  const toggleBatch = (batchId: string, next: boolean) => {
    setScopeEdited(true);
    setSelectedIds((prev) => (next ? (prev.includes(batchId) ? prev : [...prev, batchId]) : prev.filter((id) => id !== batchId)));
    setFailures((prev) => {
      if (!prev[batchId]) return prev;
      const copy = { ...prev };
      delete copy[batchId];
      return copy;
    });
    clearBatchErrors();
  };

  const toggleInstitution = (institutionId: string, next: boolean) => {
    setScopeEdited(true);
    const ids = (courseInstitutions.find((i) => i.id === institutionId)?.batches ?? [])
      .map((b) => b.id)
      .filter((id) => !added.includes(id));
    setSelectedIds((prev) => (next ? Array.from(new Set([...prev, ...ids])) : prev.filter((id) => !ids.includes(id))));
    setFailures((prev) => {
      const copy = { ...prev };
      for (const id of ids) delete copy[id];
      return copy;
    });
    clearBatchErrors();
  };

  const setField = <K extends keyof Values>(key: K) => (value: Values[K]) => {
    if (key === "sequence") setSequenceEdited(true);
    setValues((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined, form: undefined }));
  };

  const handleFileCandidate = useCallback((candidate: File | null) => {
    if (!candidate) return;
    const message = validateDocumentFile(candidate);
    if (message) {
      setErrors((prev) => ({ ...prev, file: message }));
      return;
    }
    setSelectedFile(candidate);
    setErrors((prev) => ({ ...prev, file: undefined, form: undefined }));
  }, []);

  const onDropFile = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragOver(false);
    if (saving) return;
    handleFileCandidate(event.dataTransfer.files?.[0] ?? null);
  };

  const validate = (): { fieldErrors: Errors; conflictFailures: Record<string, string> } => {
    const next: Errors = {};
    const conflictFailures: Record<string, string> = {};

    const title = values.title.trim();
    if (title.length < 2) next.title = "Enter a module title of at least 2 characters.";
    else if (title.length > 200) next.title = "Keep the title within 200 characters.";

    const seqNum = Number(values.sequence);
    const seqValid = Boolean(values.sequence.trim()) && Number.isInteger(seqNum) && seqNum >= 1 && seqNum <= 999;
    if (!hasCreatedModules && !seqValid) {
      next.sequence = "Enter a whole number between 1 and 999.";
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

    if (!activeCourseId) next.courseId = "Choose a course.";
    if (activeCourseId && activeInstitutionIds.length === 0) {
      next.institutionIds = "Select at least one institution.";
    }

    if (targetIds.length === 0) {
      next.batchId =
        activeCourseId && courseInstitutions.length === 0
          ? "No authorized batch is assigned to you for this course."
          : "Select at least one batch.";
    } else if (seqValid) {
      for (const batchId of targetIds) {
        if (createdModulesByBatch[batchId]) continue;
        if (usedSequencesByBatch.get(batchId)?.has(seqNum)) {
          conflictFailures[batchId] = `Order ${seqNum} is already used in this batch.`;
        }
      }
      const conflictCount = Object.keys(conflictFailures).length;
      if (conflictCount > 0) {
        next.sequence =
          conflictCount === targetIds.length
            ? `Order ${seqNum} is already used by existing modules in the selected batch${conflictCount > 1 ? "es" : ""}.`
            : `Order ${seqNum} conflicts with ${conflictCount} selected batch${conflictCount > 1 ? "es" : ""} — adjust Order or deselect conflicting batches.`;
      }
    }

    return { fieldErrors: next, conflictFailures };
  };

  const handleCancel = () => {
    if (saving) {
      if (abortControllerRef.current && selectedFile) {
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

    const { fieldErrors, conflictFailures } = validate();
    setFailures(conflictFailures);
    setErrors(fieldErrors);
    if (Object.keys(fieldErrors).length > 0 || Object.keys(conflictFailures).length > 0) return;

    submittingRef.current = true;
    setSaving(true);
    setUploadProgress(0);
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const nextCreatedMap: Record<string, string> = { ...createdModulesByBatch };
    const createFailures: Record<string, string> = {};
    const readyTargets: Array<{ batchId: string; moduleId: string }> = [];
    let anyModuleCreated = false;

    try {
      const seq = Number(values.sequence);
      const trimmedTitle = values.title.trim();
      const trimmedDesc = values.description.trim();

      for (const batchId of targetIds) {
        const existingModuleId = nextCreatedMap[batchId];
        if (existingModuleId) {
          readyTargets.push({ batchId, moduleId: existingModuleId });
          continue;
        }
        const meta = batchLookup.get(batchId);
        const payload: Record<string, unknown> = {
          title: trimmedTitle,
          sequence: seq,
          batchId,
          ...(meta?.institutionId ? { institutionId: meta.institutionId } : {}),
          ...(trimmedDesc ? { description: trimmedDesc } : {}),
          ...(values.durationHours.trim() ? { durationHours: Number(values.durationHours) } : {}),
        };
        try {
          const res = await mutate("post", `/courses/${encodeURIComponent(activeCourseId)}/modules`, payload);
          anyModuleCreated = true;
          const createdId = res.meta?.moduleId;
          if (typeof createdId === "string" && createdId) {
            nextCreatedMap[batchId] = createdId;
            readyTargets.push({ batchId, moduleId: createdId });
          } else {
            createFailures[batchId] = "Created without a module reference; attach any file from Learning Materials.";
          }
        } catch (cause) {
          const parsed = parseApiError(cause, "Could not create module for this batch.");
          createFailures[batchId] = parsed.message;
        }
      }

      setCreatedModulesByBatch(nextCreatedMap);
      if (anyModuleCreated) emitDataChanged("/modules");

      if (readyTargets.length === 0) {
        setFailures(createFailures);
        const firstMsg = Object.values(createFailures)[0] ?? "Unable to create modules for the selected batches.";
        setErrors({
          form:
            targetIds.length === 1
              ? firstMsg
              : "The module could not be created for any of the selected batches.",
        });
        return;
      }

      const attachedIds: string[] = [];
      const uploadFailures: Record<string, string> = {};

      if (selectedFile) {
        const cleanFileTitle = selectedFile.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
        const materialTitle = cleanFileTitle.length >= 2 ? cleanFileTitle.slice(0, 200) : trimmedTitle;

        if (readyTargets.length === 1) {
          const { batchId, moduleId } = readyTargets[0];
          const meta = batchLookup.get(batchId);
          const formData = new FormData();
          formData.append("file", selectedFile);
          formData.append("title", materialTitle);
          formData.append("type", "DOCUMENT");
          if (meta?.institutionId) formData.append("institutionId", meta.institutionId);
          formData.append("courseId", activeCourseId);
          formData.append("batchId", batchId);
          formData.append("courseModuleId", moduleId);

          try {
            await uploadMultipart("/materials/upload", formData, setUploadProgress, controller.signal);
            attachedIds.push(batchId);
          } catch (cause) {
            if (isCanceledRequest(cause)) return;
            uploadFailures[batchId] = parseApiError(cause, "File upload failed.").message;
          }
        } else {
          const formData = new FormData();
          formData.append("file", selectedFile);
          formData.append("title", materialTitle);
          formData.append("type", "DOCUMENT");
          formData.append("courseId", activeCourseId);
          formData.append(
            "targets",
            JSON.stringify(readyTargets.map((t) => ({ batchId: t.batchId, courseModuleId: t.moduleId })))
          );

          try {
            const res = await uploadMultipart("/materials/distribute", formData, setUploadProgress, controller.signal);
            const outcome = res.data as unknown as {
              results?: Array<{ batchId: string; status: string; message?: string }>;
            };
            const results = outcome.results ?? [];
            for (const item of results) {
              if (item.status === "FAILED") {
                uploadFailures[item.batchId] = item.message || "Could not attach file to this batch.";
              } else {
                attachedIds.push(item.batchId);
              }
            }
          } catch (cause) {
            if (isCanceledRequest(cause)) return;
            const msg = parseApiError(cause, "File upload failed.").message;
            for (const t of readyTargets) uploadFailures[t.batchId] = msg;
          }
        }
      } else {
        for (const t of readyTargets) attachedIds.push(t.batchId);
      }

      const combinedFailures = { ...createFailures, ...uploadFailures };
      if (Object.keys(combinedFailures).length === 0) {
        onDirtyChange?.(false);
        const count = attachedIds.length;
        toast.success(
          selectedFile
            ? count === 1
              ? "Module created and file uploaded."
              : `Module created and file attached for ${count} batches.`
            : count === 1
              ? "Module created."
              : `Module created for ${count} batches.`
        );
        onSaved();
        return;
      }

      if (attachedIds.length > 0) {
        setAdded((prev) => Array.from(new Set([...prev, ...attachedIds])));
        setSelectedIds((prev) => prev.filter((id) => !attachedIds.includes(id)));
      }
      setFailures(combinedFailures);

      const remainingFailed = Object.keys(combinedFailures).length;
      const uploadFailedCount = Object.keys(uploadFailures).length;
      setErrors({
        form:
          attachedIds.length > 0
            ? `Completed ${attachedIds.length} of ${targetIds.length} batches. ${remainingFailed} need attention — retry skips completed batches.`
            : uploadFailedCount > 0
              ? `Module created, but file upload failed: ${Object.values(uploadFailures)[0]}`
              : "Some batches could not be completed. Review the flagged batches below and try again.",
      });
      if (attachedIds.length > 0) toast.warning("Module completed for some batches only.");
    } finally {
      abortControllerRef.current = null;
      submittingRef.current = false;
      setSaving(false);
    }
  };

  const SelectedFileIcon = selectedFile ? iconForDocumentFile(selectedFile) : FileText;
  const btn = "h-9 max-sm:min-h-11 max-sm:flex-1 rounded-[6px] px-4 text-[13px] font-medium";
  const actions = (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={handleCancel}
        disabled={saving && !selectedFile}
        className={btn}
      >
        Cancel
      </Button>
      <Button
        type="submit"
        form={FORM_ID}
        isLoading={saving}
        disabled={saving || !isFormValid}
        className={btn}
      >
        {saving && selectedFile
          ? uploadProgress < 100
            ? `Uploading (${uploadProgress}%)`
            : "Saving…"
          : allTargetsCreated && selectedFile
            ? "Retry upload"
            : "Create module"}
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
            You are not assigned to any institution, course, or batch yet. Ask your administrator to assign you to a batch.
          </div>
        )}

        {/* Asymmetric 65:35 two-column enterprise workspace layout */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,65fr)_minmax(0,35fr)] lg:items-start">
          {/* Left column (65%): Module information + compact Module attachment */}
          <div className="min-w-0">
            <Card className="min-w-0 rounded-[8px] border border-[#E5E7EB] bg-white shadow-none">
              <CardHeader className="px-4 py-3">
                <CardTitle id="mod-sec-details" className="text-[15px] font-semibold leading-5 text-[#0F172A]">
                  Module information
                </CardTitle>
              </CardHeader>
              <Separator className="bg-[#E5E7EB]" />
              <CardContent className="space-y-3.5 p-4">
                <FormField id="mod-title" label="Module title" required error={errors.title}>
                  {(p) => (
                    <Input
                      id={p.id}
                      aria-describedby={p.describedBy}
                      aria-invalid={p.invalid}
                      error={p.invalid}
                      disabled={saving || hasCreatedModules}
                      maxLength={200}
                      placeholder="e.g. Prompt Engineering Fundamentals"
                      value={values.title}
                      onChange={(e) => setField("title")(e.target.value)}
                      className="h-9 max-sm:min-h-11 rounded-[6px] text-[14px] text-[#0F172A] max-sm:text-base"
                    />
                  )}
                </FormField>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <FormField
                    id="mod-sequence"
                    label="Module order"
                    required
                    error={errors.sequence}
                  >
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
                        disabled={saving || hasCreatedModules}
                        value={values.sequence}
                        onChange={(e) => setField("sequence")(e.target.value)}
                        className="h-9 max-sm:min-h-11 rounded-[6px] text-[14px] tabular-nums text-[#0F172A] max-sm:text-base"
                      />
                    )}
                  </FormField>

                  <FormField id="mod-duration" label="Duration" optional error={errors.durationHours}>
                    {(p) => (
                      <div className="relative">
                        <Input
                          id={p.id}
                          type="number"
                          min={0.25}
                          max={1000}
                          step="0.25"
                          aria-describedby={p.describedBy}
                          aria-invalid={p.invalid}
                          error={p.invalid}
                          disabled={saving || hasCreatedModules}
                          placeholder="e.g. 4"
                          value={values.durationHours}
                          onChange={(e) => setField("durationHours")(e.target.value)}
                          className="h-9 max-sm:min-h-11 rounded-[6px] pr-14 text-[14px] tabular-nums text-[#0F172A] [appearance:textfield] max-sm:text-base [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                        />
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[12px] font-medium text-[#64748B]"
                        >
                          Hours
                        </span>
                      </div>
                    )}
                  </FormField>
                </div>

                <FormField id="mod-desc" label="Description" optional error={errors.description}>
                  {(p) => (
                    <Textarea
                      id={p.id}
                      aria-describedby={p.describedBy}
                      aria-invalid={p.invalid}
                      error={p.invalid}
                      disabled={saving || hasCreatedModules}
                      rows={3}
                      maxLength={2000}
                      placeholder="Describe the learning objectives or topics covered in this module..."
                      value={values.description}
                      onChange={(e) => setField("description")(e.target.value)}
                      className="h-20 min-h-[80px] resize-y rounded-[6px] text-[13.5px] leading-[20px] text-[#0F172A] max-sm:text-base"
                    />
                  )}
                </FormField>

                {/* Module attachment (inline section) */}
                <div className="space-y-1.5 border-t border-[#F1F5F9] pt-3.5">
                  <Label htmlFor="mod-file" className="flex items-center gap-1.5 text-[13px] font-medium leading-[18px] text-[#142B49]">
                    <span>Module attachment</span>
                    <span className="text-[11.5px] font-normal text-[#64748B]">(optional)</span>
                  </Label>
                <input
                  id="mod-file"
                  ref={fileInputRef}
                  type="file"
                  accept={DOCUMENT_ACCEPTED_EXTENSIONS.join(",")}
                  disabled={saving}
                  aria-label="Upload module attachment"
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
                          : "border-[#CBD5E1] bg-[#F8FAFC]/80 hover:border-[#94A3B8] hover:bg-[#F1F5F9]/70"
                    )}
                  >
                    <UploadCloud
                      className={cn("h-[18px] w-[18px]", isDragOver ? "text-[#DE896A]" : "text-[#64748B]")}
                      aria-hidden="true"
                    />
                    <p className="text-[13px] font-medium leading-[18px] text-[#0F172A]">
                      Drag and drop or{" "}
                      <span className="font-semibold text-[#DE896A] underline underline-offset-2">browse files</span>
                    </p>
                    <p className="text-[12px] leading-4 text-[#64748B]">
                      PDF, Word, PowerPoint, Text or Images · Max {formatFileSize(MAX_DOCUMENT_BYTES)}
                    </p>
                  </div>
                ) : (
                  <div className={cn(styles.fieldEnter, "space-y-3 rounded-[8px] border border-[#E5E7EB] bg-[#F8FAFC] p-3.5")}>
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <span
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] border border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]"
                          aria-hidden="true"
                        >
                          <SelectedFileIcon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13px] font-medium leading-[18px] text-[#0F172A]" title={selectedFile.name}>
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
                          <span>{uploadProgress < 100 ? "Uploading module file…" : "Saving module…"}</span>
                          <span className="font-medium tabular-nums text-[#0F172A]">{uploadProgress}%</span>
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
              </CardContent>
            </Card>
          </div>

          {/* Right column (35%): Academic scope (Course -> Institutions -> Batches) */}
          <Card className="min-w-0 overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white shadow-none">
            <CardHeader className="px-4 py-3">
              <CardTitle id="mod-sec-scope" className="text-[15px] font-semibold leading-5 text-[#0F172A]">
                Academic scope
              </CardTitle>
            </CardHeader>
            <Separator className="bg-[#E5E7EB]" />
            <CardContent className="space-y-3.5 p-4">
              {scopeState === "loading" ? (
                <div className="space-y-3" role="status" aria-label="Loading academic scope">
                  <Skeleton className="h-9 w-full rounded-[6px]" />
                  <Skeleton className="h-9 w-full rounded-[6px]" />
                  <Skeleton className="h-24 w-full rounded-[6px]" />
                </div>
              ) : (
                <>
                  {/* Step 1: Course */}
                  <FormField id="mod-course" label="Course" required error={errors.courseId}>
                    {(p) =>
                      courseOptions.length === 1 ? (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <div
                              id={p.id}
                              className="flex items-start gap-2 py-0.5 text-[14px] leading-snug text-[#0F172A]"
                            >
                              <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
                              <span className="min-w-0 break-words font-medium">{courseOptions[0].name}</span>
                            </div>
                          </TooltipTrigger>
                          <TooltipContent className="text-[12px]">{courseOptions[0].name}</TooltipContent>
                        </Tooltip>
                      ) : (
                        <DropdownSelect
                          id={p.id}
                          describedBy={p.describedBy}
                          invalid={p.invalid}
                          disabled={saving || scopeState !== "ready" || hasCreatedModules}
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

                  {/* Step 2: Institutions (dedicated field; auto-selected if only one) */}
                  {activeCourseId && courseInstitutions.length > 0 && (
                    <FormField id="mod-institutions" label="Institutions" required error={errors.institutionIds}>
                      {(p) =>
                        courseInstitutions.length === 1 ? (
                          <div
                            id={p.id}
                            className="flex items-start gap-2 py-0.5 text-[14px] leading-snug text-[#0F172A]"
                          >
                            <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
                            <span className="min-w-0 break-words font-medium">{courseInstitutions[0].name}</span>
                          </div>
                        ) : (
                          <InstitutionMultiSelect
                            id={p.id}
                            describedBy={p.describedBy}
                            invalid={p.invalid}
                            disabled={saving || hasCreatedModules}
                            institutions={courseInstitutions}
                            selectedIds={new Set(activeInstitutionIds)}
                            onChange={handleInstitutionsChange}
                          />
                        )
                      }
                    </FormField>
                  )}

                  {/* Step 3: Batches (grouped by institution when >1 selected) */}
                  {activeCourseId && (
                    <div className="space-y-1.5">
                      <Label className="block text-[13px] font-medium leading-[18px] text-[#142B49]">
                        Batches <span className="ml-0.5 text-[#DE896A]">*</span>
                      </Label>
                      {courseInstitutions.length === 0 ? (
                        <p className="rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-2 text-[12px] text-[#64748B]">
                          No authorized batch is assigned to you for this course.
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
                          disabled={saving || hasCreatedModules}
                          noun="module"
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
                      Choose a course above to select institutions and batches.
                    </p>
                  )}
                </>
              )}
            </CardContent>

            {scopeState === "ready" && activeCourseId && (
              <>
                <Separator className="bg-[#E5E7EB]" />
                <div className="space-y-0.5 bg-[#F8FAFC] px-4 py-2.5">
                  <p className="text-[12.5px] font-medium tabular-nums text-[#0F172A]" aria-live="polite">
                    {visibleInstitutions.length}{" "}
                    {visibleInstitutions.length === 1 ? "institution" : "institutions"} · {targetIds.length}{" "}
                    {targetIds.length === 1 ? "batch" : "batches"} selected
                  </p>
                  <p className="flex items-start gap-1.5 text-[12px] leading-4 text-[#64748B]">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#94A3B8]" aria-hidden="true" />
                    <span>Only enrolled trainees in the selected batches can access this module.</span>
                  </p>
                </div>
              </>
            )}
          </Card>
        </div>

        {actionsContainer === undefined && <div className="flex flex-wrap justify-end gap-2.5 pt-1">{actions}</div>}
      </form>
      {actionsContainer ? createPortal(actions, actionsContainer) : null}
    </>
  );
}
