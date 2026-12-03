import { apiClient, deduplicatedGet } from "./apiClient";
import { cleanDisplayString } from "@/lib/utils";
import type {
  CalendarRangeParams,
  CalendarSession,
  CalendarSessionDetail,
  CreateSessionPayload,
  EditScope,
  SessionOutcome,
  UpdateSessionPayload,
} from "../types/trainerCalendar.types";

/**
 * Trainer calendar over the shared session table (attendance_sessions).
 *
 * Reads return every session of the trainer's assigned batches — whoever scheduled it — so administrator-created
 * sessions appear without any extra step. Writes are enforced by the backend: a trainer can change only their own
 * sessions, whatever `canEdit` says here.
 */

const normalise = (raw: CalendarSession): CalendarSession => ({
  ...raw,
  title: cleanDisplayString(raw.title) || "Class session",
  courseName: cleanDisplayString(raw.courseName),
  batchName: cleanDisplayString(raw.batchName),
  institutionName: cleanDisplayString(raw.institutionName),
});

/** Sessions for an inclusive date range (max 100 days). Concurrent identical calls are coalesced. */
export async function getCalendarSessionsApi(params: CalendarRangeParams): Promise<CalendarSession[]> {
  const query: Record<string, string> = { startDate: params.startDate, endDate: params.endDate };
  if (params.institutionId) query.institutionId = params.institutionId;
  if (params.courseId) query.courseId = params.courseId;
  if (params.batchId) query.batchId = params.batchId;
  if (params.sessionType) query.sessionType = params.sessionType;
  const res = await deduplicatedGet<{ data?: CalendarSession[] }>("/attendance/calendar", { params: query });
  return (Array.isArray(res?.data) ? res.data : []).map(normalise);
}

export async function getCalendarSessionApi(id: string, signal?: AbortSignal): Promise<CalendarSessionDetail> {
  const res = await apiClient.get<{ data: CalendarSessionDetail }>(`/attendance/calendar/${encodeURIComponent(id)}`, {
    signal,
  });
  return { session: normalise(res.data.data.session), group: (res.data.data.group ?? []).map(normalise) };
}

export async function createCalendarSessionsApi(
  payload: CreateSessionPayload
): Promise<{ groupId: string; replayed: boolean; sessions: CalendarSession[] }> {
  const res = await apiClient.post<{ data: { groupId: string; replayed: boolean; sessions: CalendarSession[] } }>(
    "/attendance/calendar",
    payload
  );
  return res.data.data;
}

export async function updateCalendarSessionApi(id: string, payload: UpdateSessionPayload) {
  const res = await apiClient.put<{ data: { affected: number; sessions: CalendarSession[] } }>(
    `/attendance/calendar/${encodeURIComponent(id)}`,
    payload
  );
  return res.data.data;
}

export async function cancelCalendarSessionApi(id: string, scope: EditScope, reason?: string): Promise<SessionOutcome> {
  const res = await apiClient.post<{ data: SessionOutcome }>(`/attendance/calendar/${encodeURIComponent(id)}/cancel`, {
    scope,
    ...(reason?.trim() ? { reason: reason.trim() } : {}),
  });
  return res.data.data;
}

export async function deleteCalendarSessionApi(id: string, scope: EditScope): Promise<SessionOutcome> {
  const res = await apiClient.delete<{ data: SessionOutcome }>(`/attendance/calendar/${encodeURIComponent(id)}`, {
    params: { scope },
  });
  return res.data.data;
}

/** Every detail message the backend attached to a failed request (conflicts list one per batch). */
export function errorDetails(cause: unknown): string[] {
  const details = (cause as { response?: { data?: { error?: { details?: Array<{ message?: string }> } } } })?.response
    ?.data?.error?.details;
  return Array.isArray(details) ? details.map((d) => d?.message ?? "").filter(Boolean) : [];
}
