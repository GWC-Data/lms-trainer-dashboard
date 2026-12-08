"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { FormCard } from "@/components/forms/FormCard";
import { FormField } from "@/components/forms/FormField";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Skeleton } from "@/components/ui/Skeleton";
import { Textarea } from "@/components/ui/textarea";
import { mutate } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { apiErrorMessage, parseApiError } from "@/lib/apiErrors";
import { usePublishCrumbTitle } from "@/lib/crumbTitles";
import { emitDataChanged } from "@/lib/dataEvents";
import { getModule } from "@/services/api/moduleViewerApi";
import ModuleAttachmentsEditor, { type ModuleAttachmentsHandle } from "./ModuleAttachmentsEditor";
import { useAppSelector } from "@/store/hooks";

interface EditValues {
  title: string;
  description: string;
  sequence: string;
}

type EditErrors = Partial<Record<"title" | "description" | "sequence" | "form", string>>;

function toEditValues(mod: Row): EditValues {
  return {
    title: String(mod.title ?? ""),
    description: String(mod.description ?? ""),
    sequence: mod.sequence != null ? String(Number(mod.sequence)) : "1",
  };
}

/**
 * Focused single-module edit form (`/trainer/content/modules/[moduleId]/edit`).
 * Only the trainer who created a batch-scoped module (with `module:update`) can edit it.
 */
