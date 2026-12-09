export const TRAINEES_PAGE = "/trainer/pages/trainees";

export interface TraineeBatchRef {
  batchId: string;
  batchName: string;
  courseId: string;
  courseName: string;
  institutionName: string;
}

export interface TraineeRow extends Record<string, unknown> {
  id: string;
  firstName: string;
  lastName: string | null;
  email: string;
  registrationNumber: string | null;
  rollNumber: string | null;
  status: string;
  overallProgressPct: number | null;
  attendancePct: number | null;
  assignedBatches: TraineeBatchRef[];
}

export interface TraineeSummary {
  uniqueTrainees: number;
  assignedBatches: number | null;
  averageAttendance: number | null;
}

export interface TraineeBatchOption {
  id: string;
  name: string;
  code: string | null;
  courseId: string;
  courseName: string;
  courseCode: string | null;
  institutionId: string;
  institutionName: string;
}

export interface TraineeFilterOptions {
  batches: TraineeBatchOption[];
}

export interface TraineeEnrolment {
  batchId: string;
  batchName: string;
  courseId: string;
  courseName: string;
  institutionId: string;
  institutionName: string;
  enrollmentStatus: string;
}

export interface TraineeDetail extends Record<string, unknown> {
  id: string;
  firstName: string;
  lastName: string | null;
  email: string | null;
  phone: string | null;
  registrationNumber: string | null;
  status: string;
  profilePhotoPath: string | null;
  dateOfBirth: string | null;
  gender: string | null;
  traineeType: string | null;
  rollNumber: string | null;
  department: string | null;
  yearOfStudy: number | null;
  employerName: string | null;
  employeeCode: string | null;
  designation: string | null;
  qualification: string | null;
  institutionName: string | null;
  activeEnrollmentCount: number;
  overallProgressPct: number | null;
  attendancePct: number | null;
  enrolments: TraineeEnrolment[];
  academicCounts?: { quizzes: number; assignments: number; projects: number };
}

export type AcademicType = "quizzes" | "assignments" | "projects";

export interface AcademicRow extends Record<string, unknown> {
  status: string;
  title: string;
  batchName: string;
  enrollmentId: string;
  assessmentId?: string;
  projectAssignmentId?: string;
  submissionId?: string | null;
  scheduledStart?: string | null;
  scheduledEnd?: string | null;
  attempts?: number;
  maxAttempts?: number | null;
  obtainedMarks?: number | null;
  totalMarks?: number | null;
  maxMarks?: number | null;
  percentage?: number | null;
  dueDate?: string | null;
  deadline?: string | null;
  remarks?: string | null;
  fileName?: string | null;
  submittedAt?: string | null;
}

export interface AcademicSummary {
  total: number;
  byStatus: { status: string; count: number }[];
}

export const traineeName = (row: { firstName?: unknown; lastName?: unknown; email?: unknown }): string =>
  [row.firstName, row.lastName].filter(Boolean).join(" ") || String(row.email ?? "Trainee");
