import type { PaginationMetadata } from "./common.types";
export type { PaginationMetadata };

export interface CourseFilterItem {
  id: string;
  name: string;
  courseName?: string;
  courseId?: string;
}

export interface BatchFilterItem {
  id: string;
  name: string;
  batchName?: string;
  batchId?: string;
  courseId?: string | null;
  courseName?: string | null;
  institutionId?: string | null;
  institutionName?: string | null;
  /** Effective lifecycle status (PLANNED | ACTIVE | ENDED | COMPLETED | CANCELLED). */
  status?: string | null;
  startDate?: string | null;
  endDate?: string | null;
}

export interface TrainerFiltersData {
  courses: CourseFilterItem[];
  batches: BatchFilterItem[];
}

export interface TrainerCourseItem {
  id: string;
  name: string;
  courseName?: string;
  courseCode?: string;
  description?: string;
  level?: string;
  image?: string;
  domains?: number;
  hours?: string | number;
  progress?: number;
  batches?: Array<{
    id: string;
    name: string;
    batchName?: string;
    mode?: string;
    startDate?: string;
  }>;
}

export interface TrainerCourseDetail {
  id: string;
  name: string;
  courseName?: string;
  courseCode?: string;
  description?: string;
  deliveryMode?: string;
  hours?: string | number;
  image?: string;
}

export interface TrainerCoursesResponse {
  success: boolean;
  data: TrainerCourseItem[];
  courses: TrainerCourseItem[];
  pagination?: PaginationMetadata;
  message?: string;
}

export interface BackendModuleItem {
  id: string;
  courseId: string;
  courseName?: string;
  moduleName: string;
  title?: string;
  moduleDescription?: string;
  durationHours?: number;
  orderIndex?: number;
  lessonsCount?: number;
  deliveryMode?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ModulesResponse {
  success: boolean;
  message?: string;
  modules: BackendModuleItem[];
  pagination?: PaginationMetadata;
  total?: number;
}

export interface CreateModulePayload {
  title: string;
  courseId?: string;
  batchId?: string;
  moduleDescription?: string;
  durationHours?: number;
  orderIndex?: number;
}

export interface UpdateModulePayload {
  moduleName?: string;
  moduleDescription?: string;
  durationHours?: number;
  orderIndex?: number;
  courseId?: string;
}

export interface BackendDocumentItem {
  id: string;
  title: string;
  fileUrl?: string;
  fileType?: string;
  fileSize?: number;
  courseId?: string;
  courseName?: string;
  batchId?: string;
  batchName?: string;
  moduleId?: string;
  moduleName?: string;
  lessonId?: string;
  lessonTitle?: string;
  uploadedAt?: string;
  createdAt?: string;
  originalFileName?: string;
}

export interface DocumentsResponse {
  success: boolean;
  message?: string;
  documents: BackendDocumentItem[];
  pagination?: PaginationMetadata;
}
