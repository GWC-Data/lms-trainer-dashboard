"use client";

import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { AlertCircle, FileText, Link2, Lock, RefreshCw, Trash2, Undo2 } from "lucide-react";
import { FileInfoRow } from "@/components/forms/AttachmentField";
import { FormCard } from "@/components/forms/FormCard";
import { Button } from "@/components/ui/Button";
import { formatFileSize } from "@/components/ui/FileDropzone";
import { Input } from "@/components/ui/Input";
import { mutate, uploadMultipart } from "@/features/workspace/api";
import { apiErrorMessage } from "@/lib/apiErrors";
import { DOCUMENT_ACCEPTED_EXTENSIONS, MAX_DOCUMENT_BYTES, iconForDocumentFile, validateDocumentFile } from "@/lib/documentUpload";
import type { ModuleAttachment } from "@/services/pages/modules";

interface Draft {
  link: string;
  newFile: File | null;
  removeFile: boolean;
  error?: string;
}

export interface ModuleAttachmentsHandle {
  validate: () => boolean;
  save: () => Promise<string | null>;
}

const SHARED_NOTE = "Shared material: managed by the owner";
const USED_NOTE = "Trainees have already used this material, so it cannot be removed. Replace it instead.";
const EMPTY_NOTE = "No file or link left: this attachment will be deleted when you save.";

const isHttpUrl = (value: string) => {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
};

const initialDraft = (row: ModuleAttachment): Draft => ({ link: row.externalUrl ?? "", newFile: null, removeFile: false });

const draftsFor = (rows: ModuleAttachment[]): Record<string, Draft> =>
  Object.fromEntries(rows.map((row) => [row.id, initialDraft(row)]));

const ModuleAttachmentsEditor = forwardRef<
  ModuleAttachmentsHandle,
  { attachments: ModuleAttachment[]; disabled?: boolean; onDirtyChange?: (dirty: boolean) => void }
