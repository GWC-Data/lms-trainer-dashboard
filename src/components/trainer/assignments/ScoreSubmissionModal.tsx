"use client";

import React, { useState, useEffect } from "react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Avatar, getInitials } from "@/components/ui/Avatar";
import { FileText, Download, CheckCircle2, AlertCircle, Loader2, ExternalLink } from "lucide-react";
import { scoreAssignmentSubmissionApi } from "@/services/api/trainerAssignmentsApi";
import type { AssignmentSubmissionItem } from "@/services/types/trainerAssignments.types";
import { cleanDisplayString } from "@/lib/utils";

interface ScoreSubmissionModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  assignmentId: string;
  submission: AssignmentSubmissionItem | null;
  onSuccess?: () => void;
}

export function ScoreSubmissionModal({
  open,
  onOpenChange,
  assignmentId,
  submission,
  onSuccess,
}: ScoreSubmissionModalProps) {
  const [marks, setMarks] = useState<string>("");
  const [feedback, setFeedback] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (submission) {
      setMarks(
        submission.obtainedMarks !== undefined && submission.obtainedMarks !== null
          ? String(submission.obtainedMarks)
          : ""
      );
      setFeedback(submission.feedback || "");
      setError(null);
    }
  }, [submission, open]);

  if (!submission) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedMarks = Number(marks);
    if (isNaN(parsedMarks) || marks.trim() === "") {
      setError("Please enter a valid numeric mark.");
      toast.error("Please enter a valid numeric mark.");
      return;
    }
    if (parsedMarks < 0) {
      setError("Marks cannot be negative.");
      toast.error("Marks cannot be negative.");
      return;
    }

    try {
      setSubmitting(true);
      const res = await scoreAssignmentSubmissionApi(assignmentId, submission.id, {
        obtainedMarks: parsedMarks,
        feedback: feedback.trim() || undefined,
      });

      if (res.success) {
        toast.success(`Submission graded successfully: ${parsedMarks} pts`);
        onOpenChange(false);
        onSuccess?.();
      } else {
        const msg = res.message || "Failed to submit score.";
        setError(msg);
        toast.error(msg);
      }
    } catch (err: unknown) {
      console.error("Failed to grade submission:", err);
      const apiErr = err as { response?: { data?: { message?: string } }; message?: string };
      const msg =
        apiErr?.response?.data?.message ||
        apiErr?.message ||
        "Failed to grade submission. Please try again.";
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const isGraded =
    submission.status === "graded" ||
    submission.status === "scored" ||
    submission.obtainedMarks !== null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold text-[#233047]">
            Evaluate Submission
          </DialogTitle>
          <DialogDescription className="text-xs text-[#8C7A70]">
            Review trainee work, assign marks, and provide qualitative feedback.
          </DialogDescription>
        </DialogHeader>

        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-500" />
            <span>{error}</span>
          </div>
        )}

        {/* Trainee Card */}
        <div className="flex items-center gap-3 rounded-2xl border border-[#F0EAE6] bg-[#FAF7F5] p-3.5">
          <Avatar
            initials={getInitials(submission.traineeName)}
            className="h-10 w-10 text-xs font-bold bg-[#DE896A] text-white"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between">
              <h4 className="truncate text-xs font-bold text-[#233047]">
                {cleanDisplayString(submission.traineeName || "Trainee")}
              </h4>
              <Badge
                variant="outline"
                className={
                  isGraded
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700 text-[10px]"
                    : "border-amber-200 bg-amber-50 text-amber-700 text-[10px]"
                }
              >
                {isGraded ? "Graded" : "Pending Review"}
              </Badge>
            </div>
            <p className="truncate text-[11px] text-[#8C7A70]">
              {submission.traineeEmail || "Learner"}
              {submission.traineeCustomId ? ` • ID: ${submission.traineeCustomId}` : ""}
            </p>
          </div>
        </div>

        {/* Submitted Work Area */}
        <div className="space-y-2">
          <label className="text-xs font-semibold text-[#233047]">
            Trainee Submission
          </label>
          {submission.answerFileUrl ? (
            <div className="flex items-center justify-between rounded-xl border border-[#F0EAE6] bg-white p-3">
              <div className="flex items-center gap-2.5 overflow-hidden">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#DE896A]/10 text-[#DE896A]">
                  <FileText className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[#233047]">
                    Submitted Answer Document
                  </p>
                  <p className="text-[10px] text-[#8C7A70]">
                    Click to view or download uploaded file
                  </p>
                </div>
              </div>
              <a
                href={submission.answerFileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1.5 rounded-lg border border-[#F0EAE6] bg-[#FAF7F5] px-2.5 py-1 text-xs font-semibold text-[#233047] hover:bg-[#FBECE7] hover:text-[#DE896A] transition-colors"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Open File</span>
              </a>
            </div>
          ) : submission.submissionText ? (
            <div className="max-h-36 overflow-y-auto rounded-xl border border-[#F0EAE6] bg-white p-3 text-xs text-[#233047] whitespace-pre-wrap leading-relaxed">
              {submission.submissionText}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-[#F0EAE6] bg-[#FAF7F5] p-3 text-center text-xs text-[#8C7A70]">
              No attachment or text provided in this submission.
            </div>
          )}
        </div>

        {/* Scoring Form */}
        <form onSubmit={handleSubmit} className="space-y-4 pt-1">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#233047]">
              Score / Obtained Marks <span className="text-[#DE896A]">*</span>
            </label>
            <input
              type="number"
              step="any"
              min="0"
              value={marks}
              onChange={(e) => setMarks(e.target.value)}
              placeholder="e.g. 85"
              className="h-10 w-full rounded-xl border border-[#F0EAE6] bg-white px-3.5 text-xs font-medium text-[#233047] placeholder:text-[#B7A79D] focus:border-[#DE896A] focus:outline-none focus:ring-2 focus:ring-[#DE896A]/20 transition-all"
              required
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#233047]">
              Trainer Feedback & Guidance (Optional)
            </label>
            <textarea
              rows={3}
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              placeholder="Provide constructive feedback, areas of improvement, or commendable highlights..."
              className="w-full rounded-xl border border-[#F0EAE6] bg-white p-3 text-xs font-medium text-[#233047] placeholder:text-[#B7A79D] focus:border-[#DE896A] focus:outline-none focus:ring-2 focus:ring-[#DE896A]/20 transition-all resize-none"
            />
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={submitting}
              className="bg-[#DE896A] hover:bg-[#D47A5B] text-white"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                  Saving Score...
                </>
              ) : (
                "Save & Post Grade"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
