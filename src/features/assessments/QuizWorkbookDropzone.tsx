"use client";

import React, { useRef, useState } from "react";
import { FileSpreadsheet, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { formatFileSize } from "@/components/ui/FileDropzone";
import { cn } from "@/lib/utils";

const MAX_QUIZ_FILE_BYTES = 10 * 1024 * 1024;

interface QuizWorkbookDropzoneProps {
  file: File | null;
  disabled?: boolean;
  error?: string;
  onFileSelected: (file: File) => void;
  onError: (message: string) => void;
  onRemove: () => void;
}

/**
 * Compact .xlsx workbook upload control for Step 2 of the Create Quiz modal.
 * Does not render a success state prior to backend submission.
 */
export function QuizWorkbookDropzone({
  file,
  disabled = false,
  error,
  onFileSelected,
  onError,
  onRemove,
}: QuizWorkbookDropzoneProps) {
  const [isDragOver, setIsDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const validateAndSelect = (candidate: File) => {
    if (disabled) return;
    if (candidate.size > MAX_QUIZ_FILE_BYTES) {
      onError(`File size exceeds the allowed limit (${formatFileSize(MAX_QUIZ_FILE_BYTES)}).`);
      return;
    }
    if (!candidate.name.toLowerCase().endsWith(".xlsx")) {
      onError("Only .xlsx workbooks matching the official quiz template are supported.");
      return;
    }
    onError("");
    onFileSelected(candidate);
  };

  const handleDrop = (event: React.DragEvent) => {
    event.preventDefault();
    setIsDragOver(false);
    const dropped = event.dataTransfer.files?.[0];
    if (dropped) validateAndSelect(dropped);
  };

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const picked = event.target.files?.[0];
    if (picked) validateAndSelect(picked);
    event.target.value = "";
  };

  const openPicker = () => {
    if (!disabled) inputRef.current?.click();
  };

  return (
    <div className="space-y-1.5">
      <input
        ref={inputRef}
        type="file"
        accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        onChange={handleInputChange}
        disabled={disabled}
        className="hidden"
      />

      {file ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled) setIsDragOver(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            setIsDragOver(false);
          }}
          onDrop={handleDrop}
          className={cn(
            "flex flex-wrap items-center justify-between gap-3 rounded-[6px] border px-3.5 py-2.5 transition-colors duration-150",
            isDragOver
              ? "border-[#DE896A] bg-[#FDF3F0]"
              : error
                ? "border-destructive/50 bg-destructive/5"
                : "border-[#E5E7EB] bg-[#FAFAFA]"
          )}
        >
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <FileSpreadsheet className="h-5 w-5 shrink-0 text-[#DE896A]" aria-hidden="true" />
            <div className="min-w-0">
              <p className="truncate text-[13px] font-medium leading-[18px] text-[#142B49]" title={file.name}>
                {file.name}
              </p>
              <p className="text-[12px] font-normal leading-4 text-[#64748B] tabular-nums">
                {formatFileSize(file.size)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={openPicker}
              className="h-7 rounded-[6px] px-2.5 text-[12px] font-medium text-[#142B49]"
            >
              <RefreshCw className="mr-1 h-3 w-3" aria-hidden="true" />
              Replace
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled}
              onClick={() => {
                if (inputRef.current) inputRef.current.value = "";
                onRemove();
              }}
              className="h-7 rounded-[6px] px-2 text-[12px] font-medium text-[#64748B] hover:bg-red-50 hover:text-red-600"
            >
              <Trash2 className="mr-1 h-3 w-3" aria-hidden="true" />
              Remove
            </Button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={disabled}
          onClick={openPicker}
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled) setIsDragOver(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            setIsDragOver(false);
          }}
          onDrop={handleDrop}
          className={cn(
            "group flex min-h-[100px] w-full cursor-pointer flex-col items-center justify-center rounded-[8px] border border-dashed px-4 py-4 text-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-60",
            isDragOver
              ? "border-[#DE896A] bg-[#FDF3F0]"
              : error
                ? "border-destructive/60 bg-destructive/5"
                : "border-[#CBD5E1] bg-[#FAFAFA] hover:border-[#DE896A]/70 hover:bg-[#FFF8F5]"
          )}
        >
          <FileSpreadsheet
            className={cn(
              "h-6 w-6 transition-colors duration-150",
              isDragOver ? "text-[#DE896A]" : "text-[#64748B] group-hover:text-[#DE896A]"
            )}
            aria-hidden="true"
          />
          <p className="mt-1.5 text-[13px] font-medium leading-[18px] text-[#142B49]">
            Choose a file or drag and drop
          </p>
          <p className="mt-0.5 text-[12px] font-normal leading-4 text-[#64748B]">
            Excel (.xlsx) · Maximum 10 MB
          </p>
        </button>
      )}

      {error && (
        <p role="alert" className="text-[12px] font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
