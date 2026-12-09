import type { ScopeBatch } from "@/features/projects/useBatchScope";

export const PROJECTS_PAGE = "/trainer/pages/projects";

export type ProjectStatus = "PUBLISHED" | "CLOSED";

export interface ProjectCounts {
  assignedTrainees: number;
  submittedCount: number;
  lateCount: number;
  evaluatedCount: number;
}

export interface AssignedProjectRow extends ProjectCounts, Record<string, unknown> {
  id: string;
  title: string;
  courseName: string | null;
  deadline: string;
  status: ProjectStatus;
  maxMarks: number | null;
  mine: boolean;
  batchNames: string[];
}

export interface ProjectScopeOptions {
  batches: ScopeBatch[];
}

export interface ProjectBatchRef {
  id: string;
  name: string;
  institutionId: string | null;
  institutionName: string | null;
}

export interface ProjectAssignmentDetail extends ProjectCounts {
  id: string;
  title: string;
  description: string;
  deadline: string;
  status: ProjectStatus;
  courseId: string;
  courseName: string | null;
  maxMarks: number | null;
  createdByName: string | null;
  batches: ProjectBatchRef[];
}

export type ProjectMarkStatus = "EVALUATED" | "PENDING" | "NOT_SUBMITTED";

export interface ProjectRegisterRow extends Record<string, unknown> {
  enrollmentId: string;
  registrationNumber: string | null;
  name: string;
  batchName: string;
  submissionId: string | null;
  fileName: string | null;
  submittedAt: string | null;
  isLate: boolean;
  status: ProjectMarkStatus;
  obtainedMarks: number | null;
  remarks: string | null;
  evaluatedAt: string | null;
  evaluatedBy: string | null;
  version: number;
}

export interface ProjectRegisterSummary {
  eligible: number;
  submitted: number;
  evaluated: number;
  pending: number;
  notSubmitted: number;
}

export interface ProjectSubmissionRow extends Record<string, unknown> {
  projectAssignmentId?: string;
  projectTitle?: string;
  enrollmentId?: string;
  registrationNumber: string | null;
  traineeName: string | null;
  courseName: string;
  batchName: string;
  submissionId: string | null;
  fileName: string | null;
  mimeType?: string | null;
  sizeBytes?: number | null;
  submittedAt: string | null;
  isLate?: boolean;
  maxMarks?: number | null;
  marks?: number | null;
  remarks?: string | null;
  status: ProjectMarkStatus | "UNLINKED";
  version?: number;
}

export interface ProjectSubmissionsSummary {
  evaluated: number;
  pending: number;
  avgMarks: number | null;
}

export interface ProjectOption {
  id: string;
  title: string;
  maxMarks: number | null;
  courseId: string;
  batches: { id: string; name: string; institutionId: string }[];
}

export interface ProjectSubmissionsOptions extends ProjectScopeOptions {
  projects: ProjectOption[];
}

export interface ProjectSubmissionDetail {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  traineeName: string | null;
  registrationNumber: string | null;
  institutionName: string;
  courseName: string;
  batchName: string;
  assignmentId: string | null;
  maxMarks: number | null;
  enrollmentId: string | null;
  markStatus: "EVALUATED" | "PENDING";
  obtainedMarks: number | null;
  remarks: string | null;
  version: number;
}

export interface ProjectBatchOption {
  id: string;
  name: string;
  courseId: string;
  courseName: string;
  institutionId: string;
  institutionName: string;
  effectiveStatus: string;
  startDate: string | null;
  endDate: string | null;
  enrolledCount: number;
}
