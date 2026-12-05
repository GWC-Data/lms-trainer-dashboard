export interface TrainerAttendanceSummary {
  totalSessions: number;
  present: number;
  absent: number;
  late?: number;
  percentage: number | null;
}

export interface DashboardSummary {
  assignedCourses: number;
  activeBatches: number;
  totalTrainees: number;
  upcomingClasses: number;
  atRiskTrainees?: number;
  pendingEvaluations?: number;
  averageAttendance?: number;
  myAttendance?: TrainerAttendanceSummary;
}

export interface DashboardCourse {
  /** The real course id. This used to be the course *name* used as a key. */
  id: string;
  name: string;
  /**
   * The course's category.
   *
   * It replaces `level`, which had no column behind it — the client sent ""
   * for every course. A category is what a course actually carries.
   */
  category?: string;
  deliveryMode: string;
  trainees: number;
  domains?: number;
  hours?: number | string | null;
  batches: number;
  avgProgress: number;
  /** The next class on any batch of this course, or null. */
  nextSession: string | null;
}

export interface DashboardScheduleItem {
  id: string;
  courseId?: string;
  courseName?: string;
  batchId?: string;
  batchName: string;
  batch?: string;
  batchCode?: string;
  date: string;
  time: string;
  title: string;
  status: string;
  description: string;
  isToday: boolean;
  isPast: boolean;
}

export interface DashboardTraineeSupport {
  id: string;
  name: string;
  batchId: string;
  batchName: string;
  batchMode?: string;
  courseName: string;
  atRisk: boolean;
  reason: string;
}

export interface TrainerDashboardData {
  summary: DashboardSummary;
  courses: DashboardCourse[];
  upcomingSchedule: DashboardScheduleItem[];
  traineesNeedingSupport: DashboardTraineeSupport[];
}

export interface TrainerDashboardResponse {
  success: boolean;
  statusCode: number;
  message: string;
  data: TrainerDashboardData;
}
