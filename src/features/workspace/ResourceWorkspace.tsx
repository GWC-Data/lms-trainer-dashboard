"use client";
import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { apiClient as api } from '@/services/api/apiClient';
import { useAppSelector } from '@/store/hooks';
import { getApiErrorMessage } from './errors';
import { display, listAll, mutate, rowLabel, type Envelope } from './api';
import { resources, labelFor, type Row } from './resources';
import SubmissionReview from './SubmissionReview';

export default function ResourceWorkspace({ initial = 'institutions' }: {initial?: string}) {
  const user=useAppSelector(state=>state.auth.user);
  const allowed=(code:string)=>Boolean(user?.permissions?.includes(code));
  const available=Object.entries(resources).filter(([,resource])=>allowed(`${resource.permission}:read`));
  const [key,setKey]=useState(initial);
  const resource=resources[key];
  const [rows,setRows]=useState<Row[]>([]);
  const [lookups,setLookups]=useState<Record<string,Row[]>>({});
  const [parent,setParent]=useState('');
  const [filters,setFilters]=useState<Record<string,string>>({});
  const [page,setPage]=useState(1);
  const [pages,setPages]=useState(1);
  const [total,setTotal]=useState(0);
  const [revision,setRevision]=useState(0);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [editing,setEditing]=useState<Row|null|undefined>(undefined);
  const [draft,setDraft]=useState<Record<string,string>>({});
  const [detail,setDetail]=useState<Row|null>(null);
  const [saving,setSaving]=useState(false);
  const selectSection=(value:string)=>{setKey(value);setFilters({});setParent('');setPage(1);setRows([]);setTotal(0);setLoading(true);setEditing(undefined);setDetail(null);setNotice('');setError('');};
  const filterKey=JSON.stringify(filters);
  const path=resource.path.replace(':parent',encodeURIComponent(parent));
  const canRead=allowed(`${resource.permission}:read`);
  const canCreate=!resource.noCreate&&allowed(resource.createPermission??`${resource.permission}:create`);
  const canUpdate=!resource.noUpdate&&allowed(resource.updatePermission??`${resource.permission}:update`);
  const canDelete=!resource.noDelete&&allowed(resource.deletePermission??`${resource.permission}:delete`);

  useEffect(()=>{
    let cancelled=false;
    if(!canRead||(resource.parent&&!parent)) { Promise.resolve().then(()=>{if(!cancelled){setRows([]);setLoading(false);}}); return ()=>{cancelled=true;}; }
    const params={...JSON.parse(filterKey),page,limit:20};
    api.get<Envelope<Row[]>>(path,{params}).then(response=>{
      if(cancelled)return;
      if(!Array.isArray(response.data.data))throw new Error('Unable to read the record list.');
      setRows(response.data.data);setPages(response.data.pagination?.totalPages??1);setTotal(response.data.pagination?.totalRecords??response.data.data.length);setError('');
    }).catch(cause=>{if(!cancelled)setError(getApiErrorMessage(cause,'Unable to load records.'));})
      .finally(()=>{if(!cancelled)setLoading(false);});
    return ()=>{cancelled=true;};
  },[path,filterKey,page,revision,canRead,parent,resource.parent]);
  useEffect(()=>{
    let cancelled=false;
    const sources=[...new Set([...resource.fields.map(field=>field.source),...(resource.filters??[]).map(filter=>filter.source),resource.parent?.source].filter((value):value is string=>Boolean(value)))];
    Promise.all(sources.map(async source=>[source,await listAll(source)] as const)).then(results=>{if(!cancelled)setLookups(Object.fromEntries(results));}).catch(cause=>{if(!cancelled)setError(getApiErrorMessage(cause,'Unable to load form options.'));});
    return ()=>{cancelled=true;};
  },[resource]);
  const refresh=()=>{setLoading(true);setRevision(value=>value+1);};
  const start=(row:Row|null)=>{
    setEditing(row);setDetail(null);setError('');
    setDraft(Object.fromEntries(resource.fields.map(field=>{
      const value=row?.[field.key];
      return [field.key,Array.isArray(value)?value.map(item=>typeof item==='object'&&item!==null?'optionText' in item?`${(item as Row).isCorrect?'*':''}${String((item as Row).optionText)}`:display(item):String(item)).join('\n'): value==null?'':String(value).slice(0,field.kind==='date'?10:field.kind==='datetime-local'?16:undefined)];
    })));
  };
  const fields=resource.fields.filter(field=>editing? !field.createOnly:!field.updateOnly);
  const submit=async(event:FormEvent)=>{
    event.preventDefault();setSaving(true);setError('');
    try{
      const body:Row={};
      for(const field of fields){
        const value=draft[field.key]?.trim(); if(!value)continue;
        body[field.key]=field.kind==='number'?Number(value):field.kind==='datetime-local'?new Date(value).toISOString():field.kind==='lines'?value.split('\n').map(value=>value.trim()).filter(Boolean):field.kind==='choices'?value.split('\n').filter(Boolean).map(text=>({optionText:text.replace(/^\*/, '').trim(),isCorrect:text.startsWith('*')})):value;
      }
      if(key==='materials'&&!editing&&!body.courseId&&!body.batchId)throw new Error('Select a course or batch for this material.');
      const target=editing?(resource.updatePath??`${resource.path}/:id`).replace(':id',String(editing.id)).replace(':parent',parent):resource.createPath??path;
      if(key==='questions'&&editing){
        const questions=(await listAll(path)).map(row=>row.id===editing.id?body:Object.fromEntries(resource.fields.map(field=>[field.key,row[field.key]]).filter(([,value])=>value!=null)));
        await mutate('put',path,{questions});
      } else await mutate(editing?(resource.updateMethod??'put'):'post',target,body);
      setEditing(undefined);setNotice(editing?'Changes saved.':'Record created.');refresh();
    }catch(cause){setError(getApiErrorMessage(cause,'Unable to save.'));}finally{setSaving(false);}
  };
  const remove=async(row:Row)=>{
    if(!window.confirm(`${resource.deleteStatus?'Drop':'Deactivate or archive'} ${rowLabel(row)}? Its history will be retained where required.`))return;
    setSaving(true);setError('');
    try{
      const target=(resource.deletePath??`${resource.path}/:id`).replace(':id',String(row.id)).replace(':parent',parent);
      await mutate(resource.deleteStatus?'put':'delete',target,resource.deleteStatus?{status:resource.deleteStatus}:undefined);
      setNotice('Record deactivated or archived.');refresh();
    }catch(cause){setError(getApiErrorMessage(cause,'Unable to remove this record.'));}finally{setSaving(false);}
  };
  const requestAction=async(row:Row,action:'approve'|'reject')=>{
    const remarks=window.prompt(action==='reject'?'Reason for rejection':'Approval remarks (optional)');if(remarks===null)return;
    setSaving(true);setError('');try{await mutate('post',`/certificates/requests/${row.id}/${action}`,{remarks});setNotice(`Request ${action==='approve'?'approved':'rejected'}.`);refresh();}catch(cause){setError(getApiErrorMessage(cause,'Unable to process request.'));}finally{setSaving(false);}
  };
  const input='w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm';
  const readColumn=(row:Row,column:string)=>column==='traineeName'?(row.traineeName||[row.firstName,row.lastName].filter(Boolean).join(' ')):row[column];
  const addRemark=async(row:Row)=>{
    const type=({enrollments:'enrollment',attendance:'attendance_record',certificates:'certificate',batches:'batch'} as Record<string,string>)[key];
    if(!type)return; const remark=window.prompt('Verification remark');if(!remark?.trim())return;
    try{await mutate('post','/remarks',{resourceType:type,resourceId:row.id,remark:remark.trim(),status:'NOTED'});setNotice('Verification remark saved.');}catch(cause){setError(getApiErrorMessage(cause));}
  };
  if(!canRead)return <div role="alert" className="rounded-xl border bg-white p-6">Your account does not have access to this section. <Link href="/trainer/dashboard" className="text-blue-700 underline">Dashboard</Link></div>;
  return <div className="space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-2xl font-bold text-slate-900">{resource.label}</h1><p className="mt-1 text-sm text-slate-500">{user?.organizations?.map(item=>item.name).join(', ')||user?.institutions?.map(item=>item.name).join(', ')||'Your assigned scope'} · {total} records</p></div><div className="flex gap-3"><button className="rounded-lg border bg-white px-4 py-2" onClick={refresh}>Refresh</button>{canCreate&&(!resource.parent||parent)&&<button className="rounded-lg bg-blue-700 px-4 py-2 text-white" onClick={()=>start(null)}>Create {resource.label.toLowerCase().replace(/s$/,'')}</button>}</div></header>
    <div className="flex flex-wrap gap-3 rounded-xl border bg-white p-4">
      <label className="min-w-48 text-xs font-medium">Section<select aria-label="Management section" className={input} value={key} onChange={event=>selectSection(event.target.value)}>{available.map(([value,item])=><option key={value} value={value}>{item.label}</option>)}</select></label>
      {resource.parent&&<label className="min-w-48 text-xs font-medium">{resource.parent.label}<select className={input} value={parent} onChange={event=>{setParent(event.target.value);setPage(1);setLoading(true);}}><option value="">Select {resource.parent.label.toLowerCase()}</option>{(lookups[resource.parent.source]??[]).map(row=><option key={String(row.id)} value={String(row.id)}>{rowLabel(row)}</option>)}</select></label>}
      {(resource.filters??[]).map(filter=><label key={filter.key} className="min-w-44 text-xs font-medium">{filter.label}<select className={input} value={filters[filter.key]??''} onChange={event=>{setFilters(previous=>{const next={...previous};if(event.target.value)next[filter.key]=event.target.value;else delete next[filter.key];return next;});setPage(1);setLoading(true);}}><option value="">All in your scope</option>{filter.options?.map(option=><option key={option} value={option}>{labelFor(option.toLowerCase())}</option>)}{filter.source&&(lookups[filter.source]??[]).map(row=><option key={String(row.id)} value={String(row.id)}>{rowLabel(row)}</option>)}</select></label>)}
      {['users','trainers'].includes(key)&&allowed('user:create')&&<Link href="/admin-hiring" className="self-end rounded-lg bg-blue-50 px-4 py-2 text-blue-700">Create login / assign trainer</Link>}
      {key==='enrollments'&&allowed('trainee:create')&&<Link href="/trainees/add" className="self-end rounded-lg bg-blue-50 px-4 py-2 text-blue-700">Create trainee and enroll</Link>}
    </div>
    {error&&<p role="alert" className="rounded-lg bg-red-50 p-4 text-red-700">{error}</p>}{notice&&<p role="status" className="rounded-lg bg-green-50 p-4 text-green-800">{notice}</p>}
    {editing!==undefined&&<form onSubmit={submit} className="space-y-4 rounded-xl border bg-white p-5"><h2 className="font-semibold">{editing?'Edit record':'Create record'}</h2><fieldset disabled={saving} className="grid gap-4 md:grid-cols-2">{fields.map(field=><label key={field.key} className="space-y-1 text-sm">{field.label}{field.required?' *':''}{field.options||field.source?<select className={input} required={field.required} value={draft[field.key]??''} onChange={event=>setDraft(previous=>({...previous,[field.key]:event.target.value}))}><option value="">Select / keep default</option>{field.options?.map(value=><option key={value} value={value}>{labelFor(value.toLowerCase())}</option>)}{field.source&&(lookups[field.source]??[]).map(row=><option key={String(row.id)} value={String(row.id)}>{rowLabel(row)}</option>)}</select>:['textarea','lines','choices'].includes(field.kind??'')?<textarea className={input} rows={4} required={field.required} value={draft[field.key]??''} onChange={event=>setDraft(previous=>({...previous,[field.key]:event.target.value}))}/>:<input className={input} type={field.kind??'text'} step="any" required={field.required} value={draft[field.key]??''} onChange={event=>setDraft(previous=>({...previous,[field.key]:event.target.value}))}/>}</label>)}</fieldset><div className="flex gap-3"><button disabled={saving} className="rounded-lg bg-blue-700 px-4 py-2 text-white">{saving?'Saving…':'Save'}</button><button type="button" onClick={()=>setEditing(undefined)} className="rounded-lg border px-4 py-2">Cancel</button></div></form>}
    {detail&&<section className="rounded-xl border bg-white p-5"><div className="flex justify-between"><h2 className="font-semibold">Record details</h2><button onClick={()=>setDetail(null)}>Close</button></div><dl className="mt-4 grid gap-3 sm:grid-cols-2">{Object.entries(detail).map(([field,value])=><div key={field}><dt className="text-xs text-slate-500">{labelFor(field)}</dt><dd className="break-words text-sm">{display(value)}</dd></div>)}</dl>{key==='submissions'&&<SubmissionReview key={String(detail.id)} id={String(detail.id)} canEvaluate={allowed('assessment:evaluate')} onSaved={refresh} />}</section>}
    <div className="overflow-auto rounded-xl border bg-white"><table className="w-full text-left text-sm"><thead className="bg-slate-100 text-slate-600"><tr>{resource.columns.map(column=><th className="px-4 py-3" key={column}>{labelFor(column)}</th>)}<th className="px-4 py-3">Actions</th></tr></thead><tbody>{rows.map(row=><tr key={String(row.id)} className="border-t">{resource.columns.map(column=><td className="max-w-60 px-4 py-3" key={column}>{display(readColumn(row,column))}</td>)}<td className="space-x-3 whitespace-nowrap px-4 py-3"><button className="text-blue-700" onClick={()=>setDetail(row)}>View</button>{canUpdate&&<button className="text-blue-700" onClick={()=>start(row)}>Edit</button>}{allowed('remark:create')&&['enrollments','attendance','certificates','batches'].includes(key)&&<button className="text-blue-700" onClick={()=>addRemark(row)}>Add remark</button>}{canDelete&&<button disabled={saving} className="text-red-700" onClick={()=>remove(row)}>{resource.deleteStatus?'Drop':'Deactivate / archive'}</button>}{key==='requests'&&row.status==='PENDING'&&user?.role==='SUPER_ADMIN'&&allowed('certificate:approve')&&<><button disabled={saving} className="text-green-700" onClick={()=>requestAction(row,'approve')}>Approve</button><button disabled={saving} className="text-red-700" onClick={()=>requestAction(row,'reject')}>Reject</button></>}</td></tr>)}</tbody></table>{loading?<p className="p-6">Loading…</p>:rows.length===0&&<p className="p-6 text-slate-500">{resource.parent&&!parent?`Select a ${resource.parent.label.toLowerCase()} to see its records.`:'No records in your scope.'}</p>}</div>
    <footer className="flex items-center justify-between"><span className="text-sm text-slate-500">Page {page} of {Math.max(pages,1)}</span><div className="flex gap-3"><button disabled={page<=1} onClick={()=>{setPage(value=>value-1);setLoading(true);}}>Previous</button><button disabled={page>=pages} onClick={()=>{setPage(value=>value+1);setLoading(true);}}>Next</button></div></footer>
  </div>;
}
