import { PaginationMetadata } from "./common.types";

export interface TrainerBatchItem {
  id: string;
  batchName: string;
  name?: string;
  courseId: string;
  courseName: string;
  startDate: string;
  endDate: string;
  deliveryMode: "online" | "offline" | "both" | string;
  traineeCount: number;
  progress: number;
  status: "active" | "completed" | string;
}

export interface TrainerBatchesResponse {
  success: boolean;
  statusCode?: number;
  data: TrainerBatchItem[];
  pagination: PaginationMetadata;
  message?: string;
}

export interface TrainerBatchDetail {
  id: string;
  batchName: string;
  name?: string;
  courseId: string;
  courseName: string;
  startDate: string;
  endDate: string;
  deliveryMode: string;
  status: string;
}

export interface TrainerBatchDetailResponse {
  success: boolean;
  statusCode?: number;
  data: TrainerBatchDetail;
  message?: string;
}

export interface TrainerBatchQueryParams {
  page?: number;
  limit?: number;
  courseId?: string;
  mode?: string;
  search?: string;
}

export interface TraineeModuleCompletion {
  completed: number;
  total: number;
  percentage: number;
}

export interface TraineeLessonCompletion {
  completed: number;
  total: number;
  percentage: number;
}

export interface TraineeQuizMetrics {
  completed: number;
  averageScore: number;
}

export interface TraineeAttendanceSessions {
  present: number;
  total: number;
}

export interface TraineeAttendanceMetrics {
  present: number;
  total: number;
  percentage: number;
}

export interface TrainerTraineeItem {
  id: string;
  name: string;
  email: string;
  courseId: string;
  courseName: string;
  batchId: string;
  batchName: string;
  mode: string;
  progressPct: number;
  completedModules: number;
  totalModules: number;
  moduleCompletion?: TraineeModuleCompletion;
  completedLessons?: number;
  totalLessons?: number;
  lessonCompletion?: TraineeLessonCompletion;
  quizCompleted: number;
  quizAvgScore: number;
  quiz?: TraineeQuizMetrics;
  attendancePct: number;
  attendanceSessions?: TraineeAttendanceSessions;
  attendance?: TraineeAttendanceMetrics;
  isAtRisk: boolean;
  atRiskReason: string | null;
}

export interface TrainerTraineesResponse {
  success: boolean;
  statusCode?: number;
  data: TrainerTraineeItem[];
  trainees?: TrainerTraineeItem[];
  pagination: PaginationMetadata;
  message?: string;
}

export interface TrainerTraineesQueryParams {
  page?: number;
  limit?: number;
  courseId?: string;
  batchId?: string;
  mode?: string;
  search?: string;
  riskOnly?: boolean;
}

export interface TraineeDetailData {
  trainee: {
    id: string;
    name: string;
    email: string;
    status: string;
  };
  batch: {
    id: string;
    name: string;
  };
  course: {
    id: string;
    name: string;
  };
  progress: {
    completed: number;
    total: number;
    percentage: number;
  };
  quiz: {
    score: number;
  };
  attendance: {
    percentage: number;
  };
  risk: {
    isAtRisk: boolean;
    reason: string | null;
  };
}

export interface TraineeDetailResponse {
  success: boolean;
  statusCode?: number;
  data: TraineeDetailData;
  message?: string;
}
