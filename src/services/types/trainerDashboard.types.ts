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
  id: string;
  name: string;
  level: string;
  deliveryMode: string;
  trainees: number;
  domains?: number;
  hours?: string;
  batches: number;
  avgProgress: number;
  nextSession: string | null;
}

export interface DashboardScheduleItem {
  id: string;
  courseId?: string;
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
