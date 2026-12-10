import { apiClient as api } from '@/services/api/apiClient';
import { repairUtf8Mojibake } from '@/services/api/projectsApi';
import { triggerDownload } from '@/lib/utils';
import type { Row } from './resources';

interface Envelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: Record<string, unknown>;
}

export async function mutate(method: 'post' | 'put' | 'patch' | 'delete', path: string, body?: Row) {
  const response = await api.request<Envelope<Row>>({ method, url: path, ...(body ? { data: body } : {}) });
  return response.data;
}

export async function uploadMultipart(
  path: string,
  formData: FormData,
  onProgress?: (percent: number) => void,
  signal?: AbortSignal,
  method: 'post' | 'put' = 'post'
) {
  const response = await api.request<Envelope<Row>>({
    method,
    url: path,
    data: formData,
    headers: { 'Content-Type': undefined },
    signal,
    onUploadProgress: onProgress
      ? (event) => {
          if (event.total && event.total > 0) {
            onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
          }
        }
      : undefined,
  });
  return response.data;
}

const filenameFromDisposition = (header: unknown, fallback: string): string => {
  if (typeof header !== 'string') return repairUtf8Mojibake(fallback);
  const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(header);
  if (utf8?.[1]) {
    try {
      return repairUtf8Mojibake(decodeURIComponent(utf8[1].trim()));
    } catch {
      return repairUtf8Mojibake(fallback);
    }
  }
  const plain = /filename="?([^";]+)"?/i.exec(header);
  return repairUtf8Mojibake(plain?.[1]?.trim() || fallback);
};

export async function downloadAuthenticatedFile(path: string, fallbackFilename: string): Promise<void> {
  try {
    const response = await api.get<Blob>(path, { responseType: 'blob' });
    const filename = filenameFromDisposition(response.headers?.['content-disposition'], fallbackFilename);
    const url = URL.createObjectURL(response.data);
    try {
      triggerDownload(url, filename);
    } finally {
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  } catch (cause) {
    const raw = (cause as { response?: { status?: number; data?: unknown } })?.response;
    if (raw?.data instanceof Blob) {
      try {
        const text = await raw.data.text();
        const parsed = JSON.parse(text) as { message?: string; error?: unknown };
        if (parsed?.message) {
          throw Object.assign(new Error(parsed.message), {
            response: { status: raw.status, data: parsed },
          });
        }
      } catch (inner) {
        if (inner instanceof Error && (inner as { response?: unknown }).response) throw inner;
      }
    }
    throw cause;
  }
}
