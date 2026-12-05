import type { PaginationMetadata } from "./trainerCourses.types";

export interface BackendQuizItem {
  id: string;
  title: string;
  courseId?: string;
  courseName?: string;
  batchId?: string;
  batchName?: string;
  moduleId?: string;
  moduleName?: string;
  type?: string;
  totalQuestions?: number;
  passingScorePct?: number;
  durationMinutes?: number;
  maxAttempts?: number;
  status?: "draft" | "published" | "Draft" | "Published" | string;
  passRate?: number | string;
  totalAttempts?: number;
  totalPassed?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface TrainerQuizzesResult {
  success: boolean;
  message?: string;
  quizzes: BackendQuizItem[];
  pagination?: PaginationMetadata;
}

export interface TraineeQuizResultItem {
  id: string;
  attemptId?: string;
  traineeId: string;
  traineeName?: string;
  traineeEmail?: string;
  traineeCustomId?: string;
  score?: number | null;
  percentage?: number | null;
  totalQuestions?: number;
  correctAnswers?: number;
  status?: "passed" | "failed" | "in_progress" | string;
  submittedAt?: string | null;
  durationSeconds?: number | null;
}

export interface QuizResultsResponse {
  success: boolean;
  message?: string;
  quizId?: string;
  title?: string;
  totalAttempts?: number;
  passedCount?: number;
  failedCount?: number;
  passRate?: number;
  results?: TraineeQuizResultItem[];
}

export interface CreateQuizResponse {
  success: boolean;
  statusCode?: number;
  message: string;
  quizId?: string;
}

export interface UpdateQuizPayload {
  title?: string;
  status?: "draft" | "published";
  totalQuestions?: number;
  passingScorePct?: number;
  durationMinutes?: number;
  maxAttempts?: number;
  courseId?: string;
  batchId?: string;
  moduleId?: string;
}

export interface UpdateQuizResponse {
  success: boolean;
  statusCode?: number;
  message: string;
  quiz?: BackendQuizItem;
}
