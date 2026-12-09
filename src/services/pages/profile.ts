export const PROFILE_PAGE = "/trainer/pages/profile";

export interface DeviceSession {
  id: string;
  userAgent: string | null;
  lastActiveAt: string | null;
  createdAt: string | null;
  current: boolean;
}

export interface SessionsData {
  devices: DeviceSession[];
  activeDevices: number;
  maxDevices: number;
  unlimited: boolean;
}

export interface HierarchyBatch {
  id: string;
  name: string;
  status: string;
  startDate: string | null;
  endDate: string | null;
  enrolled: number;
}

export interface HierarchyCourse {
  id: string;
  name: string;
  batches: HierarchyBatch[];
}

export interface HierarchyInstitution {
  id: string;
  name: string;
  district: string | null;
}

export interface HierarchyBranch {
  institution: HierarchyInstitution;
  organizations: { id: string; name: string }[];
  categories: { code: string; name: string }[];
  courses: HierarchyCourse[];
  totals: { courses: number; batches: number; trainees: number };
}

export interface HierarchyOptions {
  institutions: HierarchyInstitution[];
}
