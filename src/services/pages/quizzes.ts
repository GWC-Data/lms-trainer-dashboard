export const QUIZZES_PAGE = "/trainer/pages/quizzes";

export interface QuizScopeBatch {
  id: string;
  name: string;
  courseId: string;
  courseName: string;
  institutionId: string;
  institutionName: string;
}

export interface QuizRow extends Record<string, unknown> {
  id: string;
  title: string;
  courseName: string;
  batchName: string | null;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  totalMarks: number;
  status: string;
  questionCount: number;
  submissionCount: number;
  deletable: boolean;
}

export interface QuizSummary {
  total: number;
  published: number;
  draft: number;
}

export interface QuizFilterOptions {
  batches: QuizScopeBatch[];
}

export interface QuizSubmissionRow extends Record<string, unknown> {
  id: string;
  assessmentTitle: string;
  firstName: string | null;
  lastName: string | null;
  registrationNumber: string | null;
  attemptNumber: number;
  status: "SUBMITTED" | "EVALUATED";
  submittedAt: string | null;
  totalMarks: number | null;
  obtainedMarks: number | null;
  percentage: number | null;
  courseName: string | null;
  batchName: string | null;
}

export interface QuizSubmissionSummary {
  total: number;
  trainees: number;
  avgPercentage: number | null;
}

export interface QuizSubmissionOptions {
  batches: QuizScopeBatch[];
  quizzes: { id: string; title: string; batchId: string | null; courseId: string; institutionId: string | null }[];
}

export interface QuizDetail {
  id: string;
  title: string;
  status: string;
  institutionName: string | null;
  courseName: string | null;
  batchName: string | null;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  totalMarks: number | null;
  passingMarks: number | null;
  durationMinutes: number | null;
  questionCount: number;
  eligibleCount: number;
  attempted: number;
  submissionCount: number;
  avgPercentage: number | null;
}

export interface QuizQuestionOption {
  id?: string;
  optionText: string;
  sequence?: number;
  isCorrect?: boolean;
}

export interface QuizQuestion extends Record<string, unknown> {
  id: string;
  sequence: number;
  questionText: string;
  type: string;
  marks: number;
  explanation: string | null;
  expectedAnswer: string | null;
  options: QuizQuestionOption[];
}

export interface QuizScopeEntry {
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

export interface QuizPaperQuiz extends Record<string, unknown> {
  id: string;
  title: string;
  description: string | null;
  status: string;
  courseId: string;
  courseName: string;
  batchId: string | null;
  institutionId: string | null;
  institutionName: string | null;
  batchName: string | null;
  batchStatus: string | null;
  passingMarks: number | null;
  maxAttempts: number;
  durationMinutes: number | null;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  deletable: boolean;
  scopeBatches: QuizScopeEntry[];
}

export interface QuizPaperBatch extends QuizScopeBatch {
  code: string | null;
  startDate: string | null;
  endDate: string | null;
}

export interface QuizPaper {
  quiz: QuizPaperQuiz;
  questions: QuizQuestion[];
  batches: QuizPaperBatch[];
}

export interface QuizQuestionsSummary {
  nextSequence: number;
}

export interface QuizFormBatch extends QuizScopeBatch {
  code: string | null;
  courseMinScorePct?: number | null;
  startDate: string | null;
  endDate: string | null;
}

export interface QuizForm {
  batches: QuizFormBatch[];
}

export interface QuizReviewAnswer {
  questionId: string;
  selectedOptionIds: string[] | null;
  answerText: string | null;
  awardedMarks: number | null;
  isCorrect: boolean | null;
  evaluatorRemarks: string | null;
}

export interface QuizReviewSubmission extends Record<string, unknown> {
  id: string;
  assessmentId: string;
  assessmentTitle: string;
  status: string;
  attemptNumber: number;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  registrationNumber: string | null;
  totalMarks: number | null;
  passingMarks: number | null;
  obtainedMarks: number | null;
  percentage: number | null;
  resultStatus: string | null;
  answers: QuizReviewAnswer[];
}

export interface QuizReview {
  submission: QuizReviewSubmission;
  questions: QuizQuestion[];
}
