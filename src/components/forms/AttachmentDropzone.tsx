"use client";

import { useRef, useState, type DragEvent } from "react";
import { FileText, RefreshCw, Trash2, UploadCloud } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { formatFileSize } from "@/components/ui/FileDropzone";
import { cn } from "@/lib/utils";

export interface AttachmentDropzoneProps {
  id: string;
  /** Newly selected file (not yet uploaded). */
  file: File | null;
  /** Metadata of a file already stored on the record (edit mode). Shown until a replacement is chosen. */
  existing?: { name: string; sizeBytes?: number | null } | null;
  /** Lower-case extensions with the dot, e.g. [".pdf", ".docx"]. */
  extensions: string[];
  maxBytes: number;
  /** Human readable list of the formats, shown in the drop area. */
  formatsLabel: string;
  disabled?: boolean;
  /** 0-100 while the request carrying the file is in flight, null otherwise. */
  progress?: number | null;
  /** Whether the stored file may be removed (the backend must support it). */
  canRemoveExisting?: boolean;
  onSelect: (file: File) => void;
  onRemove: () => void;
  /** Reported for an invalid pick; the parent shows it (or pass `error` back). */
  onInvalid: (message: string) => void;
  error?: string;
}

/** Compact styled drag-and-drop attachment picker: browse, drag, preview name and size, replace, remove, progress. */
export function AttachmentDropzone({
  id,
  file,
  existing,
  extensions,
  maxBytes,
  formatsLabel,
  disabled,
  progress,
  canRemoveExisting,
  onSelect,
  onRemove,
  onInvalid,
  error,
}: AttachmentDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  const consider = (candidate: File | null) => {
    if (!candidate) return;
    if (candidate.size === 0) return onInvalid("This file appears to be empty. Choose a non-empty file.");
    if (candidate.size > maxBytes) return onInvalid(`The attachment must be ${formatFileSize(maxBytes)} or smaller.`);
    const ext = candidate.name.includes(".") ? `.${candidate.name.split(".").pop()!.toLowerCase()}` : "";
    if (!extensions.includes(ext)) return onInvalid(`Unsupported file format. Allowed: ${formatsLabel}.`);
    onSelect(candidate);
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setOver(false);
    if (!disabled) consider(event.dataTransfer.files?.[0] ?? null);
  };

  const shown = file ? { name: file.name, size: file.size, current: false } : existing ? { name: existing.name, size: existing.sizeBytes ?? undefined, current: true } : null;
  const browse = () => {
    if (!disabled) inputRef.current?.click();
  };

  return (
    <div className="space-y-1.5">
      <input
        ref={inputRef}
        id={id}
        type="file"
        accept={extensions.join(",")}
        disabled={disabled}
        className="hidden"
        onChange={(e) => {
          consider(e.target.files?.[0] ?? null);
          e.target.value = "";
        }}
      />

      {!shown ? (
        <div
          role="button"
          tabIndex={0}
          aria-label="Upload attachment"
          onClick={browse}
          onKeyDown={(e) => {
            if ((e.key === "Enter" || e.key === " ") && !disabled) {
              e.preventDefault();
              browse();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled) setOver(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            setOver(false);
          }}
          onDrop={onDrop}
          className={cn(
            "flex cursor-pointer flex-col items-center justify-center rounded-[8px] border border-dashed min-h-[112px] px-4 py-3 text-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] motion-reduce:transition-none",
            over ? "border-[#DE896A] bg-[#FDF3F0]" : error ? "border-red-300 bg-red-50/40" : "border-[#CBD5E1] bg-white hover:border-[#DE896A]/70 hover:bg-[#FDF3F0]/40"
          )}
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]" aria-hidden="true">
            <UploadCloud className="h-4 w-4" />
          </span>
          <p className="mt-2 text-[13px] font-medium text-[#142B49]">
            Drag and drop your file here, or <span className="font-semibold text-[#8C4438] underline underline-offset-2">browse</span>
          </p>
          <p className="mt-1 text-[12px] leading-4 text-[#64748B]">
            {formatsLabel} · Max {formatFileSize(maxBytes)}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5 rounded-[8px] border border-[#E5E7EB] bg-[#F8FAFC] p-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-1 items-start gap-2.5">
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] border border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]" aria-hidden="true">
                <FileText className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="break-all text-[13px] font-medium leading-[18px] text-[#142B49]" title={shown.name}>
                  {shown.name}
                </p>
                <p className="mt-0.5 text-[12px] tabular-nums text-[#64748B]">
                  {shown.size ? `${formatFileSize(shown.size)} · ` : ""}
                  {shown.current ? "Current attachment" : "Ready to upload"}
                </p>
              </div>
            </div>
            {!disabled && (
              <div className="flex shrink-0 items-center gap-1">
                <Button type="button" variant="outline" size="sm" onClick={browse} className="h-8 gap-1 rounded-[6px] px-2.5 text-[12px]">
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  Replace
                </Button>
                {(file || canRemoveExisting) && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={onRemove}
                    aria-label={file ? "Remove selected file" : "Remove attachment"}
                    className="h-8 w-8 rounded-[6px] text-[#64748B] hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                )}
              </div>
            )}
          </div>

          {typeof progress === "number" && file && (
            <div className="space-y-1.5" role="status" aria-live="polite">
              <div className="flex items-center justify-between text-[12px] text-[#64748B]">
                <span>{progress < 100 ? "Uploading file…" : "Saving…"}</span>
                <span className="font-medium tabular-nums text-[#142B49]">{progress}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E5E7EB]">
                <div className="h-full rounded-full bg-[#DE896A] transition-[width] duration-150 motion-reduce:transition-none" style={{ width: `${progress}%` }} />
              </div>
            </div>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="text-helper font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
