"use client";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/textarea";
import { DropdownSelect } from "@/components/ui/Select";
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
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [loadingModules, setLoadingModules] = useState(false);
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
    setLoadingOptions(true);
    Promise.all([listAll("/courses"), listAll("/batches")])
      .then(([c, b]) => { if (!cancelled) { setCourses(c); setBatches(b); setOptionsError(""); } })
      .catch((cause) => { if (!cancelled) setOptionsError(parseApiError(cause, "Unable to load courses and batches.").message); })
      .finally(() => { if (!cancelled) setLoadingOptions(false); });
    return () => { cancelled = true; };
  }, [open, editing]);

  const courseId = values.courseId;
  useEffect(() => {
    if (!open || !canReadModules || !courseId) { setModules([]); setLoadingModules(false); return; }
    let cancelled = false;
    setLoadingModules(true);
    listAll(`/courses/${encodeURIComponent(courseId)}/modules`)
      .then((rows) => { if (!cancelled) setModules(rows); })
      .catch(() => { if (!cancelled) setModules([]); })
      .finally(() => { if (!cancelled) setLoadingModules(false); });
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

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next && !saving) onClose(); }}>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-[740px] p-0 flex flex-col rounded-2xl border border-[#F3E3D9] bg-white shadow-[0_12px_40px_rgba(16,39,71,0.14)]">
        <form onSubmit={submit} noValidate className="flex flex-col flex-1 overflow-hidden">
          <DialogHeader className="px-6 py-5 border-b border-[#F3E3D9]/80 text-left">
            <DialogTitle className="text-[#102747]">{editing ? "Edit material" : "Add link material"}</DialogTitle>
            <DialogDescription className="text-[#64748B]">Trainees open the link you add. File upload is not available yet.</DialogDescription>
          </DialogHeader>

          <DialogBody className="px-6 py-5 space-y-5 overflow-y-auto [&::-webkit-scrollbar]:hidden [scrollbar-width:none] [-ms-overflow-style:none]">
            {errors.form && <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 px-3.5 py-2.5 text-control text-destructive">{errors.form}</p>}
            {optionsError && <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 px-3.5 py-2.5 text-control text-destructive">{optionsError}</p>}

            <FormSection title="Basic information">
              <Field id="m-title" label="Title" required error={errors.title} className="sm:col-span-2">
                {(p) => <Input id={p.id} aria-describedby={p.describedBy} aria-invalid={p.invalid} error={p.invalid} maxLength={200} value={values.title} onChange={(e) => set("title")(e.target.value)} className="h-10 rounded-xl border-[#F3E3D9] focus-visible:border-[#FF6500]" />}
              </Field>
              <Field id="m-url" label="Link" required error={errors.externalUrl} className="sm:col-span-2">
                {(p) => <Input id={p.id} type="url" inputMode="url" aria-describedby={p.describedBy} aria-invalid={p.invalid} error={p.invalid} placeholder="https://" value={values.externalUrl} onChange={(e) => set("externalUrl")(e.target.value)} className="h-10 rounded-xl border-[#F3E3D9] focus-visible:border-[#FF6500]" />}
              </Field>
              <Field id="m-type" label="Type" className={editing ? undefined : "sm:col-span-2"}>
                {(p) => (
                  <DropdownSelect
                    id={p.id}
                    describedBy={p.describedBy}
                    invalid={p.invalid}
                    value={values.type}
                    onValueChange={set("type")}
                    options={TYPES}
                    className="h-10 rounded-xl border-[#F3E3D9]"
                  />
                )}
              </Field>
              {editing && (
                <Field id="m-status" label="Status" hint="Archived materials are hidden from trainees.">
                  {(p) => (
                    <DropdownSelect
                      id={p.id}
                      describedBy={p.describedBy}
                      invalid={p.invalid}
                      value={values.status}
                      onValueChange={set("status")}
                      options={[
                        { value: "ACTIVE", label: "Active" },
                        { value: "INACTIVE", label: "Inactive" },
                        { value: "ARCHIVED", label: "Archived" },
                      ]}
                      className="h-10 rounded-xl border-[#F3E3D9]"
                    />
                  )}
                </Field>
              )}
            </FormSection>

            <FormSection title="Course and batch" description={editing ? "Course and batch cannot be changed after creation." : "Assign to a course and cohort."}>
              {editing ? (
                <>
                  <div className="space-y-1"><p className="text-label text-muted-foreground">Course</p><p className="text-control font-medium text-[#102747]">{String(row?.courseName ?? "—")}</p></div>
                  <div className="space-y-1"><p className="text-label text-muted-foreground">Batch</p><p className="text-control font-medium text-[#102747]">{String(row?.batchName ?? "All batches of the course")}</p></div>
                </>
              ) : (
                <>
                  <Field id="m-course" label="Course" required error={errors.courseId} hint="Used to find the batch.">
                    {(p) => (
                      <DropdownSelect
                        id={p.id}
                        describedBy={p.describedBy}
                        invalid={p.invalid}
                        disabled={loadingOptions || courses.length === 0}
                        value={values.courseId}
                        onValueChange={(val) => setValues((prev) => ({ ...prev, courseId: val, batchId: "", courseModuleId: "" }))}
                        placeholder={loadingOptions ? "Loading courses..." : courses.length === 0 ? "No courses assigned" : "Select a course"}
                        options={[
                          { value: "", label: loadingOptions ? "Loading courses..." : courses.length === 0 ? "No courses assigned" : "Select a course" },
                          ...courses.map((c) => ({ value: String(c.id), label: String(c.name) })),
                        ]}
                        className="h-10 rounded-xl border-[#F3E3D9]"
                      />
                    )}
                  </Field>
                  <Field id="m-batch" label="Batch" required={!platform} error={errors.batchId} hint={values.courseId && !loadingOptions && courseBatches.length === 0 ? "No batch of this course is assigned to you." : platform ? "Leave empty to share with every batch of the course." : undefined}>
                    {(p) => (
                      <DropdownSelect
                        id={p.id}
                        describedBy={p.describedBy}
                        invalid={p.invalid}
                        disabled={!values.courseId || loadingOptions || courseBatches.length === 0}
                        value={values.batchId}
                        onValueChange={set("batchId")}
                        placeholder={!values.courseId ? "Choose a course first" : loadingOptions ? "Loading batches..." : courseBatches.length === 0 ? "No batches available" : "Select a batch"}
                        options={[
                          { value: "", label: !values.courseId ? "Choose a course first" : loadingOptions ? "Loading batches..." : courseBatches.length === 0 ? "No batches available" : "Select a batch" },
                          ...courseBatches.map((b) => ({ value: String(b.id), label: `${String(b.code)} · ${String(b.name)}` })),
                        ]}
                        className="h-10 rounded-xl border-[#F3E3D9]"
                      />
                    )}
                  </Field>
                </>
              )}
              {canReadModules && (
                <Field id="m-module" label="Module" error={errors.courseModuleId} hint={values.courseId && !loadingModules && modules.length === 0 ? "No modules yet. It will be listed under course resources." : "Optional"} className="sm:col-span-2">
                  {(p) => (
                    <DropdownSelect
                      id={p.id}
                      describedBy={p.describedBy}
                      invalid={p.invalid}
                      disabled={loadingModules || modules.length === 0}
                      value={values.courseModuleId}
                      onValueChange={set("courseModuleId")}
                      placeholder={loadingModules ? "Loading modules..." : "No module"}
                      options={[
                        { value: "", label: loadingModules ? "Loading modules..." : "No module" },
                        ...modules.map((m) => ({ value: String(m.id), label: `${String(m.sequence)}. ${String(m.title)}` })),
                      ]}
                      className="h-10 rounded-xl border-[#F3E3D9]"
                    />
                  )}
                </Field>
              )}
            </FormSection>

            <FormSection title="Description">
              <Field id="m-desc" label="Description" error={errors.description} className="sm:col-span-2">
                {(p) => <Textarea id={p.id} aria-describedby={p.describedBy} aria-invalid={p.invalid} error={p.invalid} rows={2} className="min-h-[60px] rounded-xl border-[#F3E3D9] focus-visible:border-[#FF6500]" maxLength={2000} value={values.description} onChange={(e) => set("description")(e.target.value)} />}
              </Field>
            </FormSection>
          </DialogBody>

          <DialogFooter className="border-t border-[#F3E3D9]/80 bg-white px-6 py-4 flex items-center justify-end gap-3">
            <Button type="button" variant="outline" onClick={onClose} disabled={saving} className="h-10 rounded-xl border-[#F3E3D9] text-[#102747] hover:bg-[#FFF0E6]">Cancel</Button>
            <Button type="submit" isLoading={saving} disabled={saving} className="h-10 rounded-xl">{editing ? "Save changes" : "Add material"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
