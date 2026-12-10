export const COURSES_PAGE = "/trainer/pages/courses";

export interface CourseRow extends Record<string, unknown> {
  id: string;
  name: string;
  code: string | null;
  deliveryMode: string | null;
  status: string;
  batchCount: number;
  institutionName: string | null;
  moduleCount: number;
}

export interface CourseSummary {
  assigned: number;
  active: number;
  batchAssignments: number;
}

export interface CourseFilterOptions {
  institutions: { id: string; name: string }[];
  deliveryModes: string[];
}
