"use client";

import { CheckCircle2, Download, FileSpreadsheet, Loader2 } from "lucide-react";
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

function StepHeading({ index, title, hint }: { index: number; title: string; hint?: string }) {
  return (
    <div className="flex items-start gap-2.5">
      <span
        aria-hidden="true"
        className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#F1F5F9] text-[12px] font-semibold tabular-nums text-[#475569]"
      >
        {index}
      </span>
      <div className="min-w-0">
        <h3 className="text-[14px] font-semibold leading-5 text-[#142B49]">{title}</h3>
        {hint && <p className="text-[12.5px] leading-[18px] text-[#64748B]">{hint}</p>}
      </div>
    </div>
  );
}

/** Excel import dialog: (1) download the official template, (2) upload the filled workbook, then confirm. */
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
      <DialogContent className="max-w-[560px]">
        <DialogHeader>
          <DialogTitle className="text-[16px]">Import questions from Excel</DialogTitle>
          <DialogDescription>
            The workbook is only read to extract questions and is not stored.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-5">
          <section aria-label="Download template" className="space-y-2.5">
            <StepHeading
              index={1}
              title="Download template"
              hint="Use the official template. Workbooks in other formats are rejected."
            />
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3.5 py-3">
              <span className="flex min-w-0 items-center gap-2.5 text-[13px] text-[#475569]">
                <FileSpreadsheet className="h-[18px] w-[18px] shrink-0 text-[#64748B]" aria-hidden="true" />
                <span className="min-w-0 truncate font-medium">Quiz_Template.xlsx</span>
              </span>
              <Button
                type="button"
                variant="outline"
                onClick={onDownloadTemplate}
                disabled={downloadingTemplate}
                isLoading={downloadingTemplate}
                className="gap-1.5 bg-white px-3 text-[#142B49] max-sm:w-full"
              >
                {!downloadingTemplate && <Download className="h-4 w-4" aria-hidden="true" />}
                {downloadingTemplate ? "Downloading..." : "Download template"}
              </Button>
            </div>
          </section>

          <section aria-label="Upload workbook" className="space-y-2.5">
            <StepHeading index={2} title="Upload workbook" hint="Add your completed template to validate it." />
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
              <div className="form-reveal flex items-center gap-2 text-[13px] font-medium text-[#64748B]" role="status">
                <Loader2 className="h-4 w-4 animate-spin text-[#DE896A]" aria-hidden="true" />
                <span>Validating workbook questions...</span>
              </div>
            )}

            {!parsing && !error && readySummary && excelErrors.length === 0 && (
              <div className="form-reveal flex items-center gap-2 text-[13px] font-medium text-emerald-700" role="status">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{readySummary}. Choose Import questions to add them.</span>
              </div>
            )}

            {error && !parsing && (
              <p role="alert" className="form-reveal text-[13px] font-medium text-destructive">
                {error}
              </p>
            )}

            {excelErrors.length > 0 && (
              <div
                role="alert"
                className="form-reveal max-h-40 space-y-1 overflow-y-auto rounded-[6px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[12.5px] text-red-700"
              >
                <p className="font-semibold">Workbook validation errors:</p>
                <ul className="list-disc space-y-0.5 pl-4">
                  {excelErrors.map((msg, idx) => (
                    <li key={idx}>{msg}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        </DialogBody>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={parsing}
            className="min-w-[88px] px-4"
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={onImport}
            disabled={!canImport || parsing}
            className="min-w-[88px] px-4 disabled:border disabled:border-[#CBD5E1] disabled:bg-[#E2E8F0] disabled:text-[#475569] disabled:opacity-100"
          >
            Import questions
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
