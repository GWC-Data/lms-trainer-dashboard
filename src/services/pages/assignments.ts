import type { ScopeBatch } from "@/features/projects/useBatchScope";

export const ASSIGNMENTS_PAGE = "/trainer/pages/assignments";

export interface AssignmentRow extends Record<string, unknown> {
  id: string;
  title: string;
  attachmentName: string | null;
  courseName: string;
  batchName: string;
  institutionName: string | null;
  scheduledEnd: string | null;
  maxMarks: number;
  status: string;
  eligibleCount: number;
  evaluatedCount: number;
  deletable: boolean;
}

export interface AssignmentSummary {
  total: number;
  published: number;
  pendingEvaluations: number;
}

export interface AssignmentFilterOptions {
  batches: ScopeBatch[];
}

export interface AssignmentDetail {
  id: string;
  title: string;
  description: string | null;
  status: "DRAFT" | "PUBLISHED" | "CLOSED";
  maxMarks: number;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  courseName: string;
  batchName: string;
  batchStatus: string;
  institutionName: string | null;
  attachmentName: string | null;
  attachmentMimeType: string | null;
  attachmentSizeBytes: number | null;
  deletable: boolean;
  eligibleCount: number;
  evaluatedCount: number;
}

export interface AssignmentScopeEntry {
  id: string;
  batchId: string;
  batchName: string;
  institutionId: string | null;
  institutionName: string | null;
  status: string;
  startDate: string | null;
  endDate: string | null;
  hasActivity: boolean;
}

export interface AssignmentFormRecord {
  id: string;
  title: string;
  description: string | null;
  status: "DRAFT" | "PUBLISHED" | "CLOSED";
  maxMarks: number;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  courseId: string;
  courseName: string;
  batchId: string;
  batchName: string;
  institutionId: string | null;
  institutionName: string | null;
  attachmentName: string | null;
  attachmentSizeBytes: number | null;
  evaluatedCount: number;
  scopeBatches: AssignmentScopeEntry[];
}

export interface AssignmentFormBatch {
  id: string;
  name: string;
  code: string | null;
  courseId: string;
  courseName: string;
  institutionId: string;
  institutionName: string;
  effectiveStatus: string;
  startDate: string | null;
  endDate: string | null;
}

export interface AssignmentFormData {
  assignment: AssignmentFormRecord;
  batches: AssignmentFormBatch[];
}

export interface AssignmentRegisterRow extends Record<string, unknown> {
  enrollmentId: string;
  registrationNumber: string | null;
  name: string;
  status: "PENDING" | "EVALUATED";
  maxMarks: number;
  obtainedMarks: number | null;
  remarks: string | null;
  evaluatedAt: string | null;
  evaluatedBy: string | null;
  version: number;
}

export interface AssignmentMarkRow extends Record<string, unknown> {
  assignmentId: string;
  assignmentTitle: string;
  enrollmentId: string;
  registrationNumber: string | null;
  traineeName: string | null;
  courseName: string;
  batchName: string;
  maxMarks: number;
  obtainedMarks: number | null;
  remarks: string | null;
  status: "PENDING" | "EVALUATED";
  evaluatedAt: string | null;
  version: number;
}

export interface AssignmentMarksSummary {
  evaluated: number;
  pending: number;
  avgMarks: number | null;
}

export interface AssignmentMarksOptions {
  batches: ScopeBatch[];
  assignments: {
    id: string;
    title: string;
    batchId: string;
    courseId: string;
    institutionId: string;
    batchName: string;
    batchStatus: string;
  }[];
}
