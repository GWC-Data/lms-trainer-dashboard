"use client";

import { Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/Dialog";
import { QuizWorkbookDropzone } from "./QuizWorkbookDropzone";

interface QuizImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  file: File | null;
  parsing: boolean;
  error: string;
  excelErrors: string[];
  /** Summary of parsed questions that will be added when the trainer confirms. */
  readySummary?: string;
  downloadingTemplate: boolean;
  onDownloadTemplate: () => void;
  onFileSelected: (file: File) => void;
  onFileError: (message: string) => void;
  onRemove: () => void;
  canImport: boolean;
  onImport: () => void;
}

/** Compact Excel import dialog: template download, dropzone, validation results, confirm. */
export function QuizImportDialog({
  open,
  onOpenChange,
  file,
  parsing,
  error,
  excelErrors,
  readySummary,
  downloadingTemplate,
  onDownloadTemplate,
  onFileSelected,
  onFileError,
  onRemove,
  canImport,
  onImport,
}: QuizImportDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => !parsing && onOpenChange(next)}>
      <DialogContent className="max-w-[520px]">
        <DialogHeader>
          <DialogTitle className="text-[16px]">Import questions from Excel</DialogTitle>
          <DialogDescription>
            Use the official template. The workbook is only read to extract questions and is not stored.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3.5">
          <Button
            type="button"
            variant="outline"
            onClick={onDownloadTemplate}
            disabled={downloadingTemplate}
            isLoading={downloadingTemplate}
            className="h-9 rounded-[6px] px-3 text-[13px] font-medium text-[#142B49]"
          >
            {!downloadingTemplate && <Download className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />}
            {downloadingTemplate ? "Downloading..." : "Download template"}
          </Button>

          <QuizWorkbookDropzone
            file={file}
            disabled={parsing}
            error={error}
            summaryMeta={readySummary}
            onFileSelected={onFileSelected}
            onError={onFileError}
            onRemove={onRemove}
          />

          {parsing && (
            <div className="flex items-center gap-2 text-[12.5px] font-medium text-[#64748B]" role="status">
              <Loader2 className="h-4 w-4 animate-spin text-[#DE896A]" aria-hidden="true" />
              <span>Validating workbook questions...</span>
            </div>
          )}

          {error && !parsing && (
            <p role="alert" className="text-[12.5px] font-medium text-destructive">
              {error}
            </p>
          )}

          {excelErrors.length > 0 && (
            <div
              role="alert"
              className="max-h-40 space-y-1 overflow-y-auto rounded-[6px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[12px] text-red-700"
            >
              <p className="font-semibold">Workbook validation errors:</p>
              <ul className="list-disc space-y-0.5 pl-4">
                {excelErrors.map((msg, idx) => (
                  <li key={idx}>{msg}</li>
                ))}
              </ul>
            </div>
          )}
        </DialogBody>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={parsing}
            className="h-9 rounded-[6px] px-3.5 text-[13px]"
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={onImport}
            disabled={!canImport || parsing}
            className="h-9 rounded-[6px] px-4 text-[13px] font-medium"
          >
            Import questions
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
