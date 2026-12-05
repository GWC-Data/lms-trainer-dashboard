import { deduplicatedGet } from "./apiClient";
import {
  TrainerDashboardResponse,
  TrainerDashboardData,
} from "../types/trainerDashboard.types";
import { cleanDisplayString } from "@/lib/utils";

/**
 * GET /trainer/dashboard — the whole first screen, in one request.
 *
 * This file used to do the dashboard's work itself: two requests
 * (`/dashboard/overview` for counts, `/attendance/sessions?limit=50` for a
 * schedule), a `Map` to group batches into courses, a sort to find the next
 * sessions, and a slice to take eight. The API now answers in the shape the
 * screen renders, so what is left here is naming and display tidying.
 *
 * Three things that were wrong and are now simply not this file's business:
 *
 *  - `atRiskTrainees: 0` and `traineesNeedingSupport: []` were hard-coded,
 *    because nothing here could compute them. The card said "no trainees need
 *    support" over a cohort nobody had looked at.
 *  - `upcomingClasses` counted the rows that came back from one page of
 *    sessions, so a trainer with more than fifty sessions saw too few.
 *  - Courses were grouped by `courseName ?? code` and that label became the
 *    course "id", so two batches labelled slightly differently split one
 *    course into two cards.
 *
 * `avgProgress`, `level` and `nextSession` were `0`, `""` and `null` for the
 * same reason and now carry real values.
 */
export async function getTrainerDashboardApi(): Promise<TrainerDashboardResponse> {
  const body = await deduplicatedGet<{ data?: Partial<TrainerDashboardData> }>(
    "/trainer/dashboard",
  );
  const data = body?.data ?? {};

  const num = (value: unknown) => (Number.isFinite(Number(value)) ? Number(value) : 0);
  const summary = data.summary ?? ({} as NonNullable<TrainerDashboardData["summary"]>);
  const attendance = summary.myAttendance;

  return {
    success: true,
    statusCode: 200,
    message: "Dashboard fetched successfully",
    data: {
      summary: {
        assignedCourses: num(summary.assignedCourses),
        activeBatches: num(summary.activeBatches),
        totalTrainees: num(summary.totalTrainees),
        upcomingClasses: num(summary.upcomingClasses),
        atRiskTrainees: num(summary.atRiskTrainees),
        pendingEvaluations: num(summary.pendingEvaluations),
        averageAttendance: num(summary.averageAttendance),
        myAttendance: {
          totalSessions: num(attendance?.totalSessions),
          present: num(attendance?.present),
          absent: num(attendance?.absent),
          late: num(attendance?.late),
          // Kept as null when the API reports null: "nothing marked yet" and
          // "0% attendance" are different, and the card draws them
          // differently.
          percentage:
            attendance?.percentage === null || attendance?.percentage === undefined
              ? null
              : num(attendance.percentage),
        },
      },
      courses: (data.courses ?? []).map((course) => ({
        ...course,
        name: cleanDisplayString(course.name),
        category: cleanDisplayString(course.category ?? ""),
        trainees: num(course.trainees),
        batches: num(course.batches),
        avgProgress: num(course.avgProgress),
      })),
      upcomingSchedule: (data.upcomingSchedule ?? []).map((item) => ({
        ...item,
        batchName: cleanDisplayString(item.batchName || "Batch"),
        title: cleanDisplayString(item.title),
      })),
      traineesNeedingSupport: (data.traineesNeedingSupport ?? []).map((trainee) => ({
        ...trainee,
        name: cleanDisplayString(trainee.name),
        batchName: cleanDisplayString(trainee.batchName),
        courseName: cleanDisplayString(trainee.courseName),
      })),
    },
  };
}
