import { apiClient, deduplicatedGet } from "./apiClient";
import { cleanDisplayString } from "@/lib/utils";
import type {
  TrainerAttendanceItem,
  TrainerAttendanceParams,
  TrainerAttendanceResponse,
  MarkAttendancePayload,
  BulkAttendancePayload,
} from "../types/trainerAttendance.types";

/**
 * Fetch attendance roster and records for a cohort/course on a given date.
 * GET /api/trainer/attendance
 */
export async function getTrainerAttendanceApi(
  params?: TrainerAttendanceParams
): Promise<TrainerAttendanceResponse> {
  const queryParams: Record<string, string | number> = {};
  if (params?.batchId && params.batchId !== "all") queryParams.batchId = params.batchId;
  if (params?.courseId && params.courseId !== "all") queryParams.courseId = params.courseId;
  if (params?.date && params.date !== "all") queryParams.date = params.date;
  if (params?.search && params.search.trim()) queryParams.search = params.search.trim();
  if (params?.page && params.page > 0) queryParams.page = params.page;
  if (params?.limit && params.limit > 0) queryParams.limit = params.limit;

  const queryStr = new URLSearchParams(
    Object.entries(queryParams).map(([k, v]) => [k, String(v)])
  ).toString();
  const url = `/api/trainer/attendance${queryStr ? `?${queryStr}` : ""}`;

  const res = await deduplicatedGet<TrainerAttendanceResponse | TrainerAttendanceItem[]>(url);

  if (Array.isArray(res)) {
    return {
      success: true,
      data: res.map((item) => ({
        ...item,
        traineeName: cleanDisplayString(item.traineeName || "Trainee"),
        batchName: cleanDisplayString(item.batchName || ""),
        courseName: cleanDisplayString(item.courseName || ""),
      })),
      pagination: {
        page: params?.page || 1,
        limit: params?.limit || 20,
        total: res.length,
        totalPages: 1,
        hasNextPage: false,
        hasPreviousPage: false,
      },
    };
  }

  const responseObj = res as TrainerAttendanceResponse;
  const rawData = Array.isArray(responseObj?.data) ? responseObj.data : [];

  return {
    ...responseObj,
    data: rawData.map((item) => ({
      ...item,
      traineeName: cleanDisplayString(item.traineeName || "Trainee"),
      batchName: cleanDisplayString(item.batchName || ""),
      courseName: cleanDisplayString(item.courseName || ""),
    })),
  };
}

/**
 * Marks/upserts attendance for an individual trainee on a session date.
 * POST /attendance/manual
 */
export async function markAttendanceApi(
  payload: MarkAttendancePayload
): Promise<{ success: boolean; message: string; attendanceId?: string }> {
  const response = await apiClient.post<{ success: boolean; message: string; attendanceId?: string }>(
    "/attendance/manual",
    payload
  );
  return response.data;
}

/**
 * Bulk saves attendance statuses for an entire roster.
 * POST /attendance/bulk
 */
export async function bulkSaveAttendanceApi(
  payload: BulkAttendancePayload
): Promise<{ success: boolean; message: string }> {
  const response = await apiClient.post<{ success: boolean; message: string }>(
    "/attendance/bulk",
    payload
  );
  return response.data;
}
