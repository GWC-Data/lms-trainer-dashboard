"use client";

import React, { useRef, useState } from "react";
import { UploadCloud, FileCheck2 } from "lucide-react";
import { cn } from "@/lib/utils";

export interface FileDropzoneProps {
  accept?: Record<string, string[]>;
  file: File | null;
  onFileSelected: (file: File) => void;
  hint?: string;
  error?: string;
  onError?: (err: string) => void;
  maxSize?: number;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function FileDropzone({
  accept,
  file,
  onFileSelected,
  hint = "PDF, Word, Excel, PowerPoint, Text up to 50MB",
  error,
  onError,
  maxSize = 50 * 1024 * 1024,
}: FileDropzoneProps) {
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const acceptedExtensions = accept
    ? Object.values(accept).flat().map((e) => e.toLowerCase())
    : [".pdf", ".docx", ".doc", ".xlsx", ".xls", ".pptx", ".ppt", ".txt", ".csv"];

  const validateAndSelectFile = (selectedFile: File) => {
    if (selectedFile.size > maxSize) {
      const msg = `File size exceeds the allowed limit (${formatFileSize(maxSize)}).`;
      onError?.(msg);
      return;
    }

    const ext = `.${selectedFile.name.split(".").pop()?.toLowerCase()}`;
    if (!acceptedExtensions.includes(ext)) {
      const msg = "Unsupported file format. Please upload PDF, Word, PowerPoint, Excel, or Text.";
      onError?.(msg);
      return;
    }

    onError?.("");
    onFileSelected(selectedFile);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      validateAndSelectFile(e.dataTransfer.files[0]);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      validateAndSelectFile(e.target.files[0]);
    }
  };

  return (
    <div className="space-y-1.5">
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center rounded-[8px] border-2 border-dashed p-6 text-center transition-colors",
          isDragOver
            ? "border-[#DE896A] bg-[#FDF3F0]"
            : file
            ? "border-emerald-300 bg-emerald-50/40"
            : error
            ? "border-red-300 bg-red-50/40"
            : "border-[#E5E7EB] bg-[#FDF3F0] hover:border-[#DE896A]/60 hover:bg-[#FDF3F0]"
        )}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept={acceptedExtensions.join(",")}
          onChange={handleInputChange}
          className="hidden"
        />

        {file ? (
          <>
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
              <FileCheck2 className="h-6 w-6" />
            </div>
            <p className="mt-2 text-xs font-semibold text-[#233047] line-clamp-1">
              {file.name}
            </p>
            <p className="text-[11px] text-[#8C7A70]">{formatFileSize(file.size)}</p>
            <p className="mt-1 text-[11px] font-medium text-[#DE896A]">
              Click or drag to replace
            </p>
          </>
        ) : (
          <>
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#FDF3F0] text-[#DE896A]">
              <UploadCloud className="h-6 w-6" />
            </div>
            <p className="mt-2 text-xs font-semibold text-[#233047]">
              Click to select or drag and drop a file
            </p>
            <p className="mt-0.5 text-[11px] text-[#8C7A70]">{hint}</p>
          </>
        )}
      </div>

      {error && <p className="text-xs text-red-500">{error}</p>}
    </div>
  );
}
