"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Inbox,
  Loader2,
  MessageCircle,
  RefreshCw,
  Send,
  Wrench,
} from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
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

const STATUS_TONE: Record<QuestionStatus, BadgeTone> = {
  OPEN: "amber",
  ANSWERED: "green",
  RESOLVED: "neutral",
};

const EMPTY_COPY: Record<QuestionStatus | "", { title: string; hint: string }> = {
  OPEN: {
    title: "You're all caught up",
    hint: "No pending questions from your trainees.",
  },
  ANSWERED: {
    title: "No answered questions",
    hint: "Questions you have replied to appear here until resolved.",
  },
  RESOLVED: {
    title: "No resolved questions",
    hint: "Conversations marked as resolved appear here.",
  },
  "": {
    title: "No questions yet",
    hint: "Questions your trainees ask will appear here.",
  },
};

const fmt = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});
const at = (iso: string) => (Number.isNaN(Date.parse(iso)) ? "" : fmt.format(Date.parse(iso)));

const StatusChip: React.FC<{ status: QuestionStatus }> = ({ status }) => (
  <Badge
    tone={STATUS_TONE[status]}
    className="inline-flex h-[22px] w-fit shrink-0 items-center rounded-[6px] px-2 text-[11.5px] font-medium leading-4"
  >
    {STATUS_LABEL[status]}
  </Badge>
);

/** Selected question workspace: thread history and sticky reply/resolve composer. */
const Conversation: React.FC<{
  id: string;
  onChanged: () => void;
  onBack?: () => void;
}> = ({ id, onChanged, onBack }) => {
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
    setError(null);
    setText("");
    getTrainerQuestion(id, controller.signal)
      .then(setThread)
      .catch((cause) => {
        if (!controller.signal.aborted) {
          setFailed(apiErrorMessage(cause, "This question could not be loaded."));
        }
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

  if (failed) {
    return (
      <div role="alert" className="flex flex-1 flex-col items-center justify-center p-8 text-center">
        <p className="text-[13px] text-[#64748B]">{failed}</p>
        {onBack && (
          <Button variant="outline" size="sm" onClick={onBack} className="mt-3 lg:hidden">
            Back to inbox
          </Button>
        )}
      </div>
    );
  }

  if (!thread) {
    return (
      <div className="flex flex-1 flex-col p-5 space-y-4" role="status" aria-label="Loading conversation">
        <div className="flex items-start justify-between gap-4 border-b border-[#F1F5F9] pb-4">
          <div className="space-y-2 flex-1">
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-3.5 w-1/2" />
          </div>
          <Skeleton className="h-[22px] w-20 rounded-[6px]" />
        </div>
        <Skeleton className="h-20 w-3/4 rounded-[8px]" />
        <Skeleton className="ml-auto h-16 w-2/3 rounded-[8px]" />
      </div>
    );
  }

  const contextMeta = [thread.traineeName ?? "Trainee", thread.courseName, thread.batchName]
    .filter(Boolean)
    .join(" · ");

  return (
    <section aria-label="Conversation" className="flex min-h-0 flex-1 flex-col bg-white">
      {/* Conversation Header */}
      <div className="shrink-0 border-b border-[#E5E7EB] px-4 py-3">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="mb-2 inline-flex items-center gap-1.5 text-[13px] font-medium text-[#475569] hover:text-[#102747] lg:hidden cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to inbox</span>
          </button>
        )}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h3 className="break-words text-[15px] font-semibold leading-[22px] text-[#142B49]">
              {thread.subject}
            </h3>
            <p className="mt-1 text-[12px] font-normal text-[#64748B]">{contextMeta}</p>
          </div>
          <StatusChip status={thread.status} />
        </div>
      </div>

      {/* Message History */}
      <ol
        className="min-h-0 flex-1 space-y-2.5 overflow-y-auto bg-[#FDF3F0]/35 px-4 py-3 [scrollbar-width:thin] [scrollbar-color:#CBD5E1_transparent]"
        aria-label="Messages"
      >
        {thread.messages.map((m) => (
          <li key={m.id} className={cn("flex", m.mine ? "justify-end" : "justify-start")}>
            <div
              className={cn(
                "max-w-[88%] rounded-[8px] border px-3 py-2 text-[13px] font-normal leading-[20px]",
                m.mine
                  ? "border-[#DE896A]/20 bg-[#FDF3F0] text-[#102747]"
                  : "border-[#E5E7EB] bg-white text-[#102747]"
              )}
            >
              <p className="mb-1 text-[12px] font-medium text-[#64748B]">
                {m.mine ? "You" : m.senderName ?? "Trainee"}
                {at(m.createdAt) ? ` · ${at(m.createdAt)}` : ""}
              </p>
              <p className="whitespace-pre-wrap break-words text-[#102747]">{m.message}</p>
            </div>
          </li>
        ))}
      </ol>

      {/* Reply Composer */}
      <form
        onSubmit={send}
        className="shrink-0 space-y-2 border-t border-[#E5E7EB] bg-white px-4 py-3"
        autoComplete="off"
      >
        <label htmlFor={`reply-${id}`} className="sr-only">
          Your reply
        </label>
        <Textarea
          id={`reply-${id}`}
          value={text}
          rows={2}
          maxLength={REPLY_MAX}
          disabled={pending}
          onChange={(e) => setText(e.target.value)}
          placeholder="Write your reply…"
          className="min-h-[60px] text-[13px]"
        />
        {error && (
          <p role="alert" className="text-[13px] text-destructive">
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" size="sm" disabled={pending || !text.trim()}>
              {pending ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="mr-1.5 h-4 w-4" aria-hidden="true" />
              )}
              {pending ? "Sending…" : "Send reply"}
            </Button>
            {thread.status !== "RESOLVED" && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={pending}
                onClick={() => void run(() => resolveQuestion(id))}
              >
                <CheckCircle2 className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Mark resolved
              </Button>
            )}
          </div>
          <span className="text-[11.5px] text-[#64748B] tabular-nums">
            {text.length} / {REPLY_MAX}
          </span>
        </div>
      </form>
    </section>
  );
};

