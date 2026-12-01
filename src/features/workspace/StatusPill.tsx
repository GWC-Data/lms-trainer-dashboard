import { labelFor } from './resources';

const TONES: Record<string, string> = {
  ACTIVE: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  PUBLISHED: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  COMPLETED: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  PRESENT: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  PASS: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  ISSUED: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  VERIFIED: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  APPROVED: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  PENDING: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  PENDING_ACTIVATION: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  DRAFT: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  PLANNED: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  LATE: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  EXCUSED: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  OPEN: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  INACTIVE: 'bg-slate-100 text-slate-600 ring-slate-500/20',
  ARCHIVED: 'bg-slate-100 text-slate-600 ring-slate-500/20',
  CLOSED: 'bg-slate-100 text-slate-600 ring-slate-500/20',
  DROPPED: 'bg-slate-100 text-slate-600 ring-slate-500/20',
  SUSPENDED: 'bg-red-50 text-red-700 ring-red-600/20',
  ABSENT: 'bg-red-50 text-red-700 ring-red-600/20',
  REJECTED: 'bg-red-50 text-red-700 ring-red-600/20',
  FAIL: 'bg-red-50 text-red-700 ring-red-600/20',
  CANCELLED: 'bg-red-50 text-red-700 ring-red-600/20',
  REVOKED: 'bg-red-50 text-red-700 ring-red-600/20',
  FLAGGED: 'bg-red-50 text-red-700 ring-red-600/20',
};

/** Coloured pill for a status value. Unknown values fall back to neutral grey. */
export function StatusPill({ value }: { value: unknown }) {
  const text = String(value ?? '').trim();
  if (!text) return <span className="text-slate-400">—</span>;
  const tone = TONES[text.toUpperCase()] ?? 'bg-slate-100 text-slate-700 ring-slate-500/20';
  return (
    <span className={`inline-flex items-center rounded-[6px] px-2 py-0.5 text-[11px] font-medium leading-4 ring-1 ring-inset ${tone}`}>
      {labelFor(text.toLowerCase())}
    </span>
  );
}
