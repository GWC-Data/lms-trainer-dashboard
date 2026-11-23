import { deduplicatedGet } from "./apiClient";
import { cleanDisplayString } from "@/lib/utils";
import type {
  TrainerScheduleItem,
  TrainerScheduleParams,
  TrainerScheduleResponse,
} from "../types/trainerCalendar.types";

/**
 * Fetch scheduled sessions, holidays, and milestones for the trainer calendar.
 * Scoped to trainerId extracted by backend from active JWT token.
 * GET /api/trainer/schedule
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
  const url = `/api/trainer/schedule${queryStr ? `?${queryStr}` : ""}`;

  const res = await deduplicatedGet<TrainerScheduleResponse | TrainerScheduleItem[]>(url);

  const rawItems: TrainerScheduleItem[] = Array.isArray(res)
    ? res
    : Array.isArray((res as TrainerScheduleResponse)?.data)
    ? (res as TrainerScheduleResponse).data
    : [];

  return rawItems.map((item) => ({
    ...item,
    courseName: cleanDisplayString(item.courseName || ""),
    batchName: cleanDisplayString(item.batchName || ""),
    title: cleanDisplayString(item.title || "Scheduled Session"),
    description: item.description || "",
  }));
}
