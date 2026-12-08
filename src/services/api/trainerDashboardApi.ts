import { formatTime12 } from "@/components/ui/time-input";
import { listAll } from "@/features/workspace/api";
import { isBatchCancelled, resolveBatchStatus } from "@/lib/batchStatus";
import { cleanDisplayString, sessionDateToYmd } from "@/lib/utils";
import { deduplicatedGet } from "./apiClient";
import type {
  DashboardBatchItem,
  DashboardCourse,
  DashboardInstitution,
  DashboardPendingSubmission,
  DashboardScheduleItem,
  DashboardSessionItem,
  TrainerDashboardData,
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

const sessionLabel = (ymd: string, startTime?: string | null): string =>
  [formatDateShort(ymd), startTime ? formatTime12(startTime) : ""].filter(Boolean).join(" · ");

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
    const label = sessionLabel(s.sessionDate, s.startTime);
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
 * Computes upcoming schedule items from raw sessions (used when the page scopes the
 * dashboard to one institution of a multi-institution trainer).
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

const normalizeBatches = (rows: Array<Record<string, unknown>>): DashboardBatchItem[] =>
  rows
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

const buildInstitutions = (batches: DashboardBatchItem[]): DashboardInstitution[] => {
  const instMap = new Map<
    string,
    { id: string; name: string; type: string | null; batchesCount: number; courses: Set<string>; traineesCount: number }
  >();
  for (const b of batches) {
    const key = b.institutionId || b.institutionName;
    if (!key) continue;
    let inst = instMap.get(key);
    if (!inst) {
      inst = {
        id: b.institutionId || key,
        name: b.institutionName || "Institution",
        type: b.institutionType ?? null,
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
  return Array.from(instMap.values())
    .map((inst) => ({
      id: inst.id,
      name: inst.name,
      type: inst.type,
      typeName: humanizeInstType(inst.type),
      code: null,
      batchesCount: inst.batchesCount,
      coursesCount: inst.courses.size,
      traineesCount: inst.traineesCount,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
};

const mapSessions = (rows: Array<Record<string, unknown>>): DashboardSessionItem[] =>
  rows.map((x) => ({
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

/**
 * GET /trainer/dashboard — the summary, courses, schedule and at-risk list, aggregated server-side.
 *
 * The API answers in the shape the screen renders (real at-risk counts, per-course progress and next
 * session, a server-side limited schedule), so this file only tidies names and formats dates.
 *
 * Alongside it, the assigned batches come from the shared `listAll("/batches")` cache (the filters and
 * report pages read the same list) to build the institution switcher, batch counts and per-course
 * institution names. Only a trainer whose batches span several institutions can scope the dashboard to
 * one of them; only then are the last 30 days of sessions and the pending submissions fetched, because
 * the page re-derives the per-institution figures from them. Single-institution trainers — the common
 * case — make two requests, one of them usually a cache hit.
 */
export async function getTrainerDashboardApi(): Promise<TrainerDashboardResponse> {
  const [body, rawBatches] = await Promise.all([
    deduplicatedGet<{ data?: Partial<TrainerDashboardData> }>("/trainer/dashboard"),
    listAll("/batches").catch(() => null),
  ]);
  const data = body?.data ?? {};
  const summary = data.summary ?? ({} as NonNullable<TrainerDashboardData["summary"]>);
  const attendance = summary.myAttendance;

  const batches = normalizeBatches((rawBatches ?? []) as Array<Record<string, unknown>>);
  const institutions = buildInstitutions(batches);

  let recentSessions: DashboardSessionItem[] | undefined;
  let pendingSubmissions: DashboardPendingSubmission[] | undefined;
  if (institutions.length > 1) {
    const [sres, subRes] = await Promise.all([
      deduplicatedGet<{ data?: Array<Record<string, unknown>> }>(
        `/attendance/sessions?startDate=${daysAgoYmd(30)}&limit=100`
      ).catch(() => null),
      toNum(summary.pendingEvaluations) > 0
        ? deduplicatedGet<{ data?: Array<Record<string, unknown>> }>(
            "/assessment-submissions?submissionStatus=SUBMITTED&limit=100"
          ).catch(() => null)
        : Promise.resolve(null),
    ]);
    recentSessions = mapSessions(Array.isArray(sres?.data) ? sres.data : []);
    pendingSubmissions = (Array.isArray(subRes?.data) ? subRes.data : []).map((s) => ({
      id: String(s.id ?? ""),
      institutionId: s.institutionId ? String(s.institutionId) : undefined,
      batchId: s.batchId ? String(s.batchId) : undefined,
      courseId: s.courseId ? String(s.courseId) : undefined,
    }));
  }

  const institutionsByCourse = new Map<string, Set<string>>();
  for (const b of batches) {
    if (!b.courseId || !b.institutionName) continue;
    const set = institutionsByCourse.get(b.courseId) ?? new Set<string>();
    set.add(b.institutionName);
    institutionsByCourse.set(b.courseId, set);
  }

  // The attendance card shows a percentage only when something was marked; the API reports that as
  // a null percentage rather than as a count.
  const hasMarks = attendance?.percentage !== null && attendance?.percentage !== undefined;
  const recordedCount = hasMarks
    ? toNum(attendance?.present) + toNum(attendance?.absent) + toNum(attendance?.late) || toNum(attendance?.totalSessions)
    : 0;

  return {
    success: true,
    statusCode: 200,
    message: "Dashboard fetched successfully",
    data: {
      summary: {
        assignedCourses: toNum(summary.assignedCourses),
        activeBatches: toNum(summary.activeBatches),
        totalTrainees: toNum(summary.totalTrainees),
        upcomingClasses: toNum(summary.upcomingClasses),
        atRiskTrainees: toNum(summary.atRiskTrainees),
        pendingEvaluations: toNum(summary.pendingEvaluations),
        averageAttendance: toNum(summary.averageAttendance),
        attendanceRecordedCount: recordedCount,
        myAttendance: {
          totalSessions: toNum(attendance?.totalSessions),
          present: toNum(attendance?.present),
          absent: toNum(attendance?.absent),
          late: toNum(attendance?.late),
          // Kept as null when the API reports null: "nothing marked yet" and
          // "0% attendance" are different, and the card draws them differently.
          percentage:
            attendance?.percentage === null || attendance?.percentage === undefined
              ? null
              : toNum(attendance.percentage),
        },
      },
      courses: (data.courses ?? []).map(({ nextSessionTime, ...course }) => {
        const next = course.nextSession ? sessionDateToYmd(String(course.nextSession)) : "";
        const nextLabel = next
          ? [formatDateShort(next), nextSessionTime ? formatTime12(nextSessionTime) : ""].filter(Boolean).join(" · ")
          : null;
        return {
          ...course,
          name: cleanDisplayString(course.name),
          category: cleanDisplayString(course.category ?? ""),
          trainees: toNum(course.trainees),
          batches: toNum(course.batches),
          avgProgress: toNum(course.avgProgress),
          nextSession: nextLabel,
          institutionNames: Array.from(institutionsByCourse.get(course.id) ?? []).sort((a, b) => a.localeCompare(b)),
        };
      }),
      upcomingSchedule: (data.upcomingSchedule ?? []).map((item) => {
        const ymd = sessionDateToYmd(String(item.date ?? ""));
        return {
          ...item,
          batchName: cleanDisplayString(item.batchName || "Batch"),
          title: cleanDisplayString(item.title),
          date: formatDateShort(ymd),
          time: item.time ? formatTime12(item.time) : "Time TBD",
        };
      }),
      traineesNeedingSupport: (data.traineesNeedingSupport ?? []).map((trainee) => ({
        ...trainee,
        name: cleanDisplayString(trainee.name),
        batchName: cleanDisplayString(trainee.batchName),
        courseName: cleanDisplayString(trainee.courseName),
      })),
      institutions,
      batches,
      recentSessions,
      pendingSubmissions,
    },
  };
}
