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
  attendanceRecordedCount?: number;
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
  institutionNames?: string[];
}

export interface DashboardScheduleItem {
  id: string;
  courseId?: string;
  batchId?: string;
  batchName: string;
  batch?: string;
  batchCode?: string;
  institutionId?: string;
  institutionName?: string;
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

export interface DashboardInstitution {
  id: string;
  name: string;
  type?: string | null;
  typeName?: string | null;
  code?: string | null;
  batchesCount: number;
  coursesCount: number;
  traineesCount: number;
}

export interface DashboardBatchItem {
  id: string;
  name: string;
  code?: string;
  status: string;
  courseId: string;
  courseName: string;
  institutionId: string;
  institutionName: string;
  institutionType?: string | null;
  traineeCount: number;
}

export interface DashboardSessionItem {
  id: string;
  batchId: string;
  batchName: string;
  batchCode?: string;
  courseId?: string;
  courseName?: string;
  institutionId: string;
  institutionName?: string;
  sessionDate: string;
  startTime: string;
  endTime?: string;
  topic: string;
  status: string;
  markedCount: number;
  presentCount: number;
  lateCount: number;
  excusedCount: number;
}

export interface DashboardPendingSubmission {
  id: string;
  institutionId?: string;
  batchId?: string;
  courseId?: string;
}

export interface TrainerDashboardData {
  summary: DashboardSummary;
  courses: DashboardCourse[];
  upcomingSchedule: DashboardScheduleItem[];
  traineesNeedingSupport: DashboardTraineeSupport[];
  /** Multi-institution support: full assigned institutions, batches, sessions and pending submissions. */
  institutions?: DashboardInstitution[];
  batches?: DashboardBatchItem[];
  recentSessions?: DashboardSessionItem[];
  pendingSubmissions?: DashboardPendingSubmission[];
}

export interface TrainerDashboardResponse {
  success: boolean;
  statusCode: number;
  message: string;
  data: TrainerDashboardData;
}
