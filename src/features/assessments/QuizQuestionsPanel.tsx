"use client";

import { useState } from "react";
import { Lock, Plus, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input } from "@/components/ui/Input";
import { Pagination } from "@/components/ui/Pagination";
import { mutate } from "@/features/workspace/api";
import { AssessmentQuestionsTable } from "@/features/workspace/AssessmentQuestionsTable";
import { QuestionEditorDialog, type QuestionSavePayload } from "@/features/workspace/QuestionEditorDialog";
import { QuestionViewDialog } from "@/features/workspace/QuestionViewDialog";
import { readQuestionText } from "@/features/workspace/questionUtils";
import type { Row } from "@/features/workspace/resources";
import { usePageQuery } from "@/hooks/usePageQuery";
import { apiErrorMessage } from "@/lib/apiErrors";
import { deduplicatedGet } from "@/services/api/apiClient";
import { QUIZZES_PAGE, type QuizPaper, type QuizQuestion, type QuizQuestionsSummary } from "@/services/pages/quizzes";
import { useAppSelector } from "@/store/hooks";

type Dialogue = { mode: "create" | "edit" | "view" | "archive"; row: QuizQuestion | null } | null;

const toPayload = (question: QuizQuestion): Row =>
  Object.fromEntries(
    Object.entries({
      questionText: question.questionText,
      type: question.type,
      marks: question.marks,
      sequence: question.sequence,
      options: question.options.map((option) => ({ optionText: option.optionText, isCorrect: Boolean(option.isCorrect) })),
      expectedAnswer: question.expectedAnswer,
      explanation: question.explanation,
    }).filter(([, value]) => value != null)
  );

export function QuizQuestionsPanel({ quizId, quizTitle, quizStatus }: { quizId: string; quizTitle: string; quizStatus: string }) {
  const permissions = useAppSelector((state) => state.auth.user?.permissions ?? []);
  const locked = quizStatus !== "DRAFT";
  const canEdit = !locked && permissions.includes("assessment:update");
  const query = usePageQuery<QuizQuestion, QuizQuestionsSummary>(QUIZZES_PAGE, {
    params: { view: "questions", id: quizId },
    syncUrl: false,
    defaultLimit: 20,
  });
  const [dialog, setDialog] = useState<Dialogue>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const total = query.meta.totalRecords;
  const questionsPath = `/assessments/${encodeURIComponent(quizId)}/questions`;

  const close = () => {
    setDialog(null);
    setError("");
  };

  const saveQuestion = async (payload: QuestionSavePayload) => {
    setSaving(true);
    setError("");
    try {
      if (dialog?.mode === "edit" && dialog.row) {
        const editingId = dialog.row.id;
        const paper = await deduplicatedGet<{ data: QuizPaper }>(QUIZZES_PAGE, { params: { view: "paper", id: quizId } });
        const questions = paper.data.questions.map((question) => (question.id === editingId ? { ...payload } : toPayload(question)));
        await mutate("put", questionsPath, { questions });
        toast.success("Changes saved.");
      } else {
        await mutate("post", questionsPath, { ...payload });
        toast.success("Question added.");
      }
      setDialog(null);
    } catch (cause) {
      setError(apiErrorMessage(cause, "Unable to save."));
    } finally {
      setSaving(false);
    }
  };

  const archiveQuestion = async () => {
    if (!dialog?.row) return;
    setSaving(true);
    try {
      await mutate("delete", `/assessment-questions/${encodeURIComponent(dialog.row.id)}`);
      toast.success("Question archived.");
      setDialog(null);
    } catch (cause) {
      toast.error(apiErrorMessage(cause, "Unable to remove this question."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="section-heading">Question paper</h2>
          <p className="mt-[4px] text-[13px] text-[#64748B]">
            Marks add up to the total · {total.toLocaleString()} {total === 1 ? "record" : "records"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => query.reload()} disabled={query.loading}>
            <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" />
            Refresh
          </Button>
          {canEdit && (
            <Button onClick={() => setDialog({ mode: "create", row: null })}>
              <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
              Add question
            </Button>
          )}
        </div>
      </header>

      {locked && (
        <p role="note" className="flex items-center gap-2 rounded-[8px] border border-[#E5E7EB] bg-[#F8FAFC] px-3.5 py-2 text-[12.5px] text-[#64748B]">
          <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Questions cannot be modified after the quiz is published.
        </p>
      )}

      <div className="rounded-[8px] border border-[#E5E7EB] bg-white p-4 shadow-xs">
        <label htmlFor={`questions-search-${quizId}`} className="sr-only">
          Search questions
        </label>
        <Input
          id={`questions-search-${quizId}`}
          type="search"
          placeholder="Search questions…"
          className="h-9 text-[13px]"
          value={query.searchInput}
          onChange={(event) => query.setSearchInput(event.target.value)}
        />
      </div>

      {query.error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-[8px] border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700">
          <span>{query.error}</span>
          <Button variant="outline" size="sm" onClick={() => query.reload()}>
            Try again
          </Button>
        </div>
      )}

      <AssessmentQuestionsTable
        rows={query.rows}
        loading={query.loading}
        hasParent
        parentLabel="Quiz"
        search={query.search}
        emptyTitle="No questions yet"
        emptyHint="Add at least one question before this can be published."
        canUpdate={canEdit}
        canDelete={canEdit}
        saving={saving}
        onView={(row) => setDialog({ mode: "view", row: row as QuizQuestion })}
        onEdit={(row) => setDialog({ mode: "edit", row: row as QuizQuestion })}
        onArchive={(row) => setDialog({ mode: "archive", row: row as QuizQuestion })}
      />

      <Pagination
        page={query.page}
        totalPages={query.meta.totalPages}
        total={total}
        limit={query.limit}
        hasPreviousPage={query.meta.hasPreviousPage}
        hasNextPage={query.meta.hasNextPage}
        onPageChange={query.setPage}
        loading={query.loading}
        itemLabel="questions"
      />

      {dialog?.mode === "view" && (
        <QuestionViewDialog
          open
          question={dialog.row}
          assessmentTitle={quizTitle}
          canUpdate={canEdit}
          assessmentNoun="Quiz"
          onClose={close}
          onEdit={(row) => setDialog({ mode: "edit", row: row as QuizQuestion })}
        />
      )}

      {(dialog?.mode === "create" || dialog?.mode === "edit") && (
        <QuestionEditorDialog
          open
          mode={dialog.mode}
          question={dialog.row}
          assessmentTitle={quizTitle}
          nextSequence={query.summary?.nextSequence ?? 1}
          saving={saving}
          serverError={error}
          onClose={close}
          onSave={saveQuestion}
        />
      )}

      <ConfirmDialog
        open={dialog?.mode === "archive"}
        onOpenChange={(next) => {
          if (!next) close();
        }}
        title="Archive question"
        description={
          dialog?.row
            ? `Archive Question #${dialog.row.sequence}? ${readQuestionText(dialog.row)} Its history is kept where it is required.`
            : ""
        }
        confirmLabel="Archive"
        variant="destructive"
        busy={saving}
        onConfirm={archiveQuestion}
      />
    </div>
  );
}
