import { apiClient as api } from '@/services/api/apiClient';
const clearApiCache = () => {};
import type { Row } from './resources';
export interface Envelope<T> { success: boolean; message: string; data: T; pagination?: {page:number;totalRecords:number;totalPages:number} }
export async function listAll(path: string, params: Record<string,string|number> = {}): Promise<Row[]> {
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
  const response=await api.request<Envelope<Row>>({method,url:path,...(body?{data:body}:{})}); clearApiCache(); return response.data;
}
