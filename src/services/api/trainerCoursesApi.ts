import { apiClient } from "./apiClient";
import { cleanDisplayString } from "@/lib/utils";
import type {
  TrainerFiltersData,
  CourseFilterItem,
  BatchFilterItem,
  TrainerCoursesResponse,
  TrainerCourseItem,
  TrainerCourseDetail,
  ModulesResponse,
  BackendModuleItem,
  CreateModulePayload,
  UpdateModulePayload,
  DocumentsResponse,
  BackendDocumentItem,
} from "../types/trainerCourses.types";

let cachedTrainerFilters: TrainerFiltersData | null = null;
let trainerFiltersInFlight: Promise<TrainerFiltersData> | null = null;

export function clearTrainerFiltersCache(): void {
  cachedTrainerFilters = null;
  trainerFiltersInFlight = null;
}

/**
 * Combined Trainer Filter API: GET /api/trainer/filters
 * Returns courses and batches together in a single request.
 * Cached in memory so changing routes/filters never triggers repeated API calls.
 */
export async function getTrainerFiltersApi(
  forceRefresh = false
): Promise<TrainerFiltersData> {
  if (!forceRefresh && cachedTrainerFilters) {
    return cachedTrainerFilters;
  }
  if (!forceRefresh && trainerFiltersInFlight) {
    return trainerFiltersInFlight;
  }

  trainerFiltersInFlight = apiClient
    .get<{ success: boolean; data?: { courses?: any[]; batches?: any[] } }>(
      "/api/trainer/filters"
    )
    .then((res) => {
      const rawData = res.data?.data || { courses: [], batches: [] };
      const normalizedCourses: CourseFilterItem[] = (rawData.courses || []).map(
        (c: any) => ({
          id: c.id,
          courseName: cleanDisplayString(c.courseName || c.name),
          name: cleanDisplayString(c.name || c.courseName),
          courseId: c.id,
        })
      );
      const normalizedBatches: BatchFilterItem[] = (rawData.batches || []).map(
        (b: any) => ({
          id: b.id,
          batchName: cleanDisplayString(b.batchName || b.name),
          name: cleanDisplayString(b.name || b.batchName),
          batchId: b.id,
          courseId: b.courseId || null,
          courseName: b.courseName ? cleanDisplayString(b.courseName) : null,
          startDate: b.startDate || null,
        })
      );
      const data: TrainerFiltersData = {
        courses: normalizedCourses,
        batches: normalizedBatches,
      };
      cachedTrainerFilters = data;
      trainerFiltersInFlight = null;
      return data;
    })
    .catch((err) => {
      trainerFiltersInFlight = null;
      throw err;
    });

  return trainerFiltersInFlight;
}

/**
 * Real Trainer Courses API: GET /api/trainer/courses
 * Bearer JWT authenticated. Returns courses scoped strictly to the trainer with pagination.
 */
export async function getTrainerCoursesApi(params?: {
  page?: number;
  limit?: number;
  search?: string;
  courseId?: string;
  batchId?: string;
}): Promise<TrainerCoursesResponse> {
  const queryParams: Record<string, string | number> = {};
  if (params?.page && params.page > 0) queryParams.page = params.page;
  if (params?.limit && params.limit > 0) queryParams.limit = params.limit;
  if (params?.search && params.search.trim()) queryParams.search = params.search.trim();
  if (params?.courseId && params.courseId !== "all") queryParams.courseId = params.courseId;
  if (params?.batchId && params.batchId !== "all") queryParams.batchId = params.batchId;

  const res = await apiClient.get<TrainerCoursesResponse>("/api/trainer/courses", {
    params: Object.keys(queryParams).length > 0 ? queryParams : undefined,
  });

  const rawList = res.data?.data || (res.data as any)?.courses || [];
  const list: TrainerCourseItem[] = rawList.map((c: any) => ({
    ...c,
    name: cleanDisplayString(c.name || c.courseName),
    courseName: cleanDisplayString(c.courseName || c.name),
  }));

  return {
    ...res.data,
    data: list,
    courses: list,
  };
}

/**
 * Real Single Trainer Course Details API: GET /api/trainer/courses/:courseId
 * Scoped to trainer. Returns course metadata (name, code, hours, deliveryMode, description).
 */
export async function getTrainerCourseByIdApi(
  courseId: string
): Promise<{ success: boolean; data?: TrainerCourseDetail; message?: string }> {
  const res = await apiClient.get<{
    success: boolean;
    data?: TrainerCourseDetail;
    message?: string;
  }>(`/api/trainer/courses/${encodeURIComponent(courseId)}`);

  if (res.data?.data) {
    res.data.data.name = cleanDisplayString(res.data.data.name || res.data.data.courseName);
    res.data.data.courseName = cleanDisplayString(res.data.data.courseName || res.data.data.name);
  }

  return res.data;
}

/**
 * Real Modules API: GET /modules
 * Bearer JWT authenticated. Scoped to trainer's authorized courses and batches.
 */
export async function getModulesApi(params?: {
  courseId?: string;
  batchId?: string;
  search?: string;
  page?: number;
  limit?: number;
}): Promise<ModulesResponse> {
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

  const response = await apiClient.get<ModulesResponse>("/modules", {
    params: Object.keys(queryParams).length > 0 ? queryParams : undefined,
  });

  if (response.data && Array.isArray(response.data.modules)) {
    response.data.modules = response.data.modules.map((m: any) => ({
      ...m,
      courseName: cleanDisplayString(m.courseName),
      moduleName: cleanDisplayString(m.moduleName || m.title),
      title: cleanDisplayString(m.title || m.moduleName),
    }));
  }
  return response.data;
}

