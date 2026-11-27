"use client";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/textarea";
import { Field, FormSection } from "@/components/forms/Field";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogBody, DialogFooter } from "@/components/ui/Dialog";
import { listAll, mutate } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { parseApiError } from "@/lib/apiErrors";
import { useAppSelector } from "@/store/hooks";

interface Values { title: string; description: string; type: string; courseId: string; batchId: string; courseModuleId: string; externalUrl: string; status: string }
type Errors = Partial<Record<keyof Values | "form", string>>;

// learning_materials.type enum (backend MATERIAL_TYPES). Every option is a link here: the backend has no upload route.
const TYPES = [
  { value: "LINK", label: "Link" }, { value: "VIDEO", label: "Video" }, { value: "PRESENTATION", label: "Presentation" },
  { value: "DOCUMENT", label: "Document" }, { value: "OTHER", label: "Other" },
];
const empty: Values = { title: "", description: "", type: "LINK", courseId: "", batchId: "", courseModuleId: "", externalUrl: "", status: "ACTIVE" };

// The backend only checks the length (5-2000); it does not validate the scheme. http(s) is enforced here so a
// stored link can never be a javascript: or data: URL that a trainee later opens.
const isHttpUrl = (value: string) => { try { const url = new URL(value); return url.protocol === "http:" || url.protocol === "https:"; } catch { return false; } };

/**
 * Add / edit a learning material. Contract (backend modules/materials/materials.ts):
 *
 *  POST /materials   (material:create)  201 { data: material }
 *    title            required, 2-200                      <- Title
 *    externalUrl      required unless filePath, 5-2000     <- Link
 *    type             material_type, default DOCUMENT      <- Type (this form sends it, default LINK)
 *    description      optional, <= 2000                    <- Description
 *    batchId          uuid. REQUIRED for every caller below platform scope (course-wide material is
 *                     platform-only: "Only a platform administrator can attach material to a whole course").
 *                     The course is DERIVED from the batch, so courseId is not sent when a batch is chosen. <- Batch
 *    courseId         only for a platform (Super Admin) caller attaching to a whole course <- Course
 *    courseModuleId   optional uuid; the server does not check that it belongs to the course <- Module
 *    filePath/fileName/mimeType/sizeBytes  accepted by the schema but nothing in the backend can produce a stored file: not offered.
 *
 *  PUT /materials/:id  (material:update)  title, description, type, courseModuleId, externalUrl, status (ACTIVE|INACTIVE|ARCHIVED)
 *    Course and batch cannot be changed. Omitted fields keep their value (COALESCE), so a description or module cannot be cleared.
 *
 * Errors: 400 (no course/batch, no link), 422 validation / business rule, 403 permission, 404 batch not in scope.
 */
