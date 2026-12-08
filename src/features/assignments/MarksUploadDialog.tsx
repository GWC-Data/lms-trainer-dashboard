"use client";

import { useEffect, useState } from "react";
import { Check, Download, FileSpreadsheet, Loader2 } from "lucide-react";
import { AttachmentDropzone } from "@/components/forms/AttachmentDropzone";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/Dialog";
import { formatFileSize } from "@/components/ui/FileDropzone";
import { downloadAuthenticatedFile } from "@/features/workspace/api";
import { apiErrorMessage } from "@/lib/apiErrors";
import { fireThemeAlert, waitForBodyPointerEvents } from "@/lib/confirmDiscard";
import { cn } from "@/lib/utils";
import { marksTemplatePath, previewMarks, saveMarks, type MarksPreview } from "@/services/api/assignmentsApi";

/** Where the dialog's three calls go. Defaults to the classroom assignment given by `assignmentId`; projects pass their own. */
export interface MarksSource {
  templatePath: string;
  preview: (file: File) => Promise<MarksPreview>;
  save: (entries: MarksPreview["entries"]) => Promise<{ saved: number }>;
  /** "assignment" | "project": used in the "no longer exists" message. */
  noun?: string;
}

const MAX_MARKS_FILE_BYTES = 2 * 1024 * 1024;

const OUTCOME_CLASS: Record<string, string> = {
  VALID: "bg-emerald-50 text-emerald-700",
  UNCHANGED: "bg-slate-100 text-slate-600",
  SKIPPED: "bg-amber-50 text-amber-700",
  INVALID: "bg-red-50 text-red-700",
};
const OUTCOME_LABEL: Record<string, string> = {
  VALID: "Will save",
  UNCHANGED: "No change",
  SKIPPED: "Skipped",
  INVALID: "Invalid",
};

type Busy = "" | "template" | "preview" | "save";

/**
 * Compact 3-step Excel bulk marks workflow:
 *   1. Download template
 *   2. Upload completed workbook (drag & drop)
 *   3. Review validated rows & confirm
 */
