import { apiClient as api, getApiClientToken } from '@/services/api/apiClient';
// Lists are shared for a few seconds so Strict Mode double effects, several panels on one page and
// repeated lookup lists (courses, batches...) do not hit the backend again. Any write clears it.
const LIST_TTL_MS = 15000;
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
export interface Envelope<T> { success: boolean; message: string; data: T; pagination?: {page:number;totalRecords:number;totalPages:number} }
export function listAll(path: string, params: Record<string,string|number> = {}): Promise<Row[]> {
  // Keyed by the in-memory access token: a different signed-in user (or a refreshed session) can never
  // read another session's entries, and a signed-out client (no token) always starts empty.
  const token = getApiClientToken();
  if (!token) { listCache.clear(); return fetchAll(path, params); }
  if (listCache.size > 200) listCache.clear();
  const cacheKey = token + "|" + path + "?" + JSON.stringify(params);
  const hit = listCache.get(cacheKey);
  if (hit && Date.now() - hit.at < LIST_TTL_MS) return hit.promise;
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
