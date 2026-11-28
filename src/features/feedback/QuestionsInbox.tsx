"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, Inbox, Loader2, RefreshCw, Send, Wrench } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { apiErrorMessage } from "@/lib/apiErrors";
import { cn } from "@/lib/utils";
import {
  REPLY_MAX,
  STATUS_LABEL,
  getTrainerQuestion,
  listTrainerQuestions,
  newRequestId,
  replyToTrainee,
  resolveQuestion,
  type QuestionStatus,
  type TrainerQuestion,
  type TrainerQuestionThread,
  type TrainerQuestionsResult,
} from "@/services/api/trainerQuestionsApi";

const PAGE_SIZE = 20;
const FILTERS: { value: QuestionStatus | ""; label: string }[] = [
  { value: "OPEN", label: "Pending" },
  { value: "ANSWERED", label: "Answered" },
  { value: "RESOLVED", label: "Resolved" },
  { value: "", label: "All" },
];
const TONE: Record<QuestionStatus, string> = {
  OPEN: "bg-amber-50 text-amber-700 ring-amber-200",
  ANSWERED: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  RESOLVED: "bg-muted text-muted-foreground ring-border",
};
const fmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const at = (iso: string) => (Number.isNaN(Date.parse(iso)) ? "" : fmt.format(Date.parse(iso)));
const FIELD = "w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:opacity-60";

const Status: React.FC<{ status: QuestionStatus }> = ({ status }) => (
  <span className={cn("inline-flex h-6 shrink-0 items-center rounded-md px-2 text-xs font-semibold ring-1 ring-inset", TONE[status])}>{STATUS_LABEL[status]}</span>
);

/** A selected question: its messages, a reply box and "Mark resolved". Replies are persisted by the server and become visible to the trainee. */
const Conversation: React.FC<{ id: string; onChanged: () => void }> = ({ id, onChanged }) => {
  const [thread, setThread] = useState<TrainerQuestionThread | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setThread(null);
    setFailed(null);
    getTrainerQuestion(id, controller.signal)
      .then(setThread)
      .catch((cause) => {
        if (!controller.signal.aborted) setFailed(apiErrorMessage(cause, "This question could not be loaded."));
      });
    return () => controller.abort();
  }, [id]);

  const run = async (action: () => Promise<TrainerQuestionThread>, done?: () => void) => {
    setPending(true);
    setError(null);
    try {
      setThread(await action());
      done?.();
      onChanged();
    } catch (cause) {
      setError(apiErrorMessage(cause, "That did not go through. Please try again."));
    } finally {
      setPending(false);
    }
  };

  const send = (event: React.FormEvent) => {
    event.preventDefault();
    const message = text.trim();
    if (!message || pending) return;
    requestId.current ??= newRequestId();
    void run(
      () => replyToTrainee(id, message, requestId.current as string),
      () => {
        requestId.current = null;
        setText("");
      }
    );
  };

  if (failed) return <p role="alert" className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">{failed}</p>;
  if (!thread) return <Skeleton className="h-64 w-full rounded-xl" />;
  return (
    <section aria-label="Conversation" className="min-w-0 rounded-xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="break-words text-base font-semibold text-foreground">{thread.subject}</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {thread.traineeName ?? "Trainee"} · {[thread.courseName, thread.batchName].filter(Boolean).join(" · ")}
          </p>
        </div>
        <Status status={thread.status} />
      </div>
      <ol className="mt-4 space-y-3" aria-label="Messages">
        {thread.messages.map((m) => (
          <li key={m.id} className={cn("flex", m.mine ? "justify-end" : "justify-start")}>
            <div className={cn("max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-6", m.mine ? "rounded-br-md bg-orange-50 ring-1 ring-inset ring-orange-100" : "rounded-bl-md bg-muted ring-1 ring-inset ring-border")}>
              <p className="mb-0.5 text-xs font-semibold text-muted-foreground">
                {m.mine ? "You" : m.senderName ?? "Trainee"} · {at(m.createdAt)}
              </p>
              <p className="whitespace-pre-wrap break-words text-foreground">{m.message}</p>
            </div>
          </li>
        ))}
      </ol>
      <form onSubmit={send} className="mt-4 space-y-2.5" autoComplete="off">
        <label htmlFor={`reply-${id}`} className="sr-only">
          Your reply
        </label>
        <textarea id={`reply-${id}`} value={text} rows={4} maxLength={REPLY_MAX} disabled={pending} onChange={(e) => setText(e.target.value)} placeholder="Write your reply…" className={cn(FIELD, "resize-y")} />
        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" size="sm" disabled={pending || !text.trim()}>
            {pending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden /> : <Send className="mr-1.5 h-4 w-4" aria-hidden />}
            {pending ? "Sending…" : "Send reply"}
          </Button>
          {thread.status !== "RESOLVED" && (
            <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => void run(() => resolveQuestion(id))}>
              <CheckCircle2 className="mr-1.5 h-4 w-4" aria-hidden /> Mark resolved
            </Button>
          )}
        </div>
      </form>
    </section>
  );
};

