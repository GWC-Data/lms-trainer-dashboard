import { apiClient as api, getApiClientToken } from '@/services/api/apiClient';
import { repairUtf8Mojibake } from '@/services/api/projectsApi';
import { triggerDownload } from '@/lib/utils';
// Lists are shared for a few seconds so Strict Mode double effects, several panels on one page and
// repeated lookup lists (courses, batches...) do not hit the backend again. Any write clears it.
const LIST_TTL_MS = 60000;
const listCache = new Map<string, { at: number; promise: Promise<Row[]> }>();
const clearApiCache = (path = '') => {
  // Only lookups of the written resource family (and what derives from it) are dropped; the rest stay cached.
  if (!path) listCache.clear();
  else for (const key of [...listCache.keys()]) { const cached = key.slice(key.indexOf('|') + 1); if (affects(resourceRoot(path), resourceRoot(cached))) listCache.delete(key); }
  emitDataChanged(path);
};
import type { Row } from './resources';
import { dateOnly, formatDateOnly } from '@/lib/dateOnly';
import { affects, emitDataChanged, resourceRoot } from '@/lib/dataEvents';
export interface Envelope<T> { success: boolean; message: string; data: T; pagination?: {page:number;totalRecords:number;totalPages:number}; meta?: Record<string, unknown> }
// Backend JWT tokens hold `{ user: { id } }`, falling back safely if sub/userId is used instead.
const identityOf = (token: string): string => {
  try {
    const part = token.split(".")[1];
    if (!part) return token;
    const json = JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/"))) as {
      sub?: unknown;
      userId?: unknown;
      user?: { id?: unknown };
    };
    return String(json.user?.id ?? json.sub ?? json.userId ?? token);
  } catch {
    return token;
  }
};

export function listAll(path: string, params: Record<string,string|number> = {}, force = false): Promise<Row[]> {
  // Keyed by user identity: survives access-token rotation (/auth/refresh) while keeping different
  // signed-in accounts isolated and clearing immediately when signed out.
  const token = getApiClientToken();
  if (!token) { listCache.clear(); return fetchAll(path, params); }
  if (listCache.size > 200) listCache.clear();
  const cacheKey = identityOf(token) + "|" + path + "?" + JSON.stringify(params);
  if (!force) {
    const hit = listCache.get(cacheKey);
    if (hit && Date.now() - hit.at < LIST_TTL_MS) return hit.promise;
  }
  const promise = fetchAll(path, params);
  listCache.set(cacheKey, { at: Date.now(), promise });
  promise.catch(() => { if (listCache.get(cacheKey)?.promise === promise) listCache.delete(cacheKey); });
  return promise;
}
async function fetchAll(path: string, params: Record<string,string|number>): Promise<Row[]> {
  const rows: Row[] = [];
  let page=1; let pages=1;
  do {
    const response = await api.get<Envelope<Row[]>>(path,{params:{...params,page,limit:100}});
    if (!Array.isArray(response.data.data)) throw new Error('The server returned an unexpected record list.');
    rows.push(...response.data.data); pages=response.data.pagination?.totalPages??1; page++;
  } while(page<=pages);
  return rows;
}
export const display = (value: unknown): string => value == null ? '—' : Array.isArray(value) ? value.map(display).join(', ') : typeof value === 'object' ? Object.entries(value as Row).map(([key,item])=>`${key}: ${display(item)}`).join('; ') : String(value);
export const rowLabel = (row: Row) => String(row.name ?? row.title ?? ([row.firstName,row.lastName].filter(Boolean).join(' ') || row.email || row.code || row.id));
export async function mutate(method: 'post'|'put'|'patch'|'delete',path: string,body?: Row) {
  const response=await api.request<Envelope<Row>>({method,url:path,...(body?{data:body}:{})}); clearApiCache(path); return response.data;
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
  clearApiCache(path);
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

const DATE_ONLY_KEYS = new Set(['sessionDate','startDate','endDate','dateOfBirth','date']);
const isTimestampKey = (key: string) => /(At|Start|End|Deadline)$/.test(key) && !DATE_ONLY_KEYS.has(key);
/** Table/detail cell text: date-only fields as calendar days, timestamps in local time. */
export const displayCell = (key: string, value: unknown): string => {
  if (typeof value === 'string' && value) {
    if (DATE_ONLY_KEYS.has(key)) return formatDateOnly(value) || value;
    if (isTimestampKey(key) && /^d{4}-d{2}-d{2}T/.test(value)) {
      const d = new Date(value);
      if (!Number.isNaN(d.getTime())) return d.toLocaleString();
    }
  }
  return display(value);
};
/** Value for an <input type="datetime-local">: the local wall-clock time of the stored instant. */
export const toLocalInput = (value: string): string => {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
export { dateOnly };
