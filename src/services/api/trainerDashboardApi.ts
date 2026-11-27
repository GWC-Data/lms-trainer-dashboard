import { deduplicatedGet } from "./apiClient";
import {
  TrainerDashboardResponse,
  TrainerDashboardData,
} from "../types/trainerDashboard.types";
import { cleanDisplayString, sessionDateToYmd } from "@/lib/utils";

/**
 * Real Trainer Dashboard API: GET /api/trainer/dashboard
 * Scoped strictly to authenticated trainer derived from JWT.
 * Coalesced with in-flight request deduplication.
 */
export async function getTrainerDashboardApi(): Promise<TrainerDashboardResponse> {
  // v1: GET /dashboard/overview (role TRAINER) returns snake_case counts plus a
  // batches list. Map it to the TrainerDashboardResponse the screen renders.
  // Schedule and at-risk trainees are not provided by the v1 overview yet, so
  // they are empty rather than invented.
  const v1 = await deduplicatedGet<{ data: any }>("/dashboard/overview");
  const d = v1?.data ?? {};
  const n = (value: unknown) => (Number.isFinite(Number(value)) ? Number(value) : 0);
  const batches: any[] = Array.isArray(d.batches) ? d.batches : [];

  const byCourse = new Map<string, { id: string; name: string; trainees: number; batches: number }>();
  for (const b of batches) {
    const key = String(b.courseName ?? b.code ?? "");
    const row = byCourse.get(key) ?? { id: key, name: key, trainees: 0, batches: 0 };
    row.trainees += n(b.traineeCount);
    row.batches += 1;
    byCourse.set(key, row);
  }

  // Upcoming class sessions come from GET /attendance/sessions (the trainer's
  // scope is applied server-side). A failure here must not hide the overview.
  const today = sessionDateToYmd(new Date().toISOString());
  let sessions: any[] = [];
  try {
    const sres = await deduplicatedGet<{ data?: any[] }>(
      `/attendance/sessions?startDate=${today}&limit=50`
    );
    sessions = Array.isArray(sres?.data) ? sres.data : [];
  } catch {
    sessions = [];
  }
  const upcoming = sessions
    .map((x) => ({ x, date: sessionDateToYmd(x.sessionDate) }))
    .filter((e) => e.date >= today && e.x.status !== "CLOSED")
    .sort((p, q) =>
      `${p.date} ${p.x.startTime ?? ""}`.localeCompare(`${q.date} ${q.x.startTime ?? ""}`)
    );

  const res: TrainerDashboardResponse = {
    success: true,
    statusCode: 200,
    message: "Dashboard fetched successfully",
    data: {
      summary: {
        assignedCourses: byCourse.size,
        activeBatches: n(d.assignedBatches),
        totalTrainees: n(d.assignedTrainees),
        upcomingClasses: upcoming.length,
        atRiskTrainees: 0,
        pendingEvaluations: n(d.submissionsAwaitingEvaluation),
        averageAttendance: n(d.averageAttendancePct),
        myAttendance: {
          totalSessions: n(d.sessionsLast30Days),
          present: 0,
          absent: 0,
          percentage: n(d.averageAttendancePct),
        },
      },
      courses: [...byCourse.values()].map((c) => ({
        id: c.id,
        name: c.name,
        level: "",
        deliveryMode: "",
        trainees: c.trainees,
        batches: c.batches,
        avgProgress: 0,
        nextSession: null,
      })),
      upcomingSchedule: upcoming.slice(0, 8).map(({ x, date }) => ({
        id: String(x.id),
        batchId: x.batchId,
        batchName: String(x.batchName ?? ""),
        batchCode: x.batchCode,
        date,
        time: x.startTime ? String(x.startTime).slice(0, 5) : "",
        title: String(x.topic || x.courseName || "Class session"),
        status: String(x.status ?? ""),
        description: "",
        isToday: date === today,
        isPast: false,
      })),
      traineesNeedingSupport: [],
    },
  };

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