export default function ModuleEditForm({
  moduleId,
  onCancel,
  onSaved,
  onDirtyChange,
}: {
  moduleId: string;
  onCancel: () => void;
  onSaved: () => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const authUser = useAppSelector((state) => state.auth.user);
  const currentUserId = String(authUser?.id ?? "");
  const permissions = authUser?.permissions ?? [];
  const canUpdate = permissions.includes("module:update");

  const [mod, setMod] = useState<Row | null>(null);
  const [initial, setInitial] = useState<EditValues>({ title: "", description: "", sequence: "1" });
  const [values, setValues] = useState<EditValues>({ title: "", description: "", sequence: "1" });
  const [errors, setErrors] = useState<EditErrors>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<{ message: string; notFound: boolean } | null>(null);
  const [tick, setTick] = useState(0);
  const [saving, setSaving] = useState(false);
  const attachmentsRef = useRef<ModuleAttachmentsHandle>(null);
  const [attachmentsDirty, setAttachmentsDirty] = useState(false);

  usePublishCrumbTitle(moduleId, mod?.title ? String(mod.title) : undefined);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(null);

    getModule(moduleId)
      .then((row) => {
        if (cancelled) return;
        const init = toEditValues(row);
        setMod(row);
        setInitial(init);
        setValues(init);
        setErrors({});
      })
      .catch((cause) => {
        if (cancelled) return;
        const parsed = parseApiError(cause, "The module could not be loaded.");
        setMod(null);
        setLoadError({
          message:
            parsed.status === 400 || parsed.status === 404
              ? "This module was not found, or you are not assigned to it."
              : parsed.message,
          notFound: parsed.status === 400 || parsed.status === 404,
        });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [moduleId, tick]);

  const canEditModule = Boolean(
    mod && canUpdate && mod.batchId && String(mod.createdBy ?? "") === currentUserId
  );

  const moduleFieldsDirty =
    values.title !== initial.title || values.description !== initial.description || values.sequence !== initial.sequence;
  const dirty = Boolean(canEditModule && (moduleFieldsDirty || attachmentsDirty));

  useEffect(() => {
    onDirtyChange?.(dirty && !saving);
  }, [dirty, saving, onDirtyChange]);

  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);

  if (loading) {
    return (
      <div className="space-y-4 rounded-[8px] border border-[#E5E7EB] bg-white p-5" role="status" aria-label="Loading module">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  if (loadError || !mod) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3 rounded-[8px] border border-[#E5E7EB] bg-white p-5">
        <p className="text-[14px] font-semibold text-[#142B49]">
          {loadError?.notFound ? "Module not found" : "Unable to load module"}
        </p>
        <p className="text-[13px] text-[#64748B]">
          {loadError?.message ?? "This module was not found, or you are not assigned to it."}
        </p>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={onCancel}>
            Back to module
          </Button>
          {!loadError?.notFound && (
            <Button type="button" variant="outline" size="sm" onClick={() => setTick((n) => n + 1)}>
              Try again
            </Button>
          )}
        </div>
      </div>
    );
  }

  if (!canEditModule) {
    return (
      <div
        role="alert"
        className="flex flex-col items-center gap-3 rounded-[8px] border border-[#E5E7EB] bg-white px-6 py-12 text-center"
      >
        <p className="text-[15px] font-semibold text-[#142B49]">You cannot edit this module</p>
        <p className="max-w-md text-[13px] text-[#64748B]">
          Only the trainer who created a batch-scoped module can edit its details.
        </p>
        <Button type="button" variant="outline" size="sm" onClick={onCancel}>
          Back to module
        </Button>
      </div>
    );
  }

  const setField = <K extends keyof EditValues>(key: K, nextValue: EditValues[K]) => {
    setValues((prev) => ({ ...prev, [key]: nextValue }));
    setErrors((prev) => ({ ...prev, [key]: undefined, form: undefined }));
  };

  const validate = (): EditErrors => {
    const next: EditErrors = {};
    const title = values.title.trim();
    if (title.length < 2) next.title = "Enter a module title of at least 2 characters.";
    else if (title.length > 200) next.title = "Keep the title within 200 characters.";

    const rawSeq = values.sequence.trim();
    const seq = Number(rawSeq);
    if (!rawSeq || !Number.isInteger(seq) || seq < 1 || seq > 999) {
      next.sequence = "Enter a positive whole number between 1 and 999.";
    }

    if (values.description.length > 2000) {
      next.description = "Keep the description within 2000 characters.";
    }
    return next;
  };

  const handleSaveError = (cause: unknown) => {
    const parsed = parseApiError(cause, "Could not update this module.");
    const message = apiErrorMessage(cause, "Could not update this module.");
    toast.error(message);
    setErrors({
      ...(parsed.fieldErrors.title ? { title: parsed.fieldErrors.title } : {}),
      ...(parsed.fieldErrors.sequence ? { sequence: parsed.fieldErrors.sequence } : {}),
      ...(parsed.fieldErrors.description ? { description: parsed.fieldErrors.description } : {}),
      form: message,
    });
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;

    const validation = validate();
    const attachmentsValid = attachmentsRef.current?.validate() ?? true;
    if (Object.keys(validation).length > 0 || !attachmentsValid) {
      setErrors(validation);
      return;
    }

    setSaving(true);
    setErrors({});
    let moduleSaved = false;
    try {
      // The module's own fields go first; the attachments are separate records with their own endpoints.
      if (moduleFieldsDirty) {
        const payload: Record<string, unknown> = {
          title: values.title.trim(),
          description: values.description.trim(),
          sequence: Number(values.sequence.trim()),
        };
        await mutate("put", `/modules/${encodeURIComponent(moduleId)}`, payload);
        moduleSaved = true;
        setInitial(values);
      }

      const attachmentError = (await attachmentsRef.current?.save()) ?? null;
      emitDataChanged("/modules");
      if (attachmentError) {
        // What was saved stays saved; the page stays open so the failed change can be fixed.
        toast.error(attachmentError);
        setErrors({ form: attachmentError });
        return;
      }
      onDirtyChange?.(false);
      toast.success("Module updated");
      onSaved();
    } catch (cause) {
      if (moduleSaved) emitDataChanged("/modules");
      handleSaveError(cause);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="max-w-3xl space-y-4">
      <FormCard compact id="module-edit-scope" title="Course & batch">
        <dl className="grid gap-4 rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] p-3.5 sm:grid-cols-2">
          <div>
            <dt className="text-[12px] font-medium text-[#64748B]">Course</dt>
            <dd className="mt-0.5 text-[14px] font-medium text-[#142B49]">
              {String(mod.courseName ?? "—")}
            </dd>
          </div>
          <div>
            <dt className="text-[12px] font-medium text-[#64748B]">Batch</dt>
            <dd className="mt-0.5 text-[14px] font-medium text-[#142B49]">
              {String(mod.batchName ?? "—")}
            </dd>
          </div>
        </dl>
      </FormCard>

      <FormCard compact id="module-edit-details" title="Module details">
        {errors.form && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[6px] border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] text-red-700"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errors.form}</span>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_140px]">
          <FormField id="me-title" label="Module title" required error={errors.title}>
            {(p) => (
              <Input
                id={p.id}
                aria-describedby={p.describedBy}
                aria-invalid={p.invalid}
                error={p.invalid}
                maxLength={200}
                disabled={saving}
                value={values.title}
                onChange={(e) => setField("title", e.target.value)}
                placeholder="e.g. Prompt Engineering Foundations"
              />
            )}
          </FormField>

          <FormField id="me-seq" label="Sequence" required error={errors.sequence}>
            {(p) => (
              <Input
                id={p.id}
                aria-describedby={p.describedBy}
                aria-invalid={p.invalid}
                error={p.invalid}
                type="number"
                min={1}
                max={999}
                step={1}
                inputMode="numeric"
                disabled={saving}
                value={values.sequence}
                onChange={(e) => setField("sequence", e.target.value)}
              />
            )}
          </FormField>
        </div>

        <FormField
          id="me-desc"
          label="Description"
          error={errors.description}
          hint="Optional summary shown to trainees in the module overview."
        >
          {(p) => (
            <Textarea
              id={p.id}
              aria-describedby={p.describedBy}
              aria-invalid={p.invalid}
              rows={4}
              maxLength={2000}
              disabled={saving}
              value={values.description}
              onChange={(e) => setField("description", e.target.value)}
              placeholder="Outline key topics covered in this module."
            />
          )}
        </FormField>
      </FormCard>

      <ModuleAttachmentsEditor
        ref={attachmentsRef}
        moduleId={moduleId}
        currentUserId={currentUserId}
        disabled={saving}
        onDirtyChange={setAttachmentsDirty}
      />

      <div className="flex flex-wrap items-center justify-end gap-2.5">
        <Button type="button" variant="outline" disabled={saving} onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" isLoading={saving} disabled={saving || !dirty}>
          Save changes
        </Button>
      </div>
    </form>
  );
}
