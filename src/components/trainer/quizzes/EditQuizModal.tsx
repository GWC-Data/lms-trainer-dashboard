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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/Select";
import { updateQuizApi } from "@/services/api/trainerQuizzesApi";
import type { BackendQuizItem } from "@/services/types/trainerQuizzes.types";
import { AlertCircle, Loader2 } from "lucide-react";

interface EditQuizModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  quiz: BackendQuizItem | null;
  onSuccess?: () => void;
}

export function EditQuizModal({
  open,
  onOpenChange,
  quiz,
  onSuccess,
}: EditQuizModalProps) {
  const [title, setTitle] = useState("");
  const [status, setStatus] = useState<"published" | "draft">("published");
  const [totalQuestions, setTotalQuestions] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (quiz) {
      setTitle(quiz.title || "");
      setStatus(quiz.status?.toLowerCase() === "draft" ? "draft" : "published");
      setTotalQuestions(quiz.totalQuestions ? String(quiz.totalQuestions) : "");
      setError(null);
    }
  }, [quiz, open]);

  if (!quiz) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError("Quiz title is required.");
      toast.error("Quiz title is required.");
      return;
    }

    try {
      setSubmitting(true);
      const res = await updateQuizApi(quiz.id, {
        title: cleanTitle,
        status,
        totalQuestions: totalQuestions.trim() ? Number(totalQuestions.trim()) : undefined,
      });

      if (res.success) {
        toast.success(`Quiz "${cleanTitle}" updated successfully`);
        onOpenChange(false);
        onSuccess?.();
      } else {
        const msg = res.message || "Failed to update quiz.";
        setError(msg);
        toast.error(msg);
      }
    } catch (err: unknown) {
      console.error("Failed to update quiz:", err);
      const apiErr = err as { response?: { data?: { message?: string } }; message?: string };
      const msg =
        apiErr?.response?.data?.message ||
        apiErr?.message ||
        "Failed to update quiz. Please try again.";
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold text-[#233047]">
            Edit Quiz Details
          </DialogTitle>
          <DialogDescription className="text-xs text-[#8C7A70]">
            Update quiz title, publication status, or question count.
          </DialogDescription>
        </DialogHeader>

        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-500" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 pt-1">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#233047]">
              Quiz Title <span className="text-[#DE896A]">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#F0EAE6] bg-white px-3.5 text-xs font-medium text-[#233047] placeholder:text-[#B7A79D] focus:border-[#DE896A] focus:outline-none focus:ring-2 focus:ring-[#DE896A]/20 transition-all"
              required
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#233047]">
              Publication Status
            </label>
            <Select value={status} onValueChange={(val: any) => setStatus(val)}>
              <SelectTrigger className="h-10 rounded-xl border-[#F0EAE6] bg-white text-xs font-semibold text-[#233047]">
                <SelectValue placeholder="Status">
                  {status === "published" ? "Published (Live to Trainees)" : "Draft (Hidden)"}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="published">Published (Live to Trainees)</SelectItem>
                <SelectItem value="draft">Draft (Hidden)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#233047]">
              Total Questions (Optional)
            </label>
            <input
              type="number"
              min="1"
              value={totalQuestions}
              onChange={(e) => setTotalQuestions(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#F0EAE6] bg-white px-3.5 text-xs font-medium text-[#233047] placeholder:text-[#B7A79D] focus:border-[#DE896A] focus:outline-none focus:ring-2 focus:ring-[#DE896A]/20 transition-all"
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
                  Saving...
                </>
              ) : (
                "Save Changes"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
