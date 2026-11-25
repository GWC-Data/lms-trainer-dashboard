"use client";
import { useEffect, useState, type FormEvent } from 'react';
import { apiClient as api } from '@/services/api/apiClient';
import { getApiErrorMessage } from './errors';
import { display, mutate, type Envelope } from './api';
import type { Row } from './resources';

export default function SubmissionReview({ id, canEvaluate, onSaved }: {id: string; canEvaluate: boolean; onSaved: ()=>void}) {
  const [detail, setDetail] = useState<Row | null>(null);
  const [marks,setMarks] = useState<Record<string,string>>({});
  const [error,setError] = useState('');
  const [saving,setSaving] = useState(false);
  const [saved,setSaved] = useState(false);
  useEffect(()=>{
    let cancelled=false;
    api.get<Envelope<Row>>(`/assessment-submissions/${id}`).then(response=>{
      if(cancelled)return;
      const data=response.data.data; setDetail(data);
      setMarks(Object.fromEntries((Array.isArray(data.answers)?data.answers as Row[]:[]).map(answer=>[String(answer.questionId),String(answer.awardedMarks??'')])));
    }).catch(cause=>{if(!cancelled)setError(getApiErrorMessage(cause));});
    return()=>{cancelled=true;};
  },[id]);
  const answers=Array.isArray(detail?.answers)?detail.answers as Row[]:[];
  const save=async(event:FormEvent)=>{
    event.preventDefault();setSaving(true);setError('');
    try{
      await mutate('post',`/assessment-submissions/${id}/evaluate`,{marks:answers.filter(answer=>marks[String(answer.questionId)]!=='').map(answer=>({questionId:answer.questionId,awardedMarks:Number(marks[String(answer.questionId)])})),publish:true});
      setSaved(true);onSaved();
    }catch(cause){setError(getApiErrorMessage(cause));}finally{setSaving(false);}
  };
  return <form onSubmit={save} className="mt-5 space-y-4 border-t pt-4"><h3 className="font-semibold">Submitted answers</h3>{error&&<p role="alert" className="text-red-700">{error}</p>}{!detail&&!error&&<p>Loading answers...</p>}{answers.map(answer=><article className="space-y-2 rounded-lg border p-4" key={String(answer.questionId)}><p className="font-medium">{display(answer.questionText)} ({display(answer.marks)} marks)</p><p className="whitespace-pre-wrap text-sm">{display(answer.answerText || answer.selectedOptionIds)}</p>{canEvaluate&&detail?.status!=='IN_PROGRESS'?<label className="block text-sm">Awarded marks<input className="ml-3 w-28 rounded border p-2" type="number" min="0" max={Number(answer.marks)} step="0.25" required={['ESSAY','SHORT_ANSWER'].includes(String(answer.type))} value={marks[String(answer.questionId)]??''} onChange={event=>setMarks(previous=>({...previous,[String(answer.questionId)]:event.target.value}))}/></label>:<p className="text-sm">Awarded marks: {display(answer.awardedMarks)}</p>}</article>)}{saved&&<p role="status" className="text-green-700">Evaluation published.</p>}{canEvaluate&&detail?.status!=='IN_PROGRESS'&&answers.length>0&&<button disabled={saving} className="rounded-lg bg-blue-700 px-4 py-2 text-white">{saving?'Saving...':'Publish evaluation'}</button>}</form>;
}
