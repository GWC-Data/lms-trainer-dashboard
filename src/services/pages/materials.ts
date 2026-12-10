export const MATERIALS_PAGE = "/trainer/pages/materials";

export interface MaterialRow extends Record<string, unknown> {
  id: string;
  title: string;
  type: string;
  description: string | null;
  fileName: string | null;
  sizeBytes: number | null;
  courseName: string | null;
  batchId: string | null;
  batchName: string | null;
  institutionName: string | null;
  status: string;
  canManage: boolean;
  inUse: boolean;
}

export interface MaterialSummary {
  total: number;
  active: number;
  archived: number;
}

export interface MaterialFilterOptions {
  institutions: { id: string; name: string }[];
  courses: { id: string; name: string; code: string | null; institutionIds: string[] }[];
}

export interface MaterialDetail extends Record<string, unknown> {
  id: string;
  title: string;
  description: string | null;
  type: string;
  status: string;
  hasFile: boolean;
  fileName: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
  externalUrl: string | null;
  courseName: string | null;
  batchId: string | null;
  batchName: string | null;
  moduleTitle: string | null;
  canManage: boolean;
}

export interface MaterialEditValues extends Record<string, unknown> {
  id: string;
  title: string;
  description: string | null;
  type: string;
  status: string;
  hasFile: boolean;
  fileName: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
  externalUrl: string | null;
  courseId: string | null;
  courseName: string | null;
  batchId: string | null;
  batchName: string | null;
  institutionName: string | null;
  courseModuleId: string | null;
}
