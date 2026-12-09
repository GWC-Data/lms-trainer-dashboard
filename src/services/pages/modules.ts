export const MODULES_PAGE = "/trainer/pages/modules";

export interface ModuleBatchRef {
  batchId: string;
  batchName: string;
  institutionId: string;
  institutionName: string;
}

export interface ModuleRow extends Record<string, unknown> {
  id: string;
  courseId: string;
  courseName: string;
  title: string;
  description: string | null;
  sequence: number;
  durationHours: number | null;
  batchId: string | null;
  batchName: string | null;
  institutionName: string | null;
  isMine: boolean;
  isCustom: boolean;
  isHiddenForBatch?: boolean;
  customisedBatches: ModuleBatchRef[];
  hiddenBatches: ModuleBatchRef[];
}

export interface ModuleFilterOptions {
  courses: { id: string; name: string; code: string | null; institutionIds: string[] }[];
  institutions: { id: string; name: string }[];
  batches: { id: string; name: string; code: string | null; courseId: string; institutionId: string }[];
}

export interface ModuleDetail extends Record<string, unknown> {
  id: string;
  courseId: string;
  courseName: string;
  title: string;
  description: string | null;
  sequence: number;
  durationHours: number | null;
  status: string;
  batchId: string | null;
  batchName: string | null;
  isMine: boolean;
  isCustom: boolean;
  adminUpdatedSinceCopy: boolean;
  originalArchived: boolean;
  customisedBatches: ModuleBatchRef[];
  hiddenBatches: ModuleBatchRef[];
}

export interface ModuleMaterial extends Record<string, unknown> {
  id: string;
  title: string;
  description: string | null;
  type: string;
  mimeType: string | null;
  fileName: string | null;
  sizeBytes: number | null;
  externalUrl: string | null;
  hasFile: boolean;
  batchId: string | null;
}

export interface ModuleDetailView {
  module: ModuleDetail;
  materials: ModuleMaterial[];
  hiddenMaterials: { id: string; title: string }[];
}

export interface ModuleAttachment extends Record<string, unknown> {
  id: string;
  title: string;
  fileName: string | null;
  sizeBytes: number | null;
  externalUrl: string | null;
  hasFile: boolean;
  canManage: boolean;
  inUse: boolean;
}

export interface ModuleRecord extends Record<string, unknown> {
  id: string;
  title: string;
  description: string | null;
  sequence: number;
  batchId: string | null;
  batchName: string | null;
  courseName: string;
  isMine: boolean;
  attachments: ModuleAttachment[];
}
