import { apiClient, deduplicatedGet } from "./apiClient";
import { cleanDisplayString } from "@/lib/utils";
import type {
  AssignmentsResponse,
  AssignmentItem,
  AssignmentDetailResponse,
  AssignmentSubmissionItem,
  SubmissionsResponse,
  ScoreSubmissionPayload,
  ScoreSubmissionResponse,
  CreateAssignmentResponse,
} from "../types/trainerAssignments.types";

export interface TrainerAssignmentFilterParams {
  courseId?: string;
  batchId?: string;
  search?: string;
  page?: number;
  limit?: number;
}

/**
 * Returns assignments scoped to the authenticated trainer's authorized scope.
 * GET /api/assignments
 */
export async function getAssignmentsApi(
  params?: TrainerAssignmentFilterParams
): Promise<AssignmentsResponse> {
  const queryParams: Record<string, string | number> = {};
  if (params?.page && params.page > 0) queryParams.page = params.page;
  if (params?.limit && params.limit > 0) queryParams.limit = params.limit;
  if (params?.courseId && params.courseId !== "all" && params.courseId !== "none") {
    queryParams.courseId = params.courseId;
  }
  if (params?.batchId && params.batchId !== "all") {
    queryParams.batchId = params.batchId;
  }
  if (params?.search && params.search.trim()) {
    queryParams.search = params.search.trim();
  }

  const queryStr = new URLSearchParams(
    Object.entries(queryParams).map(([k, v]) => [k, String(v)])
  ).toString();
  const url = `/api/assignments${queryStr ? `?${queryStr}` : ""}`;

  const data = await deduplicatedGet<AssignmentsResponse>(url);

  if (data && Array.isArray(data.assignments)) {
    data.assignments = data.assignments.map((a) => ({
      ...a,
      title: cleanDisplayString(a.title),
      courseName: cleanDisplayString(a.courseName),
      batchName: cleanDisplayString(a.batchName),
    }));
  }

  return data || { success: true, assignments: [] };
}

/**
 * Real Create Assignment API: POST /api/assignments
 * Accepts multipart/form-data containing title, batchId, courseId, dueDate, and optional file.
 */
export async function createAssignmentApi(
  formData: FormData
): Promise<CreateAssignmentResponse> {
  const response = await apiClient.post<CreateAssignmentResponse>(
    "/api/assignments",
    formData,
    {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    }
  );
  return response.data;
}

/**
 * Single Assignment Details API: GET /api/assignments/:id
 */
export async function getAssignmentByIdApi(
  id: string
): Promise<AssignmentDetailResponse> {
  const data = await deduplicatedGet<AssignmentDetailResponse>(
    `/api/assignments/${encodeURIComponent(id)}`
  );
  if (data?.assignment) {
    data.assignment.title = cleanDisplayString(data.assignment.title);
    data.assignment.courseName = cleanDisplayString(data.assignment.courseName);
    data.assignment.batchName = cleanDisplayString(data.assignment.batchName);
  }
  return data;
}

/**
 * Delete Assignment API: DELETE /api/assignments/:id
 */
export async function deleteAssignmentApi(
  id: string
): Promise<{ success: boolean; statusCode?: number; message: string }> {
  const response = await apiClient.delete<{
    success: boolean;
    statusCode?: number;
    message: string;
  }>(`/api/assignments/${encodeURIComponent(id)}`);
  return response.data;
}

/**
 * Real Assignment Submissions API: GET /api/assignments/:assignmentId/submissions
 */
export async function getAssignmentSubmissionsApi(
  assignmentId: string
): Promise<AssignmentSubmissionItem[]> {
  const data = await deduplicatedGet<SubmissionsResponse>(
    `/api/assignments/${encodeURIComponent(assignmentId)}/submissions`
  );
  const list = data?.submissions || [];
  return list.map((s) => ({
    ...s,
    traineeName: cleanDisplayString(s.traineeName),
  }));
}

/**
 * Real Score Submission API: PUT /api/assignments/:assignmentId/submissions/:submissionId/score
 */
export async function scoreAssignmentSubmissionApi(
  assignmentId: string,
  submissionId: string,
  payload: ScoreSubmissionPayload
): Promise<ScoreSubmissionResponse> {
  const response = await apiClient.put<ScoreSubmissionResponse>(
    `/api/assignments/${encodeURIComponent(assignmentId)}/submissions/${encodeURIComponent(submissionId)}/score`,
    payload
  );
  return response.data;
}