export default function MaterialForm({ row, open, onClose }: { row: Row | null; open: boolean; onClose: () => void }) {
  const editing = Boolean(row);
  const user = useAppSelector((state) => state.auth.user);
  const canReadModules = user?.permissions?.includes("module:read") ?? false;
  const platform = user?.role === "SUPER_ADMIN";
  const [values, setValues] = useState<Values>(empty);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const [courses, setCourses] = useState<Row[]>([]);
  const [batches, setBatches] = useState<Row[]>([]);
  const [modules, setModules] = useState<Row[]>([]);
  const [optionsError, setOptionsError] = useState("");

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setValues(row ? {
      title: String(row.title ?? ""), description: String(row.description ?? ""), type: String(row.type ?? "LINK"),
      courseId: String(row.courseId ?? ""), batchId: String(row.batchId ?? ""), courseModuleId: String(row.courseModuleId ?? ""),
      externalUrl: String(row.externalUrl ?? ""), status: String(row.status ?? "ACTIVE"),
    } : empty);
  }, [open, row]);

  useEffect(() => {
    if (!open || editing) return;
    let cancelled = false;
    Promise.all([listAll("/courses"), listAll("/batches")])
      .then(([c, b]) => { if (!cancelled) { setCourses(c); setBatches(b); setOptionsError(""); } })
      .catch((cause) => { if (!cancelled) setOptionsError(parseApiError(cause, "Unable to load courses and batches.").message); });
    return () => { cancelled = true; };
  }, [open, editing]);

  const courseId = values.courseId;
  useEffect(() => {
    if (!open || !canReadModules || !courseId) { setModules([]); return; }
    let cancelled = false;
    listAll(`/courses/${encodeURIComponent(courseId)}/modules`).then((rows) => { if (!cancelled) setModules(rows); }).catch(() => { if (!cancelled) setModules([]); });
    return () => { cancelled = true; };
  }, [open, canReadModules, courseId]);

  const courseBatches = useMemo(() => batches.filter((batch) => String(batch.courseId) === values.courseId), [batches, values.courseId]);
  const set = (key: keyof Values) => (value: string) => setValues((prev) => ({ ...prev, [key]: value }));

  const validate = (): Errors => {
    const next: Errors = {};
    const title = values.title.trim();
    if (title.length < 2) next.title = "Enter a title of at least 2 characters.";
    else if (title.length > 200) next.title = "Keep the title within 200 characters.";
    if (values.description.length > 2000) next.description = "Keep the description within 2000 characters.";
    const url = values.externalUrl.trim();
    if (!url) next.externalUrl = "Enter the link trainees should open.";
    else if (url.length > 2000) next.externalUrl = "The link is too long (2000 characters at most).";
    else if (!isHttpUrl(url)) next.externalUrl = "Enter a full address starting with http:// or https://.";
    if (!editing) {
      if (!values.courseId) next.courseId = "Choose the course first.";
      if (!values.batchId && !platform) next.batchId = "Choose the batch that will see this material.";
    }
    return next;
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    try {
      const shared = {
        title: values.title.trim(), type: values.type, externalUrl: values.externalUrl.trim(),
        ...(values.description.trim() ? { description: values.description.trim() } : {}),
        ...(values.courseModuleId ? { courseModuleId: values.courseModuleId } : {}),
      };
      if (editing) {
        await mutate("put", `/materials/${encodeURIComponent(String(row!.id))}`, { ...shared, status: values.status });
        toast.success("Material saved.");
      } else {
        // Course is derived from the batch on the server, so only a platform caller without a batch sends courseId.
        await mutate("post", "/materials", { ...shared, ...(values.batchId ? { batchId: values.batchId } : { courseId: values.courseId }) });
        toast.success("Material added.");
      }
      onClose();
    } catch (cause) {
      const parsed = parseApiError(cause, "Unable to save this material.");
      const mapped: Errors = {};
      for (const key of ["title", "description", "type", "courseId", "batchId", "courseModuleId", "externalUrl", "status"] as const) if (parsed.fieldErrors[key]) mapped[key] = parsed.fieldErrors[key];
      setErrors({ ...mapped, form: parsed.message });
    } finally { setSaving(false); }
  };

  const select = "h-control w-full rounded-lg border border-input bg-card px-3 text-control focus-visible:outline-none focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-60";
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next && !saving) onClose(); }}>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-[680px] p-0 flex flex-col">
        <form onSubmit={submit} noValidate className="flex flex-col flex-1 overflow-hidden">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit material" : "Add link material"}</DialogTitle>
            <DialogDescription>Trainees open the link you add. File upload is not available yet.</DialogDescription>
          </DialogHeader>

          <DialogBody className="space-y-5">
            {errors.form && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-control text-destructive">{errors.form}</p>}
            {optionsError && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-control text-destructive">{optionsError}</p>}

            <FormSection title="Basic information">
              <Field id="m-title" label="Title" required error={errors.title} className="sm:col-span-2">
                {(p) => <Input id={p.id} aria-describedby={p.describedBy} aria-invalid={p.invalid} error={p.invalid} maxLength={200} value={values.title} onChange={(e) => set("title")(e.target.value)} />}
              </Field>
              <Field id="m-url" label="Link" required error={errors.externalUrl} className="sm:col-span-2">
                {(p) => <Input id={p.id} type="url" inputMode="url" aria-describedby={p.describedBy} aria-invalid={p.invalid} error={p.invalid} placeholder="https://" value={values.externalUrl} onChange={(e) => set("externalUrl")(e.target.value)} />}
              </Field>
              <Field id="m-type" label="Type">
                {(p) => <select id={p.id} aria-describedby={p.describedBy} aria-invalid={p.invalid ? true : undefined} className={select} value={values.type} onChange={(e) => set("type")(e.target.value)}>{TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</select>}
              </Field>
              {editing && (
                <Field id="m-status" label="Status" hint="Archived materials are hidden from trainees.">
                  {(p) => <select id={p.id} aria-describedby={p.describedBy} aria-invalid={p.invalid ? true : undefined} className={select} value={values.status} onChange={(e) => set("status")(e.target.value)}><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option><option value="ARCHIVED">Archived</option></select>}
                </Field>
              )}
            </FormSection>

            <FormSection title="Course and batch" description={editing ? "Course and batch cannot be changed after creation." : "Assign to a course and cohort."}>
              {editing ? (
                <>
                  <div className="space-y-1"><p className="text-label text-muted-foreground">Course</p><p className="text-control font-medium text-foreground">{String(row?.courseName ?? "—")}</p></div>
                  <div className="space-y-1"><p className="text-label text-muted-foreground">Batch</p><p className="text-control font-medium text-foreground">{String(row?.batchName ?? "All batches of the course")}</p></div>
                </>
              ) : (
                <>
                  <Field id="m-course" label="Course" required error={errors.courseId} hint="Used to find the batch.">
                    {(p) => <select id={p.id} aria-describedby={p.describedBy} aria-invalid={p.invalid ? true : undefined} className={select} value={values.courseId} onChange={(e) => setValues((prev) => ({ ...prev, courseId: e.target.value, batchId: "", courseModuleId: "" }))}><option value="">Select a course</option>{courses.map((c) => <option key={String(c.id)} value={String(c.id)}>{String(c.name)}</option>)}</select>}
                  </Field>
                  <Field id="m-batch" label="Batch" required={!platform} error={errors.batchId} hint={values.courseId && courseBatches.length === 0 ? "No batch of this course is assigned to you." : platform ? "Leave empty to share with every batch of the course." : undefined}>
                    {(p) => <select id={p.id} aria-describedby={p.describedBy} aria-invalid={p.invalid ? true : undefined} disabled={!values.courseId} className={select} value={values.batchId} onChange={(e) => set("batchId")(e.target.value)}><option value="">{values.courseId ? "Select a batch" : "Choose a course first"}</option>{courseBatches.map((b) => <option key={String(b.id)} value={String(b.id)}>{String(b.code)} · {String(b.name)}</option>)}</select>}
                  </Field>
                </>
              )}
              {canReadModules && (
                <Field id="m-module" label="Module" error={errors.courseModuleId} hint={values.courseId && modules.length === 0 ? "No modules yet. It will be listed under course resources." : "Optional"}>
                  {(p) => <select id={p.id} aria-describedby={p.describedBy} aria-invalid={p.invalid ? true : undefined} disabled={modules.length === 0} className={select} value={values.courseModuleId} onChange={(e) => set("courseModuleId")(e.target.value)}><option value="">No module</option>{modules.map((m) => <option key={String(m.id)} value={String(m.id)}>{String(m.sequence)}. {String(m.title)}</option>)}</select>}
                </Field>
              )}
            </FormSection>

            <FormSection title="Description">
              <Field id="m-desc" label="Description" error={errors.description} className="sm:col-span-2">
                {(p) => <Textarea id={p.id} aria-describedby={p.describedBy} aria-invalid={p.invalid} error={p.invalid} rows={3} className="min-h-[64px]" maxLength={2000} value={values.description} onChange={(e) => set("description")(e.target.value)} />}
              </Field>
            </FormSection>
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
            <Button type="submit" isLoading={saving} disabled={saving}>{editing ? "Save changes" : "Add material"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
