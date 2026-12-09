export const BATCHES_PAGE = "/trainer/pages/batches";

export interface BatchRow extends Record<string, unknown> {
  id: string;
  name: string;
  code: string | null;
  courseName: string;
  startDate: string | null;
  endDate: string | null;
  effectiveStatus: string;
  enrolledCount: number;
}

export interface BatchSummary {
  assigned: number;
  active: number;
  enrolments: number;
}

export interface BatchFilterOptions {
  institutions: { id: string; name: string }[];
  courses: { id: string; name: string; code: string | null; institutionIds: string[] }[];
}

export interface BatchDetail extends Record<string, unknown> {
  id: string;
  name: string;
  code: string | null;
  courseName: string;
  institutionName: string;
  startDate: string | null;
  endDate: string | null;
  effectiveStatus: string;
  enrolledCount: number;
}
