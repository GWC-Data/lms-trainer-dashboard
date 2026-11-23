import type { PaginationMetadata } from "./trainerCourses.types";

export interface AssignmentItem {
  id: string;
  title: string;
  courseId: string;
  courseName?: string;
  batchId: string;
  batchName?: string;
  trainerId?: string;
  dueDate: string;
  attachmentUrl?: string | null;
  attachmentName?: string | null;
  attachmentType?: string | null;
  attachmentSize?: number | null;
  totalSubmissions?: number;
  gradedSubmissions?: number;
  pendingSubmissions?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface AssignmentSubmissionItem {
  id: string;
  assignmentId: string;
  traineeId: string;
  traineeName?: string;
  traineeEmail?: string;
  traineeCustomId?: string;
  status: "submitted" | "graded" | "scored" | "pending" | "reviewed";
  obtainedMarks?: number | null;
  obtainedPercentage?: number | null;
  feedback?: string | null;
  answerFileUrl?: string | null;
  submissionText?: string | null;
  submittedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface AssignmentsResponse {
  success: boolean;
  message?: string;
  assignments: AssignmentItem[];
  pagination?: PaginationMetadata;
}

export interface AssignmentDetailResponse {
  success: boolean;
  message?: string;
  assignment?: AssignmentItem;
  submissions?: AssignmentSubmissionItem[];
}

export interface SubmissionsResponse {
  success: boolean;
  message?: string;
  submissions: AssignmentSubmissionItem[];
}

export interface ScoreSubmissionPayload {
  obtainedMarks: number;
  feedback?: string;
}

export interface ScoreSubmissionResponse {
  success: boolean;
  message?: string;
  submission?: AssignmentSubmissionItem;
}

export interface CreateAssignmentResponse {
  success: boolean;
  statusCode?: number;
  message: string;
  assignment?: AssignmentItem;
}
