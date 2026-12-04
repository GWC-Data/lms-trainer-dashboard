"use client";

import { useRef, useState, type ComponentType, type DragEvent, type ReactNode } from "react";
import { RefreshCw, Trash2, UploadCloud } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { formatFileSize } from "@/components/ui/FileDropzone";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type IconType = ComponentType<{ className?: string }>;

/** Compact file chip: icon tile, name (truncated, full name on hover) and a one-line detail. Also used for stored files. */
export function FileInfoRow({
  name,
  detail,
  icon: Icon,
  children,
}: {
  name: string;
  detail: string;
  icon: IconType;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[6px] border border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]"
        aria-hidden="true"
      >
        <Icon className="h-[18px] w-[18px] stroke-[1.75]" />
      </span>
      <div className="min-w-0 flex-1 basis-44">
        <p className="truncate text-[14px] font-medium leading-5 text-[#141413] [overflow-wrap:anywhere]" title={name}>
          {name}
        </p>
        <p className="mt-0.5 text-[12px] leading-4 text-[#64748B]">{detail}</p>
      </div>
      {children}
    </div>
  );
}

/**
 * Compact attachment upload shared by the Trainer forms. Validation stays with the caller (`onFile` receives the raw
 * candidate); this component owns the picker, drag-and-drop, the selected-file row and the remove action.
 */
export function AttachmentField({
  id,
  label,
  required,
  optional,
  file,
  existing,
  hint,
  fileIcon,
  onFile,
  onRemove,
  saving,
  uploadProgress,
  error,
  accept,
  supportedText,
  savingLabel = "Saving…",
  dropzone = false,
}: {
  id: string;
  label: string;
  required?: boolean;
  optional?: boolean;
  file: File | null;
  /** A file already stored on the record (edit mode); shown until a replacement is chosen. Not removable here. */
  existing?: { name: string; sizeBytes?: number | null } | null;
  /** Helper text under the control (hidden while an error is shown). */
  hint?: string;
  fileIcon: IconType;
  onFile: (candidate: File | null) => void;
  onRemove: () => void;
  saving: boolean;
  uploadProgress: number;
  error?: string;
  accept: string[];
  supportedText: string;
  savingLabel?: string;
  /** Empty state as a centred dropzone (icon, drag-and-drop text, Browse button, supported types). */
  dropzone?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragOver(false);
    if (saving) return;
    onFile(event.dataTransfer.files?.[0] ?? null);
  };

  const stored = !file && existing ? existing : null;
  const hasItem = Boolean(file || stored);
  const detail = file
    ? `${formatFileSize(file.size)} · ${saving ? (uploadProgress < 100 ? `Uploading ${uploadProgress}%` : savingLabel) : "Ready to upload"}`
    : stored
      ? `${stored.sizeBytes ? `${formatFileSize(stored.sizeBytes)} · ` : ""}Current attachment`
      : supportedText;

  return (
    <div className="space-y-1.5">
      <Label htmlFor={`${id}-browse`} className="flex items-center gap-1.5 text-[13px] font-medium leading-[18px] text-[#142B49]">
        <span>
          {label}
          {required && <span className="ml-0.5 text-[#DE896A]">*</span>}
        </span>
        {optional && <span className="text-[11.5px] font-normal text-[#64748B]">(optional)</span>}
      </Label>
      <input
        id={id}
        ref={inputRef}
        type="file"
        accept={accept.join(",")}
        disabled={saving}
        aria-label={label}
        tabIndex={-1}
        className="hidden"
        onChange={(e) => {
          onFile(e.target.files?.[0] ?? null);
          e.target.value = "";
        }}
      />
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!saving) setDragOver(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          setDragOver(false);
        }}
        onDrop={onDrop}
        className={cn(
          "rounded-[6px] border p-3.5 transition-[border-color,background-color,box-shadow] duration-150 motion-reduce:transition-none",
          "focus-within:border-[#DE896A] focus-within:ring-2 focus-within:ring-[#DE896A]/15",
          hasItem
            ? "border-solid border-[#E5E7EB] bg-[#F8FAFC]"
            : dragOver
              ? "border-dashed border-[#DE896A] bg-[#FDF3F0] ring-2 ring-[#DE896A]/20"
              : error
                ? "border-dashed border-destructive bg-red-50/40"
                : "border-dashed border-[#CBD5E1] bg-white hover:border-[#DE896A]/60 hover:bg-[#FDF8F6]"
        )}
      >
        <div key={file ? "file" : stored ? "stored" : "empty"} className="form-reveal">
        {dropzone && !hasItem ? (
          <div className="flex flex-col items-center gap-2 px-2 py-5 text-center">
            <span
              aria-hidden="true"
              className="flex h-11 w-11 items-center justify-center rounded-full bg-[#FDF3F0] text-[#DE896A]"
            >
              <UploadCloud className="h-5 w-5 stroke-[1.75]" />
            </span>
            <p className="text-[14px] font-medium leading-5 text-[#1F2937]">Drag and drop a file here</p>
            <Button
              id={`${id}-browse`}
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => inputRef.current?.click()}
              className="gap-1.5 active:translate-y-px max-sm:min-h-11"
            >
              <UploadCloud className="h-4 w-4" aria-hidden="true" />
              Browse files
            </Button>
            <p className="max-w-full break-words text-[12px] leading-4 text-[#64748B]">{supportedText}</p>
          </div>
        ) : (
        <FileInfoRow
          name={file ? file.name : stored ? stored.name : "Drag and drop a file here"}
          detail={detail}
          icon={hasItem ? fileIcon : UploadCloud}
        >
          {!saving && (
            <div className="flex shrink-0 items-center gap-2">
              <Button id={`${id}-browse`} type="button" variant="outline" onClick={() => inputRef.current?.click()} className="gap-1.5 active:translate-y-px">
                {hasItem ? <RefreshCw className="h-4 w-4" aria-hidden="true" /> : <UploadCloud className="h-4 w-4" aria-hidden="true" />}
                {hasItem ? "Replace file" : "Browse files"}
              </Button>
              {file && (
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={onRemove}
                  aria-label="Remove selected file"
                  className="text-[#64748B] hover:border-red-300 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </Button>
              )}
            </div>
          )}
        </FileInfoRow>
        )}
        </div>
        {saving && file && (
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-[3px] bg-[#E5E7EB]" aria-hidden="true">
            <div
              className="h-full rounded-[3px] bg-[#DE896A] transition-[width] duration-150 motion-reduce:transition-none"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
        )}
      </div>
      {error ? (
        <p role="alert" className="form-reveal text-[12px] font-medium leading-4 text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p className="text-[12px] leading-4 text-[#64748B]">{hint}</p>
      ) : null}
    </div>
  );
}
