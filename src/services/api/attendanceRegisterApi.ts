import { apiClient } from "@/services/api/apiClient";
import { triggerDownload } from "@/lib/utils";
import { emitDataChanged } from "@/lib/dataEvents";

export type RegisterStatus = "PRESENT" | "ABSENT" | "LATE" | "EXCUSED";
export const REGISTER_STATUSES: RegisterStatus[] = ["PRESENT", "ABSENT", "LATE", "EXCUSED"];

export interface RegisterPreviewRow {
  rowNumber: number;
  enrollmentId: string | null;
  registrationNumber: string;
  traineeName: string;
  status: RegisterStatus | "";
  remarks: string;
  errors: Array<{ code: string; message: string }>;
}

export interface RegisterPreview {
  fileName: string;
  batch: {
    id: string;
    name: string;
    code: string;
    courseId: string;
    courseName: string;
    institutionId: string;
    institutionName: string;
  };
  session: { sessionDate: string; startTime: string; endTime: string };
  rosterHash: string;
  fileErrors: string[];
  rows: RegisterPreviewRow[];
  missingTrainees: Array<{ enrollmentId: string; registrationNumber: string; traineeName: string }>;
  unresolvedTrainees: Array<{ enrollmentId: string; registrationNumber: string; name: string; reason: string }>;
  summary: {
    total: number;
    present: number;
    absent: number;
    late: number;
    excused: number;
    blank: number;
    invalid: number;
    missing: number;
  };
  canSubmit: boolean;
}

export interface RegisterSubmitBody {
  batchId: string;
  sessionDate: string;
  startTime: string;
  endTime: string;
  topic?: string;
  rosterHash: string;
  rows: Array<{ enrollmentId: string; status: RegisterStatus; remarks?: string }>;
}

export interface RegisterSubmitResult {
  sessionId: string;
  status: "CLOSED";
  marked: number;
  summary: { present: number; absent: number; late: number; excused: number };
}

export const attendanceTemplateFileName = (
  batch: { code?: unknown; name?: unknown },
  date: string
): string => {
  const clean = (v: unknown) =>
    String(v ?? "")
      .trim()
      .replace(/[^A-Za-z0-9_-]+/g, "_")
      .replace(/_+/g, "_")
      .replace(/^_|_$/g, "")
      .slice(0, 50);
  const label = clean(batch.code) || clean(batch.name) || "Batch";
  return `Attendance_${label}_${date}.xlsx`;
};

export async function downloadAttendanceTemplate(
  batchId: string,
  date: string,
  fileName: string
): Promise<void> {
  try {
    const response = await apiClient.get<Blob>("/attendance/template", {
      params: { batchId, date },
      responseType: "blob",
    });
    const url = URL.createObjectURL(response.data);
    try {
      triggerDownload(url, fileName);
    } finally {
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  } catch (cause) {
    const raw = (cause as { response?: { status?: number; data?: unknown } })?.response;
    if (raw?.data instanceof Blob) {
      try {
        const parsed = JSON.parse(await raw.data.text()) as { message?: string };
        if (parsed?.message) {
          throw Object.assign(new Error(parsed.message), { response: { status: raw.status, data: parsed } });
        }
      } catch (inner) {
        if (inner instanceof Error && (inner as { response?: unknown }).response) throw inner;
      }
    }
    throw cause;
  }
}

export async function previewAttendanceUpload(input: {
  file: File;
  batchId: string;
  sessionDate: string;
  startTime: string;
  endTime: string;
}): Promise<RegisterPreview> {
  const form = new FormData();
  form.append("batchId", input.batchId);
  form.append("sessionDate", input.sessionDate);
  form.append("startTime", input.startTime);
  form.append("endTime", input.endTime);
  form.append("file", input.file);
  const response = await apiClient.post<{ data: RegisterPreview }>("/attendance/uploads/preview", form, {
    headers: { "Content-Type": undefined },
  });
  return response.data.data;
}

export async function submitAttendanceRegister(body: RegisterSubmitBody): Promise<RegisterSubmitResult> {
  const response = await apiClient.post<{ data: RegisterSubmitResult }>("/attendance/uploads/submit", body);
  emitDataChanged("/attendance/sessions");
  emitDataChanged("/attendance/records");
  return response.data.data;
}

export interface InAppRosterTrainee {
  enrollmentId: string;
  traineeId: string;
  registrationNumber: string;
  name: string;
}

export interface InAppRoster {
  sessionDate: string;
  rosterHash: string;
  trainees: InAppRosterTrainee[];
}

export async function getAttendanceRoster(batchId: string, date: string, signal?: AbortSignal): Promise<InAppRoster> {
  const response = await apiClient.get<{ data: InAppRoster }>("/attendance/roster", { params: { batchId, date }, signal });
  return response.data.data;
}

export interface InAppRegisterBody {
  batchId: string;
  sessionDate: string;
  startTime: string;
  endTime: string;
  entries: Array<{ enrollmentId: string; status: RegisterStatus; remarks?: string }>;
}

export async function submitInAppAttendance(body: InAppRegisterBody): Promise<RegisterSubmitResult> {
  const response = await apiClient.post<{ data: RegisterSubmitResult }>("/attendance/register", body);
  emitDataChanged("/attendance/sessions");
  emitDataChanged("/attendance/records");
  return response.data.data;
}