>(function ModuleAttachmentsEditor({ attachments: rows, disabled, onDirtyChange }, ref) {
  const [syncedRows, setSyncedRows] = useState(rows);
  const [drafts, setDrafts] = useState<Record<string, Draft>>(() => draftsFor(rows));
  const pickFor = useRef<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  if (rows !== syncedRows) {
    setSyncedRows(rows);
    setDrafts(draftsFor(rows));
  }

  const view = useCallback(
    (row: ModuleAttachment) => {
      const draft = drafts[row.id] ?? initialDraft(row);
      const hasFile = row.hasFile === true;
      const fileAfter = Boolean(draft.newFile) || (hasFile && !draft.removeFile);
      const linkAfter = draft.link.trim().length > 0;
      const changed = Boolean(draft.newFile) || draft.removeFile || draft.link.trim() !== (row.externalUrl ?? "").trim();
      return { draft, hasFile, fileAfter, linkAfter, emptyAfter: !fileAfter && !linkAfter, changed };
    },
    [drafts]
  );

  const dirty = useMemo(() => rows.some((row) => row.canManage && view(row).changed), [rows, view]);
  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);

  const patch = (id: string, next: Partial<Draft>) =>
    setDrafts((prev) => ({ ...prev, [id]: { ...(prev[id] ?? { link: "", newFile: null, removeFile: false }), error: undefined, ...next } }));

  useImperativeHandle(ref, () => ({
    validate: () => {
      let ok = true;
      const next: Record<string, Draft> = { ...drafts };
      for (const row of rows) {
        if (!row.canManage) continue;
        const v = view(row);
        let error: string | undefined;
        const url = v.draft.link.trim();
        if (url && (url.length > 2000 || !isHttpUrl(url))) error = "Enter a valid URL starting with http:// or https://.";
        else if (v.emptyAfter && v.changed && row.inUse) error = USED_NOTE;
        if (error) {
          ok = false;
          next[row.id] = { ...v.draft, error };
        }
      }
      if (!ok) setDrafts(next);
      return ok;
    },
    save: async () => {
      for (const row of rows) {
        if (!row.canManage) continue;
        const v = view(row);
        if (!v.changed) continue;
        const url = `/materials/${encodeURIComponent(row.id)}`;
        const link = v.draft.link.trim();
        const initialLink = (row.externalUrl ?? "").trim();
        try {
          if (v.emptyAfter) {
            await mutate("delete", url);
          } else if (v.draft.newFile) {
            const formData = new FormData();
            formData.append("file", v.draft.newFile);
            if (link) formData.append("externalUrl", link);
            if (initialLink && !link) formData.append("removeLink", "true");
            await uploadMultipart(url, formData, undefined, undefined, "put");
          } else {
            await mutate("put", url, {
              ...(link && link !== initialLink ? { externalUrl: link } : {}),
              ...(initialLink && !link ? { removeLink: true } : {}),
              ...(v.hasFile && v.draft.removeFile ? { removeFile: true } : {}),
            });
          }
        } catch (cause) {
          const message = apiErrorMessage(cause, `Could not update "${row.title || "attachment"}".`);
          return `${row.title || "Attachment"}: ${message}`;
        }
      }
      return null;
    },
  }));

  const choose = (id: string) => {
    pickFor.current = id;
    fileInput.current?.click();
  };

  const onPicked = (candidate: File | null) => {
    const id = pickFor.current;
    pickFor.current = null;
    if (!candidate || !id) return;
    const message = validateDocumentFile(candidate);
    if (message) patch(id, { error: message });
    else patch(id, { newFile: candidate, removeFile: false });
  };

  const body =
    rows.length === 0 ? (
      <p className="text-[13px] text-[#64748B]">No documents or links are attached to this module.</p>
    ) : (
      <ul className="space-y-3">
        {rows.map((row) => {
          const id = row.id;
          const title = row.title || "Untitled material";
          if (!row.canManage) {
            return (
              <li key={id} className="flex items-center gap-2 rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] p-3">
                <Lock className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-[#475569]" title={title}>
                  {title}
                </span>
                <span className="shrink-0 text-[12px] text-[#64748B]">{SHARED_NOTE}</span>
              </li>
            );
          }
          const v = view(row);
          const { draft } = v;
          const showLink = Boolean((row.externalUrl ?? "").trim()) || draft.link.trim().length > 0;
          const problem = draft.error ?? (v.emptyAfter && v.changed ? EMPTY_NOTE : undefined);
          const NewIcon = draft.newFile ? iconForDocumentFile(draft.newFile) : FileText;
          return (
            <li key={id} className="space-y-2.5 rounded-[6px] border border-[#E5E7EB] bg-white p-3">
              <p className="truncate text-[13px] font-semibold text-[#142B49]" title={title}>
                {title}
              </p>

              {(v.hasFile || draft.newFile) && (
                <div className="rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] p-2.5">
                  {draft.newFile ? (
                    <FileInfoRow
                      name={draft.newFile.name}
                      detail={`${formatFileSize(draft.newFile.size)} · ${v.hasFile ? "Replaces the current document when you save" : "Attached when you save"}`}
                      icon={NewIcon}
                    >
                      <div className="flex shrink-0 items-center gap-2">
                        <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => choose(id)} className="gap-1.5">
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                          Choose another
                        </Button>
                        <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => patch(id, { newFile: null })} className="gap-1.5">
                          <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Keep current
                        </Button>
                      </div>
                    </FileInfoRow>
                  ) : draft.removeFile ? (
                    <FileInfoRow name={`${row.fileName ?? "Document"} will be removed`} detail="Removed when you save" icon={FileText}>
                      <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => patch(id, { removeFile: false })} className="gap-1.5">
                        <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Undo
                      </Button>
                    </FileInfoRow>
                  ) : (
                    <FileInfoRow
                      name={row.fileName ?? "Attached document"}
                      detail={`${typeof row.sizeBytes === "number" && row.sizeBytes > 0 ? `${formatFileSize(row.sizeBytes)} · ` : ""}Current document`}
                      icon={FileText}
                    >
                      <div className="flex shrink-0 items-center gap-2">
                        <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => choose(id)} className="gap-1.5">
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                          Replace
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={disabled}
                          onClick={() => patch(id, { removeFile: true })}
                          className="gap-1.5 text-[#64748B] hover:border-red-300 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Remove document
                        </Button>
                      </div>
                    </FileInfoRow>
                  )}
                </div>
              )}

              {showLink && (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <div className="relative min-w-0 flex-1">
                      <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" aria-hidden="true" />
                      <Input
                        type="url"
                        inputMode="url"
                        aria-label={`Link for ${title}`}
                        placeholder="https://example.com/resource"
                        disabled={disabled}
                        value={draft.link}
                        onChange={(e) => patch(id, { link: e.target.value })}
                        className="truncate pl-9"
                      />
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={disabled || !draft.link.trim()}
                      onClick={() => patch(id, { link: "" })}
                      className="shrink-0 gap-1.5 text-[#64748B] hover:border-red-300 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Remove link
                    </Button>
                  </div>
                </div>
              )}

              {problem && (
                <p role="alert" className="flex items-start gap-1.5 text-[12px] font-medium leading-4 text-destructive">
                  <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {problem}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    );

  return (
    <FormCard compact id="module-edit-attachments" title="Module attachments">
      <input
        ref={fileInput}
        type="file"
        accept={DOCUMENT_ACCEPTED_EXTENSIONS.join(",")}
        aria-label="Choose a replacement document"
        tabIndex={-1}
        className="hidden"
        onChange={(e) => {
          onPicked(e.target.files?.[0] ?? null);
          e.target.value = "";
        }}
      />
      <p className="text-[12.5px] leading-[18px] text-[#64748B]">
        Replace or remove a document, or edit or clear a link. Changes apply when you save. PDF, Word, PowerPoint, Text or Images, up to{" "}
        {formatFileSize(MAX_DOCUMENT_BYTES)}.
      </p>
      {body}
    </FormCard>
  );
});

export default ModuleAttachmentsEditor;
