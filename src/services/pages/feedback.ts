export const FEEDBACK_PAGE = "/trainer/pages/feedback";

export const FEEDBACK_CATEGORIES = [
  { value: "TEACHING_QUALITY", label: "Teaching quality" },
  { value: "COMMUNICATION", label: "Communication" },
  { value: "COURSE_CONTENT", label: "Course content" },
  { value: "PACE", label: "Pace" },
  { value: "SUPPORT", label: "Support & doubt clearing" },
  { value: "OTHER", label: "Other" },
] as const;

export const categoryLabel = (value: string): string => FEEDBACK_CATEGORIES.find((c) => c.value === value)?.label ?? "Other";

export interface FeedbackRow extends Record<string, unknown> {
  id: string;
  batchName: string | null;
  courseName: string | null;
  institutionName: string | null;
  rating: number;
  category: string;
  comment: string;
  createdAt: string;
}

export interface FeedbackSummary {
  available: boolean;
  total: number;
  completedBatches: number;
}

export interface FeedbackOptions {
  institutions: { id: string; name: string }[];
  courses: { id: string; name: string }[];
  batches: { id: string; name: string; courseId: string; institutionId: string }[];
}