/** Unified split-panel trainee questions inbox. */
const QuestionsInbox: React.FC = () => {
  const [status, setStatus] = useState<QuestionStatus | "">("OPEN");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const [result, setResult] = useState<TrainerQuestionsResult | null>(null);
  const [statusCounts, setStatusCounts] = useState<Partial<Record<QuestionStatus | "", number>>>({});
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setError(null);
    listTrainerQuestions(page, PAGE_SIZE, status, controller.signal)
      .then((res) => {
        setResult(res);
        if (res.available) {
          setStatusCounts((prev) => ({ ...prev, [status]: res.totalRecords }));
        }
      })
      .catch((cause) => {
        if (!controller.signal.aborted) {
          setError(apiErrorMessage(cause, "Questions could not be loaded."));
        }
      });
    return () => controller.abort();
  }, [status, page, tick]);

  // Fetch accurate counts per status bucket using limit=1
  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      listTrainerQuestions(1, 1, "OPEN", controller.signal),
      listTrainerQuestions(1, 1, "ANSWERED", controller.signal),
      listTrainerQuestions(1, 1, "RESOLVED", controller.signal),
      listTrainerQuestions(1, 1, "", controller.signal),
    ])
      .then(([openRes, ansRes, resRes, allRes]) => {
        if (controller.signal.aborted) return;
        const next: Partial<Record<QuestionStatus | "", number>> = {};
        if (openRes.available) next.OPEN = openRes.totalRecords;
        if (ansRes.available) next.ANSWERED = ansRes.totalRecords;
        if (resRes.available) next.RESOLVED = resRes.totalRecords;
        if (allRes.available) next[""] = allRes.totalRecords;
        setStatusCounts(next);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [tick]);

  const refresh = useCallback(() => setTick((n) => n + 1), []);

  if (result && !result.available) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-[8px] border border-[#E5E7EB] bg-white p-10 text-center">
        <Wrench className="h-7 w-7 text-[#DE896A] stroke-[1.75]" aria-hidden="true" />
        <p className="text-[16px] font-medium text-[#102747]">Trainee questions are being set up</p>
        <p className="max-w-md text-[13px] text-[#64748B]">
          This feature has not been switched on for the platform yet. When it is, questions from
          your trainees appear here.
        </p>
        <Button variant="outline" size="sm" onClick={refresh}>
          <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden="true" /> Check again
        </Button>
      </div>
    );
  }

  const items: TrainerQuestion[] = result?.available ? result.items : [];
  const emptyCopy = EMPTY_COPY[status];

  return (
    <div className="overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">
      <div className="grid grid-cols-1 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(280px,33%)_1fr] lg:grid-rows-[minmax(0,1fr)]">
        {/* Left Panel: Inbox */}
        <section
          aria-label="Inbox"
          className={cn(
            "min-h-0 flex-col border-b border-[#E5E7EB] bg-white lg:border-b-0 lg:border-r",
            selected ? "hidden lg:flex" : "flex"
          )}
        >
          {/* Compact Inbox Header */}
          <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-[#E5E7EB] px-3.5">
            <h2 className="text-[15px] font-semibold text-[#142B49]">Inbox</h2>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={refresh}
                  aria-label="Refresh inbox"
                  className="h-7 w-7 rounded-[6px] text-[#64748B] hover:bg-[#FDF3F0] hover:text-[#DE896A]"
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Refresh inbox</TooltipContent>
            </Tooltip>
          </div>

          {/* Status Filters */}
          <div
            role="group"
            aria-label="Filter by status"
            className="flex shrink-0 flex-wrap items-center gap-1 border-b border-[#F1F5F9] px-3 py-2"
          >
            {FILTERS.map((f) => {
              const active = status === f.value;
              const count = statusCounts[f.value];
              return (
                <button
                  key={f.label}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setStatus(f.value);
                    setPage(1);
                    setSelected(null);
                  }}
                  className={cn(
                    "inline-flex h-7 items-center gap-1.5 rounded-[6px] px-2.5 text-[12px] font-medium transition-colors duration-150 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] cursor-pointer",
                    active
                      ? "bg-[#FDF3F0] text-[#8C4438]"
                      : "text-[#64748B] hover:bg-[#FDF3F0] hover:text-[#102747]"
                  )}
                >
                  <span>{f.label}</span>
                  {typeof count === "number" && (
                    <span className="tabular-nums text-[11px] opacity-80">{count}</span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Question Preview List */}
          <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin] [scrollbar-color:#CBD5E1_transparent]">
            {error ? (
              <div role="alert" className="p-5 text-center text-[13px] text-[#64748B]">
                <p className="text-destructive">{error}</p>
                <Button variant="outline" size="sm" onClick={refresh} className="mt-3">
                  Try again
                </Button>
              </div>
            ) : !result ? (
              <div role="status" aria-label="Loading questions" className="space-y-2 p-3">
                {[0, 1, 2].map((k) => (
                  <Skeleton key={k} className="h-16 w-full rounded-[6px]" />
                ))}
              </div>
            ) : items.length === 0 ? (
              <div className="flex h-full min-h-[200px] flex-col items-center justify-center px-5 py-6 text-center">
                <span className="mb-3 flex h-10 w-10 items-center justify-center rounded-[8px] bg-[#FDF3F0] text-[#DE896A]">
                  <Inbox className="h-[22px] w-[22px] stroke-[1.75]" aria-hidden="true" />
                </span>
                <p className="text-[14.5px] font-medium leading-[20px] text-[#142B49]">{emptyCopy.title}</p>
                <p className="mt-1 max-w-xs text-[12.5px] font-normal text-[#64748B]">
                  {emptyCopy.hint}
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-[#F1F5F9]">
                {items.map((q) => {
                  const isSelected = selected === q.id;
                  const contextText = [q.courseName, q.batchName].filter(Boolean).join(" · ");
                  return (
                    <li key={q.id}>
                      <button
                        type="button"
                        aria-current={isSelected || undefined}
                        onClick={() => setSelected(q.id)}
                        className={cn(
                          "flex w-full flex-col gap-1 border-l-2 border-l-transparent px-3.5 py-2.5 text-left transition-colors duration-150 hover:bg-[#FDF3F0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#DE896A] cursor-pointer",
                          isSelected && "border-l-[#DE896A] bg-[#FDF3F0]/65 hover:bg-[#FDF3F0]/80"
                        )}
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <span className="truncate text-[13px] font-medium text-[#142B49]">
                            {q.traineeName ?? "Trainee"}
                          </span>
                          <StatusChip status={q.status} />
                        </div>
                        <p className="line-clamp-2 break-words text-[13px] font-normal text-[#102747]">
                          {q.subject}
                        </p>
                        <div className="mt-0.5 flex items-center justify-between gap-2 text-[12px] font-normal text-[#64748B]">
                          <span className="truncate">{contextText || "Course"}</span>
                          <span className="shrink-0 tabular-nums">{at(q.lastMessageAt)}</span>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {result?.available && result.totalPages > 1 && (
            <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[#E5E7EB] px-3 py-2 text-[12px] text-[#64748B]">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                Previous
              </Button>
              <span className="tabular-nums">
                Page {result.page} of {result.totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= result.totalPages}
                onClick={() => setPage(page + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </section>

        {/* Right Panel: Conversation Detail */}
        <div
          className={cn(
            "min-h-0 flex-col bg-white",
            selected ? "flex min-h-[440px] lg:min-h-0" : "hidden lg:flex"
          )}
        >
          {selected ? (
            <Conversation
              key={selected}
              id={selected}
              onChanged={refresh}
              onBack={() => setSelected(null)}
            />
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center px-6 py-8 text-center">
              <span className="mb-3 flex h-10 w-10 items-center justify-center rounded-[8px] bg-[#FDF3F0] text-[#DE896A]">
                <MessageCircle className="h-[22px] w-[22px] stroke-[1.75]" aria-hidden="true" />
              </span>
              <p className="text-[14.5px] font-medium leading-[20px] text-[#142B49]">No conversation selected</p>
              <p className="mt-1 max-w-sm text-[12.5px] font-normal text-[#64748B]">
                Select a question from your inbox to view the conversation and reply.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default QuestionsInbox;