/**
 * Real Create Module API: POST /modules
 * Bearer JWT authenticated. Backend verifies trainer authorization for courseId.
 */
export async function createModuleApi(payload: CreateModulePayload): Promise<{
  success: boolean;
  message: string;
  moduleId?: string;
  module?: BackendModuleItem;
}> {
  const response = await apiClient.post<{
    success: boolean;
    message: string;
    moduleId?: string;
    module?: BackendModuleItem;
  }>("/modules", {
    title: payload.title.trim(),
    moduleName: payload.title.trim(),
    courseId: payload.courseId,
    batchId: payload.batchId,
    moduleDescription: payload.moduleDescription?.trim() || undefined,
    durationHours: payload.durationHours,
    orderIndex: payload.orderIndex,
  });
  return response.data;
}

/**
 * Real Update Module API: PUT /modules/:id
 * Updates module title, description, orderIndex, or durationHours.
 */
export async function updateModuleApi(
  id: string,
  payload: UpdateModulePayload
): Promise<{
  success: boolean;
  message: string;
  module?: BackendModuleItem;
}> {
  const body: Record<string, any> = {};
  if (payload.moduleName !== undefined) {
    body.moduleName = payload.moduleName.trim();
    body.title = payload.moduleName.trim();
  }
  if (payload.moduleDescription !== undefined) {
    body.moduleDescription = payload.moduleDescription.trim();
  }
  if (payload.durationHours !== undefined) {
    body.durationHours = payload.durationHours;
  }
  if (payload.orderIndex !== undefined) {
    body.orderIndex = payload.orderIndex;
  }
  if (payload.courseId !== undefined) {
    body.courseId = payload.courseId;
  }

  const response = await apiClient.put<{
    success: boolean;
    message: string;
    module?: BackendModuleItem;
  }>(`/modules/${encodeURIComponent(id)}`, body);

  return response.data;
}

/**
 * Real Delete Module API: DELETE /modules/:id
 * Deletes a module and logs audit trail.
 */
export async function deleteModuleApi(
  id: string
): Promise<{ success: boolean; message: string }> {
  const response = await apiClient.delete<{
    success: boolean;
    message: string;
  }>(`/modules/${encodeURIComponent(id)}`);

  return response.data;
}

/**
 * Real Documents API: GET /api/documents
 * Query params: courseId, batchId, moduleId, search, page, limit
 */
export async function getDocumentsApi(params?: {
  courseId?: string;
  batchId?: string;
  moduleId?: string;
  search?: string;
  page?: number;
  limit?: number;
}): Promise<DocumentsResponse> {
  const queryParams: Record<string, string | number> = {};
  if (params?.page && params.page > 0) queryParams.page = params.page;
  if (params?.limit && params.limit > 0) queryParams.limit = params.limit;
  if (params?.courseId && params.courseId !== "all" && params.courseId !== "none") {
    queryParams.courseId = params.courseId;
  }
  if (params?.batchId && params.batchId !== "all") {
    queryParams.batchId = params.batchId;
  }
  if (params?.moduleId && params.moduleId !== "all" && params.moduleId !== "") {
    queryParams.moduleId = params.moduleId;
  }
  if (params?.search && params.search.trim()) {
    queryParams.search = params.search.trim();
  }

  const response = await apiClient.get<DocumentsResponse>("/api/documents", {
    params: Object.keys(queryParams).length > 0 ? queryParams : undefined,
  });

  if (response.data && Array.isArray(response.data.documents)) {
    response.data.documents = response.data.documents.map((d: any) => ({
      ...d,
      courseName: cleanDisplayString(d.courseName),
      batchName: cleanDisplayString(d.batchName),
      moduleName: cleanDisplayString(d.moduleName),
      lessonTitle: cleanDisplayString(d.lessonTitle),
    }));
  }
  return response.data;
}

/**
 * Real Document Upload API: POST /api/documents/upload
 * Multipart form data containing: file, title, courseId, batchId, moduleId
 */
export async function uploadDocumentApi(formData: FormData): Promise<{
  success: boolean;
  message: string;
  document?: BackendDocumentItem;
}> {
  const response = await apiClient.post<{
    success: boolean;
    message: string;
    document?: BackendDocumentItem;
  }>("/api/documents/upload", formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });
  return response.data;
}

/**
 * Real Update Document API: PUT /api/documents/:id
 */
export async function updateDocumentApi(
  id: string,
  title: string
): Promise<{ success: boolean; message: string; document?: BackendDocumentItem }> {
  const response = await apiClient.put<{
    success: boolean;
    message: string;
    document?: BackendDocumentItem;
  }>(`/api/documents/${id}`, { title });
  return response.data;
}

/**
 * Real Delete Document API: DELETE /api/documents/:id
 */
export async function deleteDocumentApi(
  id: string
): Promise<{ success: boolean; message: string }> {
  const response = await apiClient.delete<{ success: boolean; message: string }>(
    `/api/documents/${id}`
  );
  return response.data;
}

/**
 * Real Download Document File API: GET /api/documents/:id/download
 * Used to stream/fetch document bytes from GCP storage via authenticated backend route.
 */
export async function downloadDocumentFileApi(
  id: string,
  inline = false
): Promise<Blob> {
  const response = await apiClient.get(`/api/documents/${id}/download`, {
    params: inline ? { inline: 1 } : undefined,
    responseType: "blob",
  });
  return response.data;
}
