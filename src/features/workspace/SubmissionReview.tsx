"use client";
import { useEffect, useState, type FormEvent } from "react";
import { apiClient as api } from "@/services/api/apiClient";
import { getApiErrorMessage } from "./errors";
import { display, mutate, type Envelope } from "./api";
import type { Row } from "./resources";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

export default function SubmissionReview({
  id,
  canEvaluate,
  onSaved,
}: {
  id: string;
  canEvaluate: boolean;
  onSaved: () => void;
}) {
  const [detail, setDetail] = useState<Row | null>(null);
  const [marks, setMarks] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .get<Envelope<Row>>(`/assessment-submissions/${id}`)
      .then((response) => {
        if (cancelled) return;
        const data = response.data.data;
        setDetail(data);
        setMarks(
          Object.fromEntries(
            (Array.isArray(data.answers) ? (data.answers as Row[]) : []).map(
              (answer) => [String(answer.questionId), String(answer.awardedMarks ?? "")]
            )
          )
        );
      })
      .catch((cause) => {
        if (!cancelled) setError(getApiErrorMessage(cause));
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  const answers = Array.isArray(detail?.answers) ? (detail.answers as Row[]) : [];

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await mutate("post", `/assessment-submissions/${id}/evaluate`, {
        marks: answers
          .filter((answer) => marks[String(answer.questionId)] !== "")
          .map((answer) => ({
            questionId: answer.questionId,
            awardedMarks: Number(marks[String(answer.questionId)]),
          })),
        publish: true,
      });
      setSaved(true);
      onSaved();
    } catch (cause) {
      setError(getApiErrorMessage(cause));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-section font-semibold text-foreground">Submitted Answers</h3>
        {Boolean(detail?.status) && (
          <span className="text-xs font-medium text-muted-foreground">
            Status: <span className="font-semibold text-foreground">{String(detail?.status)}</span>
          </span>
        )}
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      {!detail && !error && (
        <p className="text-sm text-muted-foreground py-4 text-center">Loading answers...</p>
      )}

      <div className="space-y-3">
        {answers.map((answer) => (
          <article
            className="space-y-2.5 rounded-xl border border-border bg-card p-4 transition-colors hover:border-border/80"
            key={String(answer.questionId)}
          >
            <div className="flex items-start justify-between gap-3">
              <p className="text-sm font-semibold text-foreground">
                {display(answer.questionText)}
              </p>
              <span className="shrink-0 rounded-md bg-secondary px-2 py-0.5 text-xs font-semibold text-secondary-foreground">
                {display(answer.marks)} marks
              </span>
            </div>

            <div className="rounded-lg bg-muted/40 p-3 text-control text-foreground whitespace-pre-wrap leading-relaxed">
              {display(answer.answerText || answer.selectedOptionIds || "No answer provided")}
            </div>

            {canEvaluate && detail?.status !== "IN_PROGRESS" ? (
              <div className="flex items-center gap-3 pt-1">
                <label htmlFor={`marks-${answer.questionId}`} className="text-label text-foreground">
                  Awarded marks:
                </label>
                <div className="w-28">
                  <Input
                    id={`marks-${answer.questionId}`}
                    type="number"
                    min="0"
                    max={Number(answer.marks)}
                    step="0.25"
                    required={["ESSAY", "SHORT_ANSWER"].includes(String(answer.type))}
                    value={marks[String(answer.questionId)] ?? ""}
                    onChange={(event) =>
                      setMarks((previous) => ({
                        ...previous,
                        [String(answer.questionId)]: event.target.value,
                      }))
                    }
                    className="h-control-sm text-control tabular-nums"
                  />
                </div>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground pt-1">
                Awarded marks: <span className="font-semibold text-foreground">{display(answer.awardedMarks)}</span>
              </p>
            )}
          </article>
        ))}
      </div>

      {saved && (
        <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm font-medium text-emerald-700 dark:text-emerald-400">
          Evaluation published successfully.
        </p>
      )}

      {canEvaluate && detail?.status !== "IN_PROGRESS" && answers.length > 0 && (
        <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
          <Button
            type="submit"
            isLoading={saving}
            disabled={saving}
            className="h-control px-5"
          >
            Publish evaluation
          </Button>
        </div>
      )}
    </form>
  );
}
