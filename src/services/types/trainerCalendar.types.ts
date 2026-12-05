export interface TrainerScheduleItem {
  id: string;
  courseId?: string;
  courseName?: string;
  batchId?: string;
  batchName?: string;
  date: string; // YYYY-MM-DD
  startTime?: string;
  endTime?: string;
  title: string;
  status?: string;
  type?: string; // 'session' | 'holiday' | 'exam' | 'class'
  description?: string;
  meetingLink?: string;
  leaveType?: string;
}

export interface TrainerScheduleParams {
  batchId?: string;
  courseId?: string;
  startDate?: string;
  endDate?: string;
}

export interface TrainerScheduleResponse {
  success: boolean;
  statusCode?: number;
  data: TrainerScheduleItem[];
  message?: string;
}
