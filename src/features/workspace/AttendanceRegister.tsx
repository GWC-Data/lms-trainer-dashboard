"use client";

import { useEffect, useState, type FormEvent } from 'react';
import { getApiErrorMessage } from './errors';
import { listAll, mutate, rowLabel, display } from './api';
import type { Row } from './resources';

export default function AttendanceRegister({ canMark }: { canMark: boolean }) {
  const [sessions, setSessions] = useState<Row[]>([]);
  const [sessionId, setSessionId] = useState('');
  const [roster, setRoster] = useState<Row[]>([]);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => {
    let cancelled = false;
    listAll('/attendance/sessions').then(rows => { if (!cancelled) setSessions(rows); })
      .catch(cause => { if (!cancelled) setError(getApiErrorMessage(cause)); });
    return () => { cancelled = true; };
  }, [revision]);
  const session = sessions.find(row => row.id === sessionId);
  const batchId = String(session?.batchId || '');
  useEffect(() => {
    let cancelled = false;
    if (!batchId || !sessionId) { setRoster([]); return; }
    setLoading(true); setError(''); setNotice(''); setRoster([]);
    Promise.all([
      listAll('/enrollments', { batchId, enrollmentStatus: 'ACTIVE' }),
      listAll('/attendance/records', { sessionId }),
    ]).then(([enrollments, records]) => {
      if (cancelled) return;
      setRoster(enrollments);
      setDraft(Object.fromEntries(records.map(row => [String(row.traineeId), String(row.status)])));
    }).catch(cause => { if (!cancelled) setError(getApiErrorMessage(cause)); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [batchId, sessionId, revision]);
  const save = async (event: FormEvent) => {
    event.preventDefault(); setSaving(true); setError('');
    try {
      const records = roster.filter(row => draft[String(row.traineeId)]).map(row => ({traineeId: String(row.traineeId), status: draft[String(row.traineeId)]}));
      if (!records.length) throw new Error('Choose an attendance status for at least one trainee.');
      let marked = 0; const skipped: Row[] = [];
      for (let offset=0; offset<records.length; offset+=500) {
        const result = await mutate('post', `/attendance/sessions/${sessionId}/records`, {records:records.slice(offset,offset+500)});
        marked += Number(result.data.marked);
        if (Array.isArray(result.data.skipped)) skipped.push(...result.data.skipped as Row[]);
      }
      setNotice(`${marked} attendance records saved.${skipped.length ? ` ${skipped.length} skipped: ${skipped.map(row=>display(row.reason)).join(', ')}` : ''}`);
    } catch (cause) { setError(getApiErrorMessage(cause, 'Unable to save attendance.')); }
    finally { setSaving(false); }
  };
  const editable = canMark && session?.status === 'OPEN';
  return <section className="space-y-4 rounded-xl border bg-white p-5">
    <div className="flex items-center justify-between"><h2 className="font-semibold">Session attendance register</h2><button type="button" className="text-sm text-blue-700" onClick={()=>setRevision(value=>value+1)}>Reload sessions</button></div>
    <label className="block text-sm">Class session<select className="mt-1 w-full rounded-lg border p-2" value={sessionId} onChange={event=>setSessionId(event.target.value)}><option value="">Select a session</option>{sessions.map(row=><option key={String(row.id)} value={String(row.id)}>{display(row.batchName)} / {String(row.sessionDate).slice(0,10)} / {rowLabel(row)} / {display(row.status)}</option>)}</select></label>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}{notice && <p role="status" className="text-sm text-green-700">{notice}</p>}
    {session && <form onSubmit={save} className="space-y-4"><div className="flex justify-between text-sm"><span>{roster.length} active enrollments</span>{editable && <button type="button" className="text-blue-700" onClick={()=>setDraft(Object.fromEntries(roster.map(row=>[String(row.traineeId),'PRESENT'])))}>Mark everyone present</button>}</div>
      {loading ? <p>Loading register...</p> : <div className="max-h-96 overflow-auto"><table className="w-full text-left text-sm"><thead><tr><th className="p-2">Trainee</th><th className="p-2">Attendance</th></tr></thead><tbody>{roster.map(row=><tr className="border-t" key={String(row.id)}><td className="p-2">{row.traineeName ? display(row.traineeName) : rowLabel(row)} <span className="text-slate-500">{display(row.registrationNumber)}</span></td><td className="p-2"><select aria-label={`Attendance for ${rowLabel(row)}`} disabled={!editable || saving} className="rounded border p-2" value={draft[String(row.traineeId)] || ''} onChange={event=>setDraft(previous=>({...previous,[String(row.traineeId)]:event.target.value}))}><option value="">Unmarked</option>{['PRESENT','ABSENT','LATE','EXCUSED'].map(status=><option key={status}>{status}</option>)}</select></td></tr>)}</tbody></table></div>}
      {editable ? <button disabled={saving || loading || !roster.length} className="rounded-lg bg-blue-700 px-4 py-2 text-white">{saving?'Saving...':'Save attendance'}</button> : session.status === 'CLOSED' && <p className="text-sm text-slate-500">This session is closed. Authorized administrators can correct individual records with a recorded reason.</p>}
    </form>}
  </section>;
}
