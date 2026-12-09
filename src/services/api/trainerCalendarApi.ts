import { apiClient } from "./apiClient";
import type {
  CreateHolidayPayload,
  CreateSessionPayload,
  EditScope,
  SessionOutcome,
  UpdateSessionPayload,
} from "../types/trainerCalendar.types";

export async function createCalendarSessionsApi(
  payload: CreateSessionPayload
): Promise<{ groupId: string; replayed: boolean; sessions: Array<{ id: string }> }> {
  const res = await apiClient.post<{ data: { groupId: string; replayed: boolean; sessions: Array<{ id: string }> } }>(
    "/attendance/calendar",
    payload
  );
  return res.data.data;
}

export async function updateCalendarSessionApi(id: string, payload: UpdateSessionPayload): Promise<{ affected: number }> {
  const res = await apiClient.put<{ data: { affected: number } }>(`/attendance/calendar/${encodeURIComponent(id)}`, payload);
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

export async function createHolidaysApi(payload: CreateHolidayPayload): Promise<{ groupId: string; created: number }> {
  const res = await apiClient.post<{ data: { groupId: string; created: number } }>("/attendance/holidays", payload);
  return res.data.data;
}

export async function deleteHolidayApi(id: string, scope: EditScope = "SINGLE"): Promise<{ deleted: number }> {
  const res = await apiClient.delete<{ data: { deleted: number } }>(`/attendance/holidays/${encodeURIComponent(id)}`, {
    params: { scope },
  });
  return res.data.data;
}
