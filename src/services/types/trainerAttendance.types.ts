import type { PaginationMetadata } from "./trainerCourses.types";

export type AttendanceStatusValue = "present" | "absent" | "late";

export interface TrainerAttendanceItem {
  traineeId: string;
  traineeName: string;
  email?: string;
  batchId?: string;
  batchName?: string;
  courseId?: string;
  courseName?: string;
  date?: string;
  status?: AttendanceStatusValue | null;
  percentage?: number | null;
}

export interface TrainerAttendanceParams {
  batchId?: string;
  courseId?: string;
  date?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export interface TrainerAttendanceResponse {
  success: boolean;
  statusCode?: number;
  pagination?: PaginationMetadata;
  data: TrainerAttendanceItem[];
  message?: string;
}

export interface MarkAttendancePayload {
  userId: string;
  batchId: string;
  courseId?: string;
  moduleId?: string;
  attendanceStatus: AttendanceStatusValue;
  sessionDate?: string;
}

export interface BulkAttendancePayload {
  batchId: string;
  courseId?: string;
  moduleId?: string;
  sessionDate?: string;
  records: Array<{
    userId: string;
    status: AttendanceStatusValue;
  }>;
}
