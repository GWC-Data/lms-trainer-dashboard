import { formatTime12 } from "@/components/ui/time-input";
import { listAll } from "@/features/workspace/api";
import { isBatchActive, isBatchCancelled, resolveBatchStatus } from "@/lib/batchStatus";
import { cleanDisplayString, sessionDateToYmd } from "@/lib/utils";
import { deduplicatedGet } from "./apiClient";
import type {
  DashboardBatchItem,
  DashboardCourse,
  DashboardInstitution,
  DashboardPendingSubmission,
  DashboardScheduleItem,
  DashboardSessionItem,
  TrainerDashboardResponse,
} from "../types/trainerDashboard.types";

const toNum = (value: unknown): number => {
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
};

const formatDateShort = (ymd: string): string => {
  if (!ymd) return "";
  const [y, m, d] = ymd.split("-").map(Number);
  if (!y || !m || !d) return ymd;
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const daysAgoYmd = (days: number): string => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const humanizeInstType = (raw?: string | null): string | null => {
  if (!raw) return null;
  const cleaned = raw.trim();
  if (!cleaned) return null;
  return cleaned
    .toLowerCase()
    .split(/[_\s]+/)
    .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : ""))
    .join(" ");
};

const buildCoursesList = (
  batches: DashboardBatchItem[],
  upcomingSessions: DashboardSessionItem[]
): DashboardCourse[] => {
  const earliestByCourse = new Map<string, string>();
  const batchIdsByCourse = new Map<string, Set<string>>();

  for (const b of batches) {
    const key = b.courseId || b.courseName;
    if (!key) continue;
    let set = batchIdsByCourse.get(key);
    if (!set) {
      set = new Set<string>();
      batchIdsByCourse.set(key, set);
    }
    set.add(b.id);
  }

  const ordered = [...upcomingSessions].sort((p, q) =>
    `${p.sessionDate} ${p.startTime ?? ""}`.localeCompare(`${q.sessionDate} ${q.startTime ?? ""}`)
  );

  for (const s of ordered) {
    const key = s.courseId || s.courseName || "";
    const labelTime = s.startTime ? formatTime12(s.startTime) : "";
    const label = [formatDateShort(s.sessionDate), labelTime].filter(Boolean).join(" · ");
    if (!label) continue;
    if (key && !earliestByCourse.has(key)) {
      earliestByCourse.set(key, label);
    }
    for (const [cKey, batchSet] of batchIdsByCourse.entries()) {
      if (batchSet.has(s.batchId) && !earliestByCourse.has(cKey)) {
        earliestByCourse.set(cKey, label);
      }
    }
  }

  const byCourse = new Map<
    string,
    {
      id: string;
      name: string;
      trainees: number;
      batches: number;
      institutions: Set<string>;
    }
  >();

  for (const b of batches) {
    const key = b.courseId || b.courseName;
    if (!key) continue;
    const row = byCourse.get(key) ?? {
      id: b.courseId || "",
      name: cleanDisplayString(b.courseName || b.name || "Course"),
      trainees: 0,
      batches: 0,
      institutions: new Set<string>(),
    };
    row.trainees += b.traineeCount;
    row.batches += 1;
    if (b.institutionName) row.institutions.add(cleanDisplayString(b.institutionName));
    byCourse.set(key, row);
  }

  return Array.from(byCourse.entries())
    .map(([key, c]) => ({
      id: c.id,
      name: c.name,
      level: "",
      deliveryMode: "",
      trainees: c.trainees,
      batches: c.batches,
      avgProgress: 0,
      nextSession: earliestByCourse.get(key) ?? earliestByCourse.get(c.name) ?? null,
      institutionNames: Array.from(c.institutions).sort((a, b) => a.localeCompare(b)),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
};

/**
 * Computes upcoming schedule items from raw sessions.
 */
export const mapUpcomingSchedule = (sessions: DashboardSessionItem[], today: string): DashboardScheduleItem[] =>
  sessions
    .filter((s) => s.sessionDate >= today && !["CLOSED", "CANCELLED"].includes(s.status.toUpperCase()))
    .sort((p, q) => `${p.sessionDate} ${p.startTime}`.localeCompare(`${q.sessionDate} ${q.startTime}`))
    .map((s) => ({
      id: s.id,
      courseId: s.courseId,
      batchId: s.batchId,
      batchName: cleanDisplayString(s.batchName || "Batch"),
      batchCode: s.batchCode,
      institutionId: s.institutionId,
      institutionName: s.institutionName ? cleanDisplayString(s.institutionName) : undefined,
      date: formatDateShort(s.sessionDate),
      time: s.startTime ? formatTime12(s.startTime) : "Time TBD",
      title: cleanDisplayString(s.topic || s.courseName || "Class session"),
      status: s.status,
      description: "",
      isToday: s.sessionDate === today,
      isPast: false,
    }));

/**
 * Rebuilds course summaries cleanly from filtered batches & upcoming sessions.
 */
export const buildDashboardCoursesFromBatches = buildCoursesList;

/**
 * Real Trainer Dashboard API: fetches `/dashboard/overview`, assigned `/batches`, recent+upcoming
 * `/attendance/sessions`, and pending `/assessment-submissions` in parallel to power single- and
 * multi-institution views cleanly on the client without mutating backend APIs.
 */
export async function getTrainerDashboardApi(): Promise<TrainerDashboardResponse> {
  const today = sessionDateToYmd(new Date().toISOString());
  const thirtyDaysAgo = daysAgoYmd(30);

  const [v1, rawBatches, sres] = await Promise.all([
    deduplicatedGet<{ data: Record<string, unknown> }>("/dashboard/overview"),
    listAll("/batches").catch(() => null),
    deduplicatedGet<{ data?: Array<Record<string, unknown>> }>(
      `/attendance/sessions?startDate=${thirtyDaysAgo}&limit=100`
    ).catch(() => null),
  ]);

  const d = (v1?.data ?? {}) as Record<string, unknown>;
  const subRes =
    toNum(d.submissionsAwaitingEvaluation) > 0
      ? await deduplicatedGet<{ data?: Array<Record<string, unknown>> }>(
          "/assessment-submissions?submissionStatus=SUBMITTED&limit=100"
        ).catch(() => null)
      : null;
  const overviewBatches = Array.isArray(d.batches) ? (d.batches as Array<Record<string, unknown>>) : [];

  const normalizedBatches: DashboardBatchItem[] = (
    Array.isArray(rawBatches) && rawBatches.length > 0 ? rawBatches : overviewBatches
  )
    .map((b) => ({
      id: String(b.id ?? ""),
      name: cleanDisplayString(String(b.name ?? "Batch")),
      code: b.code ? String(b.code) : undefined,
      status: resolveBatchStatus(b),
      courseId: String(b.courseId ?? ""),
      courseName: cleanDisplayString(String(b.courseName ?? b.code ?? "Course")),
      institutionId: String(b.institutionId ?? b.institutionName ?? ""),
      institutionName: cleanDisplayString(String(b.institutionName ?? "Institution")),
      institutionType: b.institutionType ? String(b.institutionType) : null,
      traineeCount: toNum(b.enrolledCount ?? b.traineeCount),
    }))
    .filter((b) => b.id && !isBatchCancelled(b));

  const instMap = new Map<
    string,
    {
      id: string;
      name: string;
      type: string | null;
      typeName: string | null;
      batchesCount: number;
      courses: Set<string>;
      traineesCount: number;
    }
  >();

  for (const b of normalizedBatches) {
    const key = b.institutionId || b.institutionName;
    if (!key) continue;
    let inst = instMap.get(key);
    if (!inst) {
      inst = {
        id: b.institutionId || key,
        name: b.institutionName || "Institution",
        type: b.institutionType ?? null,
        typeName: humanizeInstType(b.institutionType),
        batchesCount: 0,
        courses: new Set<string>(),
        traineesCount: 0,
      };
      instMap.set(key, inst);
    }
    inst.batchesCount += 1;
    if (b.courseId || b.courseName) inst.courses.add(b.courseId || b.courseName);
    inst.traineesCount += b.traineeCount;
  }

  const institutions: DashboardInstitution[] = Array.from(instMap.values())
    .map((inst) => ({
      id: inst.id,
      name: inst.name,
      type: inst.type,
      typeName: inst.typeName,
      code: null,
      batchesCount: inst.batchesCount,
      coursesCount: inst.courses.size,
      traineesCount: inst.traineesCount,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const recentSessions: DashboardSessionItem[] = (Array.isArray(sres?.data) ? sres.data : []).map((x) => ({
    id: String(x.id ?? ""),
    batchId: String(x.batchId ?? ""),
    batchName: cleanDisplayString(String(x.batchName ?? "Batch")),
    batchCode: x.batchCode ? String(x.batchCode) : undefined,
    courseId: x.courseId ? String(x.courseId) : undefined,
    courseName: x.courseName ? cleanDisplayString(String(x.courseName)) : undefined,
    institutionId: String(x.institutionId ?? x.institutionName ?? ""),
    institutionName: x.institutionName ? cleanDisplayString(String(x.institutionName)) : undefined,
    sessionDate: sessionDateToYmd(String(x.sessionDate ?? "")),
    startTime: x.startTime ? String(x.startTime).slice(0, 5) : "",
    endTime: x.endTime ? String(x.endTime).slice(0, 5) : undefined,
    topic: cleanDisplayString(String(x.topic || x.courseName || "Class session")),
    status: String(x.status ?? ""),
    markedCount: toNum(x.markedCount),
    presentCount: toNum(x.presentCount),
    lateCount: toNum(x.lateCount),
    excusedCount: toNum(x.excusedCount),
  }));

  const pendingSubmissions: DashboardPendingSubmission[] = (Array.isArray(subRes?.data) ? subRes.data : []).map(
    (s) => ({
      id: String(s.id ?? ""),
      institutionId: s.institutionId ? String(s.institutionId) : undefined,
      batchId: s.batchId ? String(s.batchId) : undefined,
      courseId: s.courseId ? String(s.courseId) : undefined,
    })
  );

  const upcomingSessions = recentSessions.filter((s) => s.sessionDate >= today && !["CLOSED", "CANCELLED"].includes(s.status.toUpperCase()));
  const courses = buildCoursesList(normalizedBatches, upcomingSessions);
  const upcomingSchedule = mapUpcomingSchedule(recentSessions, today).slice(0, 8);

  const serverRecordedCount = toNum(d.attendanceRecordedCount);
  const serverSessionsCount = toNum(d.sessionsLast30Days);
  const serverAvgAttendance = toNum(d.averageAttendancePct);

  const serverActiveBatches =
    d.activeBatches !== undefined && d.activeBatches !== null ? toNum(d.activeBatches) : null;
  const activeBatchesCount =
    serverActiveBatches ?? normalizedBatches.filter(isBatchActive).length;

  return {
    success: true,
    statusCode: 200,
    message: "Dashboard fetched successfully",
    data: {
      summary: {
        assignedCourses: courses.length,
        activeBatches: activeBatchesCount,
        totalTrainees: toNum(d.assignedTrainees),
        upcomingClasses: upcomingSessions.length,
        atRiskTrainees: 0,
        pendingEvaluations: toNum(d.submissionsAwaitingEvaluation),
        averageAttendance: serverAvgAttendance,
        attendanceRecordedCount: serverRecordedCount,
        myAttendance: {
          totalSessions: serverSessionsCount,
          present: 0,
          absent: 0,
          percentage: serverRecordedCount > 0 ? serverAvgAttendance : null,
        },
      },
      courses,
      upcomingSchedule,
      traineesNeedingSupport: [],
      institutions,
      batches: normalizedBatches,
      recentSessions,
      pendingSubmissions,
    },
  };
}
