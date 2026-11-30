"use client";
import { useCallback, useEffect, useRef, useState } from 'react';
import { Award } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { listAll, mutate } from '@/features/workspace/api';
import { getApiErrorMessage } from '@/features/workspace/errors';
import { apiClient as api } from '@/services/api/apiClient';
import { useAppSelector } from '@/store/hooks';
import type { Row } from '@/features/workspace/resources';

interface Eligibility { eligible: boolean; attendancePct: number; scorePct: number | null; requiredAttendancePct: number; requiredScorePct: number; reasons: string[] }

const formatStatusLabel = (status: string) =>
  status.replace(/_/g, ' ').toLowerCase().replace(/^./, (c) => c.toUpperCase());

/**
 * Trainer step of the certificate workflow, using the backend contract:
 *  GET  /certificates/eligibility/:enrollmentId  (certificate:recommend) - read-only check against the course thresholds
 *  POST /certificates/recommendations {enrollmentId, justification?}   - refused by the server unless eligible
 * No threshold is hard-coded and the override flag is never sent: overriding is an approver's decision.
 */
export default function CertificateRecommendations() {
  const permissions = useAppSelector(state => state.auth.user?.permissions);
  const canRecommend = Boolean(permissions?.includes('certificate:recommend'));
  const canReadRequests = Boolean(permissions?.includes('certificate:read'));
  const [enrollments, setEnrollments] = useState<Row[]>([]);
  const [requests, setRequests] = useState<Map<string, string>>(new Map());
  const [checks, setChecks] = useState<Record<string, Eligibility>>({});
  const [busy, setBusy] = useState('');
  const [confirmRow, setConfirmRow] = useState<Row | null>(null);
  const [justification, setJustification] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const isMounted = useRef(true);

  useEffect(() => {
    isMounted.current = true;
    return () => { isMounted.current = false; };
  }, []);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [rows, reqs] = await Promise.all([
        listAll('/enrollments', { enrollmentStatus: 'ACTIVE' }),
        canReadRequests ? listAll('/certificates/requests') : Promise.resolve([] as Row[]),
      ]);
      if (!isMounted.current) return;
      setEnrollments(rows);
      setRequests(new Map(reqs.map(r => [String(r.enrollmentId), String(r.status)])));
    } catch (cause) {
      if (isMounted.current) setError(getApiErrorMessage(cause, 'Unable to load enrolled trainees.'));
    }
    finally {
      if (isMounted.current) setLoading(false);
    }
  }, [canReadRequests]);
  useEffect(() => { if (canRecommend) void load(); else setLoading(false); }, [load, canRecommend]);

  const check = async (id: string) => {
    setBusy(id); setError(''); setNotice('');
    try {
      const response = await api.get<{ data: Eligibility }>(`/certificates/eligibility/${encodeURIComponent(id)}`);
      if (isMounted.current) setChecks(prev => ({ ...prev, [id]: response.data.data }));
    } catch (cause) {
      if (isMounted.current) setError(getApiErrorMessage(cause, 'Unable to check eligibility.'));
    }
    finally {
      if (isMounted.current) setBusy('');
    }
  };
  const confirmRecommend = async () => {
    if (!confirmRow) return;
    const id = String(confirmRow.id);
    setBusy(id); setError(''); setNotice('');
    try {
      const text = justification[id]?.trim();
      await mutate('post', '/certificates/recommendations', { enrollmentId: id, ...(text ? { justification: text } : {}) });
      setNotice('Recommendation submitted for approval.');
      setConfirmRow(null);
      await load();
    } catch (cause) { setError(getApiErrorMessage(cause, 'Unable to submit the recommendation.')); }
    finally { setBusy(''); }
  };

  if (!canRecommend) return <p role="status" className="rounded-2xl border border-[#F3E3D9] bg-white p-6 text-sm text-[#64748B]">Your role can view certificates but cannot recommend trainees.</p>;
  return (
    <section className="space-y-4" aria-label="Certificate recommendation">
      <p className="text-sm text-[#64748B]">Check each active trainee against the course attendance and score requirements, then recommend those who are eligible. Approval and issuing are done by an administrator.</p>
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
      <div className="overflow-x-auto rounded-2xl border border-[#F5D8C5] bg-white shadow-[0_4px_16px_rgba(30,41,59,0.07)]">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-[#FFB980] bg-[linear-gradient(90deg,#FFD1A8_0%,#FFC18F_50%,#FFCEAA_100%)] text-th font-semibold text-[#142B4A]"><tr>
            {['Trainee', 'Batch', 'Course', 'Request', 'Eligibility', 'Action'].map(h => <th key={h} className="whitespace-nowrap px-4 py-3 font-semibold">{h}</th>)}
          </tr></thead>
          <tbody>
            {enrollments.map(row => {
              const id = String(row.id); const result = checks[id]; const request = requests.get(id);
              return (
                <tr key={id} className="border-t border-[#F3E3D9]/70 align-top transition-colors hover:bg-[#FFF0E6]/35">
                  <td className="px-4 py-3 font-medium text-[#102747]">{String(row.traineeName ?? '—')}</td>
                  <td className="px-4 py-3 text-[#102747]">{String(row.batchName ?? '—')}</td>
                  <td className="px-4 py-3 text-[#102747]">{String(row.courseName ?? '—')}</td>
                  <td className="px-4 py-3 whitespace-nowrap text-[#102747]">{request ? formatStatusLabel(request) : 'Not requested'}</td>
                  <td className="px-4 py-3">
                    {!result ? <span className="text-[#64748B]">Not checked</span> : (
                      <div className="space-y-1">
                        <p className={result.eligible ? 'font-semibold text-emerald-700' : 'font-semibold text-amber-700'}>{result.eligible ? 'Eligible' : 'Not yet eligible'}</p>
                        <p className="text-xs tabular-nums text-[#64748B]">Attendance {result.attendancePct}% (needs {result.requiredAttendancePct}%) · Score {result.scorePct == null ? 'none' : `${result.scorePct}%`} (needs {result.requiredScorePct}%)</p>
                        {result.reasons.map(reason => <p key={reason} className="text-xs text-amber-700">{reason}</p>)}
                      </div>
                    )}
                  </td>
                  <td className="min-w-[180px] space-y-2 px-4 py-3">
                    <button type="button" disabled={busy === id} onClick={() => check(id)} className="rounded-lg border border-[#F3E3D9] bg-white px-3 py-1.5 text-xs font-medium text-[#102747] hover:bg-[#FFF0E6] hover:text-[#FF6500] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6500]">{busy === id ? 'Working…' : 'Check eligibility'}</button>
                    {result?.eligible && !request && <>
                      <input aria-label="Justification (optional)" placeholder="Justification (optional)" maxLength={1000} value={justification[id] ?? ''} onChange={event => setJustification(prev => ({ ...prev, [id]: event.target.value }))} className="block w-full rounded-lg border border-[#F3E3D9] bg-white px-2.5 py-1.5 text-xs text-[#102747] focus:border-[#FF6500] focus:outline-none" />
                      <Button type="button" size="sm" disabled={busy === id} onClick={() => setConfirmRow(row)} className="h-8 rounded-lg px-3 text-xs">Recommend</Button>
                    </>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {loading ? <p role="status" className="p-6 text-sm text-[#64748B]">Loading…</p> : enrollments.length === 0 && (
          <div className="flex flex-col items-center px-6 py-12 text-center">
            <span className="mb-3.5 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#FFF0E6] text-[#FF6500]">
              <Award className="h-8 w-8 stroke-[1.75]" aria-hidden="true" />
            </span>
            <p className="text-[16px] font-bold text-[#102747]">No active enrollments</p>
            <p className="mx-auto mt-1 max-w-md text-helper text-[#64748B]">Trainees appear here once they are enrolled in one of your batches.</p>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(confirmRow)}
        onOpenChange={(next) => { if (!next) setConfirmRow(null); }}
        title="Recommend trainee for certificate?"
        description={`Recommend ${String(confirmRow?.traineeName ?? 'this trainee')} for a certificate? An administrator will review the request.`}
        confirmLabel="Submit recommendation"
        busy={Boolean(confirmRow && busy === String(confirmRow.id))}
        onConfirm={confirmRecommend}
      />
    </section>
  );
}
