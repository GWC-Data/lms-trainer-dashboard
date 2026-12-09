import { apiClient } from "@/services/api/apiClient";

export const materialFilePath = (materialId: string, download = false) =>
  `/materials/${encodeURIComponent(materialId)}/file${download ? "?download=1" : ""}`;

export interface MaterialBlob {
  blob: Blob;
  contentType: string;
}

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