/** Questions received: a status-filtered list beside the open conversation (stacked on narrow screens). */
const QuestionsInbox: React.FC = () => {
  const [status, setStatus] = useState<QuestionStatus | "">("OPEN");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const [result, setResult] = useState<TrainerQuestionsResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setError(null);
    listTrainerQuestions(page, PAGE_SIZE, status, controller.signal)
      .then(setResult)
      .catch((cause) => {
        if (!controller.signal.aborted) setError(apiErrorMessage(cause, "Questions could not be loaded."));
      });
    return () => controller.abort();
  }, [status, page, tick]);

  const refresh = useCallback(() => setTick((n) => n + 1), []);

  if (result && !result.available)
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-border bg-card p-10 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-50 text-orange-600 ring-1 ring-inset ring-orange-100">
          <Wrench className="h-7 w-7" strokeWidth={1.8} aria-hidden />
        </span>
        <p className="text-base font-semibold text-foreground">Trainee questions are being set up</p>
        <p className="max-w-md text-sm text-muted-foreground">This feature has not been switched on for the platform yet. When it is, questions from your trainees appear here.</p>
        <Button variant="outline" size="sm" onClick={refresh}>
          <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden /> Check again
        </Button>
      </div>
    );

  const items: TrainerQuestion[] = result?.available ? result.items : [];
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
      <section aria-label="Questions" className="min-w-0 rounded-xl border border-border bg-card p-3">
        <div role="group" aria-label="Filter by status" className="mb-2 flex flex-wrap gap-1">
          {FILTERS.map((f) => (
            <button
              key={f.label}
              type="button"
              aria-pressed={status === f.value}
              onClick={() => {
                setStatus(f.value);
                setPage(1);
                setSelected(null);
              }}
              className={cn("min-h-[32px] rounded-md px-3 text-sm font-medium transition-colors", status === f.value ? "bg-orange-50 text-orange-700" : "text-muted-foreground hover:bg-muted")}
            >
              {f.label}
            </button>
          ))}
        </div>
        {error ? (
          <div role="alert" className="p-4 text-sm text-muted-foreground">
            {error}{" "}
            <button type="button" onClick={refresh} className="font-medium text-primary underline">
              Try again
            </button>
          </div>
        ) : !result ? (
          <div role="status" aria-label="Loading questions" className="space-y-2">
            {[0, 1, 2].map((k) => (
              <Skeleton key={k} className="h-16 w-full rounded-lg" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
            <Inbox className="h-8 w-8 text-muted-foreground" aria-hidden />
            <p className="text-sm font-semibold text-foreground">{status === "OPEN" ? "No pending questions" : "No questions here"}</p>
            <p className="text-xs text-muted-foreground">Questions your trainees ask appear here.</p>
          </div>
        ) : (
          <>
            <ul className="divide-y divide-border">
              {items.map((q) => (
                <li key={q.id}>
                  <button
                    type="button"
                    aria-current={selected === q.id || undefined}
                    onClick={() => setSelected(q.id)}
                    className={cn("flex w-full items-start justify-between gap-2 rounded-lg px-2.5 py-3 text-left transition-colors hover:bg-muted", selected === q.id && "bg-orange-50/70")}
                  >
                    <span className="min-w-0">
                      <span className="line-clamp-2 break-words text-sm font-semibold text-foreground">{q.subject}</span>
                      <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                        {q.traineeName ?? "Trainee"} · {q.courseName ?? "Course"}
                      </span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">{at(q.lastMessageAt)}</span>
                    </span>
                    <Status status={q.status} />
                  </button>
                </li>
              ))}
            </ul>
            {result?.available && result.totalPages > 1 && (
              <div className="mt-2 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                  Previous
                </Button>
                <span className="tabular-nums">
                  Page {result.page} of {result.totalPages}
                </span>
                <Button variant="outline" size="sm" disabled={page >= result.totalPages} onClick={() => setPage(page + 1)}>
                  Next
                </Button>
              </div>
            )}
          </>
        )}
      </section>
      {selected ? (
        <Conversation key={selected} id={selected} onChanged={refresh} />
      ) : (
        <div className="hidden rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground lg:block">Select a question to read it and reply.</div>
      )}
    </div>
  );
};

export default QuestionsInbox;
