import { apiClient, deduplicatedGet } from "@/services/api/apiClient";
import { listAll, type Envelope } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";

/**
 * Trainer module viewer.
 *   GET /modules/:moduleId                       one module (access follows the course scope)
 *   GET /materials?moduleId=&status=ACTIVE        materials the trainer may see for that module
 *   GET /materials/:materialId/file[?download=1]  the file, streamed through the API from the private bucket
 */

export async function getModule(moduleId: string): Promise<Row> {
  const response = await deduplicatedGet<Envelope<Row>>(`/modules/${encodeURIComponent(moduleId)}`);
  return response.data;
}

export function listModuleMaterials(moduleId: string): Promise<Row[]> {
  return listAll("/materials", { moduleId, status: "ACTIVE" });
}

export const materialFilePath = (materialId: string, download = false) =>
  `/materials/${encodeURIComponent(materialId)}/file${download ? "?download=1" : ""}`;

export interface MaterialBlob {
  blob: Blob;
  contentType: string;
}

/** Fetches the authorised file as a Blob. Server error bodies (JSON inside a blob) become readable messages. */
export async function fetchMaterialBlob(materialId: string, signal?: AbortSignal): Promise<MaterialBlob> {
  try {
    const response = await apiClient.get<Blob>(materialFilePath(materialId), { responseType: "blob", signal });
    return {
      blob: response.data,
      contentType: String(response.headers?.["content-type"] ?? response.data.type ?? ""),
    };
  } catch (cause) {
    const raw = (cause as { response?: { status?: number; data?: unknown } })?.response;
    if (raw?.data instanceof Blob) {
      try {
        const parsed = JSON.parse(await raw.data.text()) as { message?: string };
        if (parsed?.message) {
          throw Object.assign(new Error(parsed.message), { response: { status: raw.status, data: parsed } });
        }
      } catch (inner) {
        if (inner instanceof Error && (inner as { response?: unknown }).response) throw inner;
      }
    }
    throw cause;
  }
}
