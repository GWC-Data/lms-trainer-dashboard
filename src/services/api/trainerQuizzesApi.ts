import { apiClient, deduplicatedGet } from "./apiClient";
import { cleanDisplayString } from "@/lib/utils";
import type {
  TrainerQuizzesResult,
  BackendQuizItem,
  QuizResultsResponse,
  CreateQuizResponse,
  UpdateQuizPayload,
  UpdateQuizResponse,
} from "../types/trainerQuizzes.types";

export interface TrainerQuizFilterParams {
  courseId?: string;
  batchId?: string;
  moduleId?: string;
  status?: string;
  search?: string;
  page?: number;
  limit?: number;
}

/**
 * Returns quizzes scoped to the authenticated trainer's authorized courses and batches.
 * GET /api/trainer/quizzes
 */
export async function getTrainerQuizzesApi(
  params?: TrainerQuizFilterParams
): Promise<TrainerQuizzesResult> {
  const cleanParams: Record<string, string | number> = {};
  if (params?.page && params.page > 0) cleanParams.page = params.page;
  if (params?.limit && params.limit > 0) cleanParams.limit = params.limit;
  if (params?.batchId && params.batchId !== "all") cleanParams.batchId = params.batchId;
  if (params?.courseId && params.courseId !== "all" && params.courseId !== "none") {
    cleanParams.courseId = params.courseId;
  }
  if (params?.moduleId && params.moduleId !== "all") cleanParams.moduleId = params.moduleId;
  if (params?.status && params.status !== "all") cleanParams.status = params.status;
  if (params?.search && params.search.trim()) cleanParams.search = params.search.trim();

  const queryStr = new URLSearchParams(
    Object.entries(cleanParams).map(([k, v]) => [k, String(v)])
  ).toString();
  const url = `/api/trainer/quizzes${queryStr ? `?${queryStr}` : ""}`;

  const data = await deduplicatedGet<TrainerQuizzesResult>(url);

  if (data && Array.isArray(data.quizzes)) {
    data.quizzes = data.quizzes.map((q) => ({
      ...q,
      title: cleanDisplayString(q.title),
      courseName: cleanDisplayString(q.courseName),
      batchName: cleanDisplayString(q.batchName),
      moduleName: cleanDisplayString(q.moduleName),
    }));
  }

  return data || { success: true, quizzes: [] };
}

/**
 * Upload Quiz with Excel Spreadsheet: POST /api/quizzes/upload
 * Accepts multipart/form-data containing file, title, courseId, batchId, moduleId?, numberOfQuestions?, status?
 */
export async function uploadQuizApi(
  formData: FormData
): Promise<CreateQuizResponse> {
  const response = await apiClient.post<CreateQuizResponse>(
    "/api/quizzes/upload",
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
 * Update Quiz Metadata: PUT /api/quizzes/:id
 */
export async function updateQuizApi(
  id: string,
  payload: UpdateQuizPayload
): Promise<UpdateQuizResponse> {
  const response = await apiClient.put<UpdateQuizResponse>(
    `/api/quizzes/${encodeURIComponent(id)}`,
    payload
  );
  return response.data;
}

/**
 * Delete Quiz: DELETE /api/quizzes/:id
 */
export async function deleteQuizApi(
  id: string
): Promise<{ success: boolean; statusCode?: number; message: string }> {
  const response = await apiClient.delete<{
    success: boolean;
    statusCode?: number;
    message: string;
  }>(`/api/quizzes/${encodeURIComponent(id)}`);
  return response.data;
}

/**
 * Quiz Results and Trainee Attempts: GET /api/quizzes/:id/results
 */
export async function getQuizResultsApi(
  quizId: string
): Promise<QuizResultsResponse> {
  const data = await deduplicatedGet<QuizResultsResponse>(
    `/api/quizzes/${encodeURIComponent(quizId)}/results`
  );
  if (data?.results && Array.isArray(data.results)) {
    data.results = data.results.map((r) => ({
      ...r,
      traineeName: cleanDisplayString(r.traineeName),
    }));
  }
  return data || { success: true, results: [] };
}
