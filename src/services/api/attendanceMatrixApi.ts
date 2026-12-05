import { apiClient } from "@/services/api/apiClient";

/**
 * GET /attendance/reports/batch/:batchId/matrix?startDate&endDate
 * The same report builder as the Excel export (backend attendance.report.service.ts), as JSON.
 */

export type MatrixCode = "P" | "A" | "L" | "E" | "NM" | "NE" | "UK" | "—";

export interface AttendanceMatrixColumn {
  date: string;
  startTime: string | null;
  endTime: string | null;
  hasSession: boolean;
}

export interface AttendanceMatrixRow {
  serial: number;
  registrationNumber: string;
  name: string;
  cells: MatrixCode[];
  totals: {
    sessions: number;
    present: number;
    absent: number;
    late: number;
    excused: number;
    countable: number;
    percentage: number | null;
  };
}

export interface AttendanceMatrix {
  batch: {
    name: string;
    code: string;
    courseName: string;
    institutionName: string;
    status: string;
    startDate: string;
    endDate: string;
  };
  range: { startDate: string; endDate: string };
  dates: string[];
  columns: AttendanceMatrixColumn[];
  rows: AttendanceMatrixRow[];
  summary: {
    trainees: number;
    sessions: number;
    attendanceRecords: number;
    present: number;
    absent: number;
    late: number;
    excused: number;
  };
}

export async function getAttendanceMatrix(
  batchId: string,
  startDate: string,
  endDate: string,
  signal?: AbortSignal
): Promise<AttendanceMatrix> {
  const response = await apiClient.get<{ data: AttendanceMatrix }>(
    `/attendance/reports/batch/${encodeURIComponent(batchId)}/matrix`,
    { params: { startDate, endDate }, signal }
  );
  return response.data.data;
}
