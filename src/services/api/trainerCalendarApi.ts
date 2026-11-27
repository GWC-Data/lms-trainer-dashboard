import { deduplicatedGet } from "./apiClient";
import { cleanDisplayString, sessionDateToYmd } from "@/lib/utils";
import type {
  TrainerScheduleItem,
  TrainerScheduleParams,
  TrainerScheduleResponse,
} from "../types/trainerCalendar.types";

/**
 * Fetch scheduled sessions, holidays, and milestones for the trainer calendar.
 * Scoped to trainerId extracted by backend from active JWT token.
 * GET /attendance/sessions
 */
export async function getTrainerScheduleApi(
  params?: TrainerScheduleParams
): Promise<TrainerScheduleItem[]> {
  const queryParams: Record<string, string> = {};
  if (params?.batchId && params.batchId !== "all") queryParams.batchId = params.batchId;
  if (params?.courseId && params.courseId !== "all") queryParams.courseId = params.courseId;
  if (params?.startDate) queryParams.startDate = params.startDate;
  if (params?.endDate) queryParams.endDate = params.endDate;

  const queryStr = new URLSearchParams(queryParams).toString();
  const url = `/attendance/sessions${queryStr ? `?${queryStr}` : ""}`;

  const res = await deduplicatedGet<TrainerScheduleResponse | TrainerScheduleItem[]>(url);

  const rawItems: TrainerScheduleItem[] = Array.isArray(res)
    ? res
    : Array.isArray((res as TrainerScheduleResponse)?.data)
    ? (res as TrainerScheduleResponse).data
    : [];

  // GET /attendance/sessions rows use sessionDate / startTime / endTime / topic /
  // batchName / courseName; map them to the calendar's item shape.
  return rawItems.map((raw) => {
    const item = raw as TrainerScheduleItem & {
      sessionDate?: string;
      topic?: string | null;
    };
    return {
      ...item,
      date: sessionDateToYmd(item.date ?? item.sessionDate),
      startTime: item.startTime ? String(item.startTime).slice(0, 5) : undefined,
      endTime: item.endTime ? String(item.endTime).slice(0, 5) : undefined,
      type: item.type || "class",
      courseName: cleanDisplayString(item.courseName || ""),
      batchName: cleanDisplayString(item.batchName || ""),
      title: cleanDisplayString(item.title || item.topic || "Class session"),
      description: item.description || "",
    };
  });
}
