import { deduplicatedGet } from "./apiClient";
import {
  TrainerBatchQueryParams,
  TrainerBatchesResponse,
  TrainerBatchDetailResponse,
  TrainerTraineesQueryParams,
  TrainerTraineesResponse,
  TraineeDetailResponse,
} from "../types/trainerBatches.types";
import { cleanDisplayString } from "@/lib/utils";

/**
 * Real Trainer Batches API: GET /api/trainer/batches
 * Scoped strictly to batches assigned to the trainer in BigQuery.
 */
export async function getTrainerBatchesApi(
  params?: TrainerBatchQueryParams
): Promise<TrainerBatchesResponse> {
  const query = new URLSearchParams();
  if (params?.page) query.set("page", String(params.page));
  if (params?.limit) query.set("limit", String(params.limit));
  if (params?.courseId && params.courseId !== "all") query.set("courseId", params.courseId);
  if (params?.mode && params.mode !== "all") query.set("mode", params.mode);
  if (params?.search?.trim()) query.set("search", params.search.trim());

  const queryString = query.toString();
  const url = `/api/trainer/batches${queryString ? `?${queryString}` : ""}`;

  const res = await deduplicatedGet<TrainerBatchesResponse>(url);
  if (res?.data && Array.isArray(res.data)) {
    res.data = res.data.map((b) => ({
      ...b,
      batchName: cleanDisplayString(b.batchName || b.name || "Batch"),
      courseName: cleanDisplayString(b.courseName),
    }));
  }
  return res;
}

/**
 * Real Trainer Batch Details API: GET /api/trainer/batches/:batchId
 */
export async function getTrainerBatchByIdApi(
  batchId: string
): Promise<TrainerBatchDetailResponse> {
  const res = await deduplicatedGet<TrainerBatchDetailResponse>(
    `/api/trainer/batches/${encodeURIComponent(batchId)}`
  );
  if (res?.data) {
    res.data = {
      ...res.data,
      batchName: cleanDisplayString(res.data.batchName || res.data.name || "Batch"),
      courseName: cleanDisplayString(res.data.courseName),
    };
  }
  return res;
}

/**
 * Real Trainer Trainees API: GET /api/trainer/trainees
 * Scoped strictly to trainees enrolled in trainer's assigned batches.
 */
export async function getTrainerTraineesApi(
  params?: TrainerTraineesQueryParams
): Promise<TrainerTraineesResponse> {
  const query = new URLSearchParams();
  if (params?.page) query.set("page", String(params.page));
  if (params?.limit) query.set("limit", String(params.limit));
  if (params?.courseId && params.courseId !== "all") query.set("courseId", params.courseId);
  if (params?.batchId && params.batchId !== "all") query.set("batchId", params.batchId);
  if (params?.mode && params.mode !== "all") query.set("mode", params.mode);
  if (params?.search?.trim()) query.set("search", params.search.trim());
  if (params?.riskOnly) query.set("riskOnly", "true");

  const queryString = query.toString();
  const url = `/api/trainer/trainees${queryString ? `?${queryString}` : ""}`;

  const res = await deduplicatedGet<TrainerTraineesResponse>(url);
  const list = res?.data || res?.trainees || [];
  if (Array.isArray(list)) {
    const cleaned = list.map((t) => ({
      ...t,
      name: cleanDisplayString(t.name || "Trainee"),
      courseName: cleanDisplayString(t.courseName),
      batchName: cleanDisplayString(t.batchName),
    }));
    res.data = cleaned;
    res.trainees = cleaned;
  }
  return res;
}

/**
 * Real Trainer Trainee Details API: GET /api/trainer/trainees/:traineeId
 */
export async function getTrainerTraineeByIdApi(
  traineeId: string,
  batchId?: string
): Promise<TraineeDetailResponse> {
  const query = new URLSearchParams();
  if (batchId && batchId !== "all") query.set("batchId", batchId);
  const queryString = query.toString();
  const url = `/api/trainer/trainees/${encodeURIComponent(traineeId)}${
    queryString ? `?${queryString}` : ""
  }`;

  const res = await deduplicatedGet<TraineeDetailResponse>(url);
  if (res?.data) {
    if (res.data.trainee) {
      res.data.trainee.name = cleanDisplayString(res.data.trainee.name || "Trainee");
    }
    if (res.data.course) {
      res.data.course.name = cleanDisplayString(res.data.course.name);
    }
    if (res.data.batch) {
      res.data.batch.name = cleanDisplayString(res.data.batch.name);
    }
  }
  return res;
}
