import { deduplicatedGet } from "./apiClient";
import {
  TrainerDashboardResponse,
  TrainerDashboardData,
} from "../types/trainerDashboard.types";
import { cleanDisplayString } from "@/lib/utils";

/**
 * Real Trainer Dashboard API: GET /api/trainer/dashboard
 * Scoped strictly to authenticated trainer derived from JWT.
 * Coalesced with in-flight request deduplication.
 */
export async function getTrainerDashboardApi(): Promise<TrainerDashboardResponse> {
  const res = await deduplicatedGet<TrainerDashboardResponse>("/api/trainer/dashboard");

  if (res?.data) {
    if (Array.isArray(res.data.courses)) {
      res.data.courses = res.data.courses.map((c) => ({
        ...c,
        name: cleanDisplayString(c.name),
      }));
    }
    if (Array.isArray(res.data.upcomingSchedule)) {
      res.data.upcomingSchedule = res.data.upcomingSchedule.map((s) => ({
        ...s,
        batchName: cleanDisplayString(s.batchName || s.batch || "Batch"),
      }));
    }
    if (Array.isArray(res.data.traineesNeedingSupport)) {
      res.data.traineesNeedingSupport = res.data.traineesNeedingSupport.map((t) => ({
        ...t,
        name: cleanDisplayString(t.name),
        batchName: cleanDisplayString(t.batchName),
        courseName: cleanDisplayString(t.courseName),
      }));
    }
  }

  return res;
}
