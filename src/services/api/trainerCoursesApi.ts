import { apiClient, getApiClientToken } from "./apiClient";
import { listAll } from "@/features/workspace/api";
import { resolveBatchStatus } from "@/lib/batchStatus";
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

// Cached per signed-in session: keyed by the in-memory access token, so another user (or a signed-out
// client) can never be served the previous user's courses and batches.
let cachedTrainerFilters: TrainerFiltersData | null = null;
let cachedForToken: string | null = null;
let trainerFiltersInFlight: Promise<TrainerFiltersData> | null = null;

export function clearTrainerFiltersCache(): void {
  cachedTrainerFilters = null;
  cachedForToken = null;
  trainerFiltersInFlight = null;
}

/**
 * Trainer filter lists: courses and batches.
 * v1 has no combined filter route, so this loads GET /courses and GET /batches
 * (both scoped to the trainer by the backend). The v1 page size cap is 100.
 * Cached in memory so changing routes/filters never triggers repeated API calls.
 */
export async function getTrainerFiltersApi(
  forceRefresh = false
): Promise<TrainerFiltersData> {
  const token = getApiClientToken();
  if (!token || token !== cachedForToken) clearTrainerFiltersCache();
  if (!forceRefresh && cachedTrainerFilters) {
    return cachedTrainerFilters;
  }
  if (!forceRefresh && trainerFiltersInFlight) {
    return trainerFiltersInFlight;
  }

  // listAll pages through every result (no 100-row cap) and shares a 60s cache with the other trainer pages.
  trainerFiltersInFlight = Promise.all([listAll("/courses"), listAll("/batches")])
    .then(([courseRows, batchRows]) => {
      const rawData = { courses: courseRows as any[], batches: batchRows as any[] };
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
          endDate: b.endDate || null,
          institutionId: b.institutionId || null,
          institutionName: b.institutionName ? cleanDisplayString(b.institutionName) : null,
          status: resolveBatchStatus(b) || null,
        })
      );
      const data: TrainerFiltersData = {
        courses: normalizedCourses,
        batches: normalizedBatches,
      };
      cachedTrainerFilters = data;
      cachedForToken = token;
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
 * Real Trainer Courses API: GET /courses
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

  const res = await apiClient.get<TrainerCoursesResponse>("/courses", {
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
 * Real Single Trainer Course Details API: GET /courses/:courseId
 * Scoped to trainer. Returns course metadata (name, code, hours, deliveryMode, description).
 */
export async function getTrainerCourseByIdApi(
  courseId: string
): Promise<{ success: boolean; data?: TrainerCourseDetail; message?: string }> {
  const res = await apiClient.get<{
    success: boolean;
    data?: TrainerCourseDetail;
    message?: string;
  }>(`/courses/${encodeURIComponent(courseId)}`);

  if (res.data?.data) {
    res.data.data.name = cleanDisplayString(res.data.data.name || res.data.data.courseName);
    res.data.data.courseName = cleanDisplayString(res.data.data.courseName || res.data.data.name);
  }

  return res.data;
}

/**
 * Maps a v1 module row (title, description, sequence, durationHours, status)
 * onto the shape the trainer screens already render (moduleName, orderIndex, ...).
 */
const mapV1Module = (m: any, courseId: string): BackendModuleItem =>
  ({
    ...m,
    courseId: m.courseId || courseId,
    courseName: m.courseName ? cleanDisplayString(m.courseName) : undefined,
    moduleName: cleanDisplayString(m.title || m.moduleName || ""),
    title: cleanDisplayString(m.title || m.moduleName || ""),
    moduleDescription: m.description ?? "",
    orderIndex: m.sequence != null ? Number(m.sequence) : undefined,
  }) as BackendModuleItem;

/**
 * Modules of one course: GET /courses/:courseId/modules.
 * v1 has no flat modules list, so a course must be selected. Without one this
 * returns an empty list rather than calling a route that does not exist.
 */
export async function getModulesApi(params?: {
  courseId?: string;
  batchId?: string;
  search?: string;
  page?: number;
  limit?: number;
}): Promise<ModulesResponse> {
  const courseId = params?.courseId;
  if (!courseId || courseId === "all" || courseId === "none") {
    return { success: true, message: "No course selected", modules: [] };
  }

  const response = await apiClient.get<{ success: boolean; message?: string; data?: any[] }>(
    `/courses/${encodeURIComponent(courseId)}/modules`
  );
  const rows = Array.isArray(response.data?.data) ? response.data.data : [];
  return {
    success: response.data?.success ?? true,
    message: response.data?.message,
    modules: rows.map((m: any) => mapV1Module(m, courseId)),
  };
}

/**
 * Create Module: POST /courses/:courseId/modules.
 * v1 requires a course and a sequence (the module's order number).
 * Body: { title, description, sequence, durationHours }.
 */
export async function createModuleApi(payload: CreateModulePayload): Promise<{
  success: boolean;
  message: string;
  moduleId?: string;
  module?: BackendModuleItem;
}> {
  if (!payload.courseId || payload.courseId === "none" || payload.courseId === "all") {
    return { success: false, message: "Select a course before adding a module." };
  }
  if (payload.orderIndex === undefined || !Number.isInteger(payload.orderIndex)) {
    return { success: false, message: "Enter the module order (a whole number)." };
  }

  const response = await apiClient.post<{ success: boolean; message: string }>(
    `/courses/${encodeURIComponent(payload.courseId)}/modules`,
    {
      title: payload.title.trim(),
      description: payload.moduleDescription?.trim() || undefined,
      sequence: payload.orderIndex,
      durationHours: payload.durationHours,
    }
  );
  return { success: response.data.success, message: response.data.message };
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
  // v1 PUT /modules/:moduleId accepts title, description, sequence, durationHours, status.
  // A module cannot be moved to another course, so payload.courseId is not sent.
  const body: Record<string, unknown> = {};
  if (payload.moduleName !== undefined) {
    body.title = payload.moduleName.trim();
  }
  if (payload.moduleDescription !== undefined) {
    body.description = payload.moduleDescription.trim();
  }
  if (payload.durationHours !== undefined) {
    body.durationHours = payload.durationHours;
  }
  if (payload.orderIndex !== undefined) {
    body.sequence = payload.orderIndex;
  }

  const response = await apiClient.put<{ success: boolean; message: string }>(
    `/modules/${encodeURIComponent(id)}`,
    body
  );
  return { success: response.data.success, message: response.data.message };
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

  const response = await apiClient.get<DocumentsResponse>("/materials", {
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
  }>("/materials/upload", formData, {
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
  }>(`/materials/${id}`, { title });
  return response.data;
}

/**
 * Real Delete Document API: DELETE /api/documents/:id
 */
export async function deleteDocumentApi(
  id: string
): Promise<{ success: boolean; message: string }> {
  const response = await apiClient.delete<{ success: boolean; message: string }>(
    `/materials/${id}`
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
  const response = await apiClient.get(`/materials/${id}/download`, {
    params: inline ? { inline: 1 } : undefined,
    responseType: "blob",
  });
  return response.data;
}
