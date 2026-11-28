import { apiClient } from "@/services/api/apiClient";

/**
 * Trainee questions addressed to the signed-in trainer (backend_lms/src/modules/questions).
 *  GET   /trainer/questions?page&limit&status  threads addressed to the caller
 *  GET   /trainer/questions/:id                thread with messages (the question first, then replies, oldest first)
 *  POST  /trainer/questions/:id/replies        { message, clientRequestId } -> thread (status becomes ANSWERED)
 *  PATCH /trainer/questions/:id/status         { status: "RESOLVED" } -> thread
 * The server pins every statement to trainer_id = the caller and lets a trainer reply only while still assigned to the
 * batch. Until the questions migration is applied the routes answer 503 QUESTIONS_NOT_AVAILABLE ({ available: false }).
 */
export type QuestionStatus = "OPEN" | "ANSWERED" | "RESOLVED";
export const STATUS_LABEL: Record<QuestionStatus, string> = { OPEN: "Pending", ANSWERED: "Answered", RESOLVED: "Resolved" };
export const REPLY_MAX = 4000;

export interface TrainerQuestion {
  id: string;
  subject: string;
  status: QuestionStatus;
  traineeName: string | null;
  batchId: string;
  batchName: string | null;
  courseName: string | null;
  replyCount: number;
  createdAt: string;
  lastMessageAt: string;
}

export interface TrainerQuestionMessage {
  id: string;
  senderRole: "TRAINEE" | "TRAINER";
  senderName: string | null;
  mine: boolean;
  message: string;
  createdAt: string;
}

export interface TrainerQuestionThread extends TrainerQuestion {
  messages: TrainerQuestionMessage[];
}

export type TrainerQuestionsResult =
  | { available: false }
  | { available: true; items: TrainerQuestion[]; page: number; totalPages: number; totalRecords: number };

const text = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim() : null);
const statusOf = (value: unknown): QuestionStatus => (value === "ANSWERED" || value === "RESOLVED" ? value : "OPEN");

const toQuestion = (row: Record<string, unknown>): TrainerQuestion => ({
  id: String(row.id),
  subject: String(row.subject ?? ""),
  status: statusOf(row.status),
  traineeName: text(row.traineeName),
  batchId: String(row.batchId ?? ""),
  batchName: text(row.batchName),
  courseName: text(row.courseName),
  replyCount: Number(row.replyCount ?? 0),
  createdAt: String(row.createdAt ?? ""),
  lastMessageAt: String(row.lastMessageAt ?? row.createdAt ?? ""),
});

const toThread = (payload: unknown): TrainerQuestionThread => {
  const row = (payload as { data?: Record<string, unknown> })?.data;
  if (!row || typeof row.id !== "string") throw new Error("Unexpected question response");
  const messages = Array.isArray(row.messages) ? (row.messages as Record<string, unknown>[]) : [];
  return {
    ...toQuestion(row),
    messages: messages.map((m) => ({
      id: String(m.id),
      senderRole: m.senderRole === "TRAINER" ? "TRAINER" : "TRAINEE",
      senderName: text(m.senderName),
      mine: m.mine === true,
      message: String(m.message ?? ""),
      createdAt: String(m.createdAt ?? ""),
    })),
  };
};

const unavailable = (cause: unknown): boolean => {
  const response = (cause as { response?: { status?: number; data?: { error?: { code?: string } } } })?.response;
  return response?.status === 503 && response.data?.error?.code === "QUESTIONS_NOT_AVAILABLE";
};

export async function listTrainerQuestions(page: number, limit: number, status: QuestionStatus | "", signal?: AbortSignal): Promise<TrainerQuestionsResult> {
  try {
    const response = await apiClient.get("/trainer/questions", { params: { page, limit, ...(status ? { status } : {}) }, signal });
    const rows: unknown = response.data?.data;
    if (!Array.isArray(rows)) throw new Error("Unexpected questions response");
    const meta = response.data?.pagination ?? {};
    return {
      available: true,
      items: rows.map((row) => toQuestion(row as Record<string, unknown>)),
      page: Number(meta.page ?? page),
      totalPages: Math.max(1, Number(meta.totalPages ?? 1)),
      totalRecords: Number(meta.totalRecords ?? rows.length),
    };
  } catch (cause) {
    if (unavailable(cause)) return { available: false };
    throw cause;
  }
}

export async function getTrainerQuestion(id: string, signal?: AbortSignal): Promise<TrainerQuestionThread> {
  return toThread((await apiClient.get(`/trainer/questions/${encodeURIComponent(id)}`, { signal })).data);
}

export async function replyToTrainee(id: string, message: string, clientRequestId: string): Promise<TrainerQuestionThread> {
  return toThread((await apiClient.post(`/trainer/questions/${encodeURIComponent(id)}/replies`, { message, clientRequestId })).data);
}

export async function resolveQuestion(id: string): Promise<TrainerQuestionThread> {
  return toThread((await apiClient.patch(`/trainer/questions/${encodeURIComponent(id)}/status`, { status: "RESOLVED" })).data);
}

/** A v4 id for idempotent replies (crypto.randomUUID needs a secure context, so fall back to getRandomValues). */
export const newRequestId = (): string => {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  const b = new Uint8Array(16);
  c.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};
