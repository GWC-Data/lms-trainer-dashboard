export const DASHBOARD_PAGE = "/trainer/pages/dashboard";

export const ALL_INSTITUTIONS = "ALL";

export interface DashboardStats {
  assignedCourses: number;
  activeBatches: number;
  batches: number;
  totalTrainees: number;
  upcomingClasses: number;
  pendingEvaluations: number;
}

export interface DashboardAttendance {
  sessions: number;
  recorded: number;
  percentage: number | null;
}

export interface DashboardCourse {
  id: string;
  name: string;
  trainees: number;
  batches: number;
  institutionNames: string[];
  nextSessionDate: string | null;
  nextSessionTime: string | null;
}

export interface DashboardScheduleItem {
  id: string;
  title: string;
  batchName: string;
  institutionName: string;
  sessionDate: string;
  startTime: string | null;
  isToday: boolean;
}

export interface DashboardData {
  stats: DashboardStats;
  attendance: DashboardAttendance;
  courses: DashboardCourse[];
  schedule: DashboardScheduleItem[];
}

export interface DashboardInstitution {
  id: string;
  name: string;
  code: string | null;
  typeName: string | null;
}

export interface DashboardOptions {
  institutions: DashboardInstitution[];
}