export function MarksUploadDialog({
  open,
  onClose,
  assignmentId,
  source,
  hasEligibleTrainees,
  onSaved,
  onMissing,
  silent = false,
}: {
  open: boolean;
  onClose: () => void;
  assignmentId: string;
  /** Overrides the default (classroom assignment) endpoints, e.g. for project marks. */
  source?: MarksSource;
  hasEligibleTrainees: boolean;
  /** Called after a successful save with the number of trainees updated. */
  onSaved: (saved: number) => void;
  onMissing?: () => void;
  /** The caller shows its own confirmation (e.g. a toast), so the dialog skips its "Marks saved" alert. */
  silent?: boolean;
}) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<MarksPreview | null>(null);
  const [busy, setBusy] = useState<Busy>("");
  const [downloaded, setDownloaded] = useState(false);
  const [confirmPartialOpen, setConfirmPartialOpen] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setStep(1);
      setFile(null);
      setPreview(null);
      setError("");
      setBusy("");
      setDownloaded(false);
      setConfirmPartialOpen(false);
    }
  }, [open]);

  const marks: MarksSource = source ?? {
    templatePath: marksTemplatePath(assignmentId),
    preview: (file) => previewMarks(assignmentId, file),
    save: (entries) => saveMarks(assignmentId, entries, "EXCEL"),
    noun: "assignment",
  };

  const fail = (cause: unknown, fallback: string) => {
    const status = (cause as { response?: { status?: number } })?.response?.status;
    if (status === 404) {
      setError(`This ${marks.noun ?? "assignment"} no longer exists. It may have been removed together with its course or batch.`);
      onMissing?.();
      return;
    }
    setError(apiErrorMessage(cause, fallback));
  };

  const downloadTemplate = async () => {
    if (busy || !hasEligibleTrainees) return;
    setBusy("template");
    setError("");
    try {
      await downloadAuthenticatedFile(marks.templatePath, "Marks_template.xlsx");
      setDownloaded(true);
      setStep(2);
    } catch (cause) {
      fail(cause, "The template could not be generated.");
    } finally {
      setBusy("");
    }
  };

  const runPreview = async (picked: File) => {
    setFile(picked);
    setPreview(null);
    setError("");
    setBusy("preview");
    try {
      const result = await marks.preview(picked);
      setPreview(result);
      setStep(3);
    } catch (cause) {
      fail(cause, "The file could not be validated.");
    } finally {
      setBusy("");
    }
  };

  const performSave = async () => {
    if (!preview || busy === "save" || preview.entries.length === 0) return;
    setBusy("save");
    setError("");
    try {
      const result = await marks.save(preview.entries);
      setConfirmPartialOpen(false);
      onSaved(result.saved);
      onClose();
      if (silent) return;
      await waitForBodyPointerEvents();
      void fireThemeAlert({
        title: "Marks saved",
        text: `Updated marks for ${result.saved} trainee${result.saved === 1 ? "" : "s"}.`,
        confirmButtonText: "Done",
      });
    } catch (cause) {
      fail(cause, "The marks could not be saved. Nothing was changed.");
    } finally {
      setBusy("");
    }
  };

  const confirm = () => {
    if (!preview || busy || preview.entries.length === 0) return;
    if ((preview.summary?.invalid ?? 0) > 0) {
      setConfirmPartialOpen(true);
      return;
    }
    void performSave();
  };

  const s = preview?.summary;
  const reviewable = Boolean(preview && s && preview.fileErrors.length === 0);
  const canConfirm = step === 3 && reviewable && (preview?.entries.length ?? 0) > 0 && !busy;

  const steps = [
    { id: 1 as const, label: "Download template" },
    { id: 2 as const, label: "Upload Excel" },
    { id: 3 as const, label: "Review & save" },
  ];

  return (
    <Dialog open={open} onOpenChange={(next) => (!next && !busy ? onClose() : undefined)}>
      <DialogContent className="flex max-h-[90dvh] w-[calc(100%-2rem)] flex-col rounded-[8px] bg-white p-0 sm:max-w-[740px]">
        <DialogHeader className="border-b border-[#E5E7EB] px-5 py-4">
          <DialogTitle className="text-[18px] font-semibold text-[#142B49]">
            Upload marks from Excel
          </DialogTitle>
        </DialogHeader>

        <DialogBody className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Compact Horizontal 3-Step Stepper */}
          <nav aria-label="Upload marks steps" className="grid grid-cols-3 items-center gap-2 border-b border-[#F1F5F9] pb-3.5">
            {steps.map((item, idx) => {
              const isCompleted =
                (item.id === 1 && (downloaded || step > 1)) ||
                (item.id === 2 && step > 2 && reviewable) ||
                step > item.id;
              const isCurrent = step === item.id;
              const canJump =
                !busy &&
                (item.id === 1 || item.id === 2 || (item.id === 3 && preview !== null));

              return (
                <div key={item.id} className="flex min-w-0 items-center gap-2">
                  <button
                    type="button"
                    disabled={!canJump}
                    onClick={() => canJump && setStep(item.id)}
                    aria-current={isCurrent ? "step" : undefined}
                    className={cn(
                      "inline-flex min-w-0 items-center gap-2 rounded-[6px] py-0.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]",
                      canJump ? "cursor-pointer" : "cursor-default"
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[12px] font-semibold tabular-nums transition-colors",
                        isCompleted
                          ? "border-[#DE896A] bg-[#DE896A] text-white"
                          : isCurrent
                            ? "border-[#DE896A] bg-[#DE896A] text-white ring-4 ring-[#DE896A]/15"
                            : "border-[#E5E7EB] bg-[#F8FAFC] text-[#64748B]"
                      )}
                    >
                      {isCompleted ? <Check className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" /> : item.id}
                    </span>
                    <span
                      className={cn(
                        "truncate text-[13px]",
                        isCurrent || isCompleted ? "font-semibold text-[#142B49]" : "font-normal text-[#64748B]"
                      )}
                    >
                      {item.label}
                    </span>
                  </button>
                  {idx < steps.length - 1 && (
                    <span
                      aria-hidden="true"
                      className={cn("hidden h-px flex-1 sm:block", step > item.id ? "bg-[#DE896A]" : "bg-[#E5E7EB]")}
                    />
                  )}
                </div>
              );
            })}
          </nav>

          {error && (
            <p role="alert" className="rounded-[6px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-700">
              {error}
            </p>
          )}

          {/* Step 1: Download Template */}
          {step === 1 && (
            <div className="space-y-4 py-1">
              <div className="space-y-1">
                <p className="text-[14px] font-medium text-[#142B49]">
                  Prepare your batch marks sheet
                </p>
                <p className="text-[13px] leading-5 text-[#64748B]">
                  Download the template containing all eligible trainees with{" "}
                  <span className="font-medium text-[#142B49]">Registration number</span>,{" "}
                  <span className="font-medium text-[#142B49]">Trainee name</span>,{" "}
                  <span className="font-medium text-[#142B49]">Marks</span>, and{" "}
                  <span className="font-medium text-[#142B49]">Remarks</span>. Leave Marks blank for no change; 0 is a valid mark.
                </p>
              </div>

              {!hasEligibleTrainees ? (
                <p className="rounded-[6px] border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[13px] text-amber-800">
                  No eligible trainees are enrolled in this batch yet, so a template cannot be generated.
                </p>
              ) : (
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    type="button"
                    onClick={downloadTemplate}
                    isLoading={busy === "template"}
                    disabled={Boolean(busy)}
                    className="h-9 rounded-[6px] px-4 text-[13px] font-medium"
                  >
                    <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />
                    {busy === "template" ? "Preparing template..." : "Download template"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setStep(2)}
                    disabled={Boolean(busy)}
                    className="h-9 rounded-[6px] px-3.5 text-[13px] font-medium"
                  >
                    Already have file
                  </Button>
                </div>
              )}
            </div>
          )}

          {/* Step 2: Upload Completed File */}
          {step === 2 && (
            <div className="space-y-3 py-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[13px] text-[#64748B]">
                  Upload the completed <span className="font-medium text-[#142B49]">.xlsx</span> workbook to preview and validate rows.
                </p>
                {hasEligibleTrainees && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={downloadTemplate}
                    disabled={Boolean(busy)}
                    className="h-7 px-2 text-[12px] font-medium text-[#8C4438] hover:bg-[#FDF3F0] hover:text-[#8C4438]"
                  >
                    Download template again
                  </Button>
                )}
              </div>

              <AttachmentDropzone
                id="marks-excel-upload"
                file={file}
                extensions={[".xlsx"]}
                maxBytes={MAX_MARKS_FILE_BYTES}
                formatsLabel="Excel (.xlsx)"
                disabled={Boolean(busy)}
                error={error}
                onInvalid={setError}
                onSelect={(picked) => void runPreview(picked)}
                onRemove={() => {
                  setFile(null);
                  setPreview(null);
                  setError("");
                }}
              />

              {busy === "preview" && (
                <div className="flex items-center gap-2 text-[13px] text-[#64748B]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#DE896A]" aria-hidden="true" />
                  <span>Validating marks workbook...</span>
                </div>
              )}
            </div>
          )}

          {/* Step 3: Review Validation & Save */}
          {step === 3 && (
            <div className="space-y-3 py-1">
              {file && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3.5 py-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <FileSpreadsheet className="h-4 w-4 shrink-0 text-[#DE896A]" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-medium text-[#142B49]">{file.name}</p>
                      <p className="text-[12px] text-[#64748B] tabular-nums">{formatFileSize(file.size)}</p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={Boolean(busy)}
                    onClick={() => setStep(2)}
                    className="h-8 rounded-[6px] bg-white px-2.5 text-[12px]"
                  >
                    Replace file
                  </Button>
                </div>
              )}

              {preview && preview.fileErrors.length > 0 && (
                <ul
                  role="alert"
                  className="list-disc space-y-0.5 rounded-[6px] border border-red-200 bg-red-50 py-2.5 pl-7 pr-3 text-[12.5px] text-red-700"
                >
                  {preview.fileErrors.map((message) => (
                    <li key={message}>{message}</li>
                  ))}
                </ul>
              )}

              {reviewable && s && preview && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-[#64748B]">
                    <p className="flex flex-wrap gap-x-4 gap-y-1" role="status">
                      <span>
                        <span className="font-semibold tabular-nums text-emerald-700">{s.valid}</span> valid
                      </span>
                      <span>
                        <span className="font-semibold tabular-nums text-amber-700">{s.skipped}</span> skipped
                      </span>
                      <span>
                        <span className="font-semibold tabular-nums text-red-700">{s.invalid}</span> invalid
                      </span>
                      <span>
                        <span className="font-semibold tabular-nums text-[#475569]">{s.unchanged}</span> unchanged
                      </span>
                    </p>
                    {s.invalid > 0 && (
                      <span className="text-[12px] text-[#8C4438]">Invalid rows will be skipped</span>
                    )}
                  </div>

                  <div className="max-h-[260px] overflow-auto rounded-[8px] border border-[#E5E7EB]">
                    <table className="w-full min-w-[540px] border-collapse text-[13px]">
                      <thead className="sticky top-0 border-b border-[#E5E7EB] bg-[#F8FAFC] text-left text-[12px] font-medium text-[#64748B]">
                        <tr className="h-[36px]">
                          <th className="w-[56px] px-3">Row</th>
                          <th className="w-[140px] px-3">Registration no.</th>
                          <th className="px-3">Trainee</th>
                          <th className="w-[84px] px-3 text-center">Marks</th>
                          <th className="px-3">Result</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F5F9]">
                        {preview.rows.map((r) => (
                          <tr key={r.rowNumber} className="h-[42px]">
                            <td className="px-3 tabular-nums text-[#64748B]">{r.rowNumber}</td>
                            <td className="px-3 tabular-nums text-[#142B49]">{r.registrationNumber || "—"}</td>
                            <td className="px-3 font-medium text-[#142B49]">{r.traineeName || "—"}</td>
                            <td className="px-3 text-center tabular-nums font-medium text-[#142B49]">
                              {r.obtainedMarks === null ? "—" : r.obtainedMarks}
                            </td>
                            <td className="px-3 py-1.5">
                              <span
                                className={`inline-flex rounded-[6px] px-2 py-0.5 text-[11.5px] font-medium ${OUTCOME_CLASS[r.outcome]}`}
                              >
                                {OUTCOME_LABEL[r.outcome]}
                              </span>
                              {r.message && <span className="ml-2 text-[12px] text-[#64748B]">{r.message}</span>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </DialogBody>

        <DialogFooter className="border-t border-[#E5E7EB] bg-white px-5 py-3.5 sm:justify-between">
          <div>
            {step > 1 && (
              <Button
                type="button"
                variant="outline"
                onClick={() => setStep(step === 3 ? 2 : 1)}
                disabled={Boolean(busy)}
                className="h-9 rounded-[6px] px-3.5 text-[13px]"
              >
                Back
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={busy === "save"}
              className="h-9 rounded-[6px] px-4 text-[13px]"
            >
              Cancel
            </Button>
            {step === 3 && (
              <Button
                type="button"
                onClick={() => void confirm()}
                isLoading={busy === "save"}
                disabled={!canConfirm}
                className="h-9 rounded-[6px] px-4 text-[13px] font-medium"
              >
                {canConfirm ? `Confirm and save (${preview?.entries.length})` : "Confirm and save"}
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
      <ConfirmDialog
        open={confirmPartialOpen}
        onOpenChange={setConfirmPartialOpen}
        title="Save valid marks only?"
        description={
          preview
            ? `${preview.summary?.invalid ?? 0} row(s) are invalid and will be skipped. Save marks for ${preview.entries.length} valid trainee(s)?`
            : ""
        }
        confirmLabel={`Save ${preview?.entries.length ?? 0} valid`}
        cancelLabel="Review file"
        busy={busy === "save"}
        onConfirm={() => void performSave()}
      />
    </Dialog>
  );
}
