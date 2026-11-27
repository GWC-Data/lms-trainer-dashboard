"use client";
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { Archive, Check, ChevronLeft, ChevronRight, Eye, MessageSquarePlus, Pencil, Plus, RefreshCw, Search, X } from 'lucide-react';
import { apiClient as api } from '@/services/api/apiClient';
import { useAppSelector } from '@/store/hooks';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/Dialog';
import { getApiErrorMessage } from './errors';
import { display, listAll, mutate, rowLabel, type Envelope } from './api';
import { resources, labelFor, type Field, type Row } from './resources';
import SubmissionReview from './SubmissionReview';
import { StatusPill } from './StatusPill';

type Dialogue = { mode: 'create' | 'edit' | 'view' | 'deactivate'; row: Row | null } | null;

const PAGE_SIZE = 20;
const INPUT = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-[#CD7355] focus:outline-none focus:ring-2 focus:ring-[#F4C4B5]';
const ICON_BUTTON = 'inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40';
const DANGER_ICON_BUTTON = 'inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-40';
const SUCCESS_ICON_BUTTON = 'inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-40';

const readColumn = (row: Row, column: string) =>
  column === 'traineeName' ? row.traineeName || [row.firstName, row.lastName].filter(Boolean).join(' ') : row[column];

const toDraft = (row: Row | null, field: Field): string => {
  const value = row?.[field.key];
  if (Array.isArray(value)) {
    return value
      .map((item) =>
        typeof item === 'object' && item !== null
          ? 'optionText' in item
            ? `${(item as Row).isCorrect ? '*' : ''}${String((item as Row).optionText)}`
            : display(item)
          : String(item),
      )
      .join('\n');
  }
  if (value == null) return '';
  return String(value).slice(0, field.kind === 'date' ? 10 : field.kind === 'datetime-local' ? 16 : undefined);
};

function IconButton({ title, onClick, className, disabled, children }: { title: string; onClick: () => void; className: string; disabled?: boolean; children: ReactNode }) {
  return (
    <button type="button" title={title} aria-label={title} onClick={onClick} disabled={disabled} className={className}>
      {children}
    </button>
  );
}

export interface WorkspaceExtras {
  /** Treat the page as dedicated to one section: never show the Section switcher. */
  lockSection?: boolean;
  /** Preselect the parent record (e.g. the assessment whose questions are listed). */
  parentId?: string;
  title?: string;
  subtitle?: string;
  createLabel?: string;
  emptyTitle?: string;
  emptyHint?: string;
}

export default function ResourceWorkspace({ initial = 'institutions', only, lockSection, parentId, title, subtitle, createLabel, emptyTitle, emptyHint }: { initial?: string; only?: string[] } & WorkspaceExtras) {
  const user = useAppSelector((state) => state.auth.user);
  const allowed = (code: string) => Boolean(user?.permissions?.includes(code));
  const available = Object.entries(resources)
    .filter(([name]) => !only || only.includes(name))
    .filter(([, resource]) => allowed(`${resource.permission}:read`));

  const [key, setKey] = useState(initial);
  const resource = resources[key];
  const [rows, setRows] = useState<Row[]>([]);
  const [lookups, setLookups] = useState<Record<string, Row[]>>({});
  const [parent, setParent] = useState(parentId ?? '');
  useEffect(() => {
    if (parentId !== undefined) {
      setParent(parentId);
      setPage(1);
      setLoading(true);
    }
  }, [parentId]);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [dialog, setDialog] = useState<Dialogue>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const filterKey = JSON.stringify(filters);
  const path = resource.path.replace(':parent', encodeURIComponent(parent));
  const canRead = allowed(`${resource.permission}:read`);
  const canCreate = !resource.noCreate && allowed(resource.createPermission ?? `${resource.permission}:create`);
  const canUpdate = !resource.noUpdate && allowed(resource.updatePermission ?? `${resource.permission}:update`);
  const canDelete = !resource.noDelete && allowed(resource.deletePermission ?? `${resource.permission}:delete`);
  const singular = resource.label.replace(/s$/, '');

  const selectSection = (value: string) => {
    setKey(value);
    setFilters({});
    setParent('');
    setSearch('');
    setPage(1);
    setRows([]);
    setTotal(0);
    setLoading(true);
    setDialog(null);
    setNotice('');
    setError('');
  };

  useEffect(() => {
    let cancelled = false;
    if (!canRead || (resource.parent && !parent)) {
      Promise.resolve().then(() => {
        if (!cancelled) {
          setRows([]);
          setLoading(false);
        }
      });
      return () => {
        cancelled = true;
      };
    }
    const params = { ...JSON.parse(filterKey), page, limit: PAGE_SIZE };
    api
      .get<Envelope<Row[]>>(path, { params })
      .then((response) => {
        if (cancelled) return;
        if (!Array.isArray(response.data.data)) throw new Error('Unable to read the record list.');
        setRows(response.data.data);
        setPages(response.data.pagination?.totalPages ?? 1);
        setTotal(response.data.pagination?.totalRecords ?? response.data.data.length);
        setError('');
      })
      .catch((cause) => {
        if (!cancelled) setError(getApiErrorMessage(cause, 'Unable to load records.'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [path, filterKey, page, revision, canRead, parent, resource.parent]);

  useEffect(() => {
    let cancelled = false;
    const sources = [
      ...new Set(
        [...resource.fields.map((field) => field.source), ...(resource.filters ?? []).map((filter) => filter.source), resource.parent?.source].filter(
          (value): value is string => Boolean(value),
        ),
      ),
    ];
    Promise.all(sources.map(async (source) => [source, await listAll(source)] as const))
      .then((results) => {
        if (!cancelled) setLookups(Object.fromEntries(results));
      })
      .catch((cause) => {
        if (!cancelled) setError(getApiErrorMessage(cause, 'Unable to load form options.'));
      });
    return () => {
      cancelled = true;
    };
  }, [resource]);

  const refresh = () => {
    setLoading(true);
    setRevision((value) => value + 1);
  };

  const visibleRows = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return rows;
    return rows.filter((row) => resource.columns.some((column) => display(readColumn(row, column)).toLowerCase().includes(term)));
  }, [rows, search, resource.columns]);

  const openForm = (row: Row | null) => {
    setError('');
    setDraft(Object.fromEntries(resource.fields.map((field) => [field.key, toDraft(row, field)])));
    setDialog({ mode: row ? 'edit' : 'create', row });
  };

  const closeDialog = () => {
    setDialog(null);
    setError('');
  };

  const editing = dialog?.mode === 'edit' ? dialog.row : null;
  const fields = resource.fields.filter((field) => (editing ? !field.createOnly : !field.updateOnly));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const body: Row = {};
      for (const field of fields) {
        const value = draft[field.key]?.trim();
        if (!value) continue;
        body[field.key] =
          field.kind === 'number'
            ? Number(value)
            : field.kind === 'datetime-local'
              ? new Date(value).toISOString()
              : field.kind === 'lines'
                ? value.split('\n').map((item) => item.trim()).filter(Boolean)
                : field.kind === 'choices'
                  ? value.split('\n').filter(Boolean).map((text) => ({ optionText: text.replace(/^\*/, '').trim(), isCorrect: text.startsWith('*') }))
                  : value;
      }
      if (key === 'materials' && !editing && !body.courseId && !body.batchId) throw new Error('Select a course or batch for this material.');
      const target = editing
        ? (resource.updatePath ?? `${resource.path}/:id`).replace(':id', String(editing.id)).replace(':parent', parent)
        : (resource.createPath ?? path);
      if (key === 'questions' && editing) {
        const questions = (await listAll(path)).map((row) =>
          row.id === editing.id ? body : Object.fromEntries(resource.fields.map((field) => [field.key, row[field.key]]).filter(([, value]) => value != null)),
        );
        await mutate('put', path, { questions });
      } else {
        await mutate(editing ? (resource.updateMethod ?? 'put') : 'post', target, body);
      }
      setDialog(null);
      setNotice(editing ? 'Changes saved.' : 'Record created.');
      refresh();
    } catch (cause) {
      setError(getApiErrorMessage(cause, 'Unable to save.'));
    } finally {
      setSaving(false);
    }
  };

  const confirmDeactivate = async () => {
    const row = dialog?.row;
    if (!row) return;
    setSaving(true);
    setError('');
    try {
      const target = (resource.deletePath ?? `${resource.path}/:id`).replace(':id', String(row.id)).replace(':parent', parent);
      await mutate(resource.deleteStatus ? 'put' : 'delete', target, resource.deleteStatus ? { status: resource.deleteStatus } : undefined);
      setDialog(null);
      setNotice('Record deactivated or archived.');
      refresh();
    } catch (cause) {
      setError(getApiErrorMessage(cause, 'Unable to remove this record.'));
    } finally {
      setSaving(false);
    }
  };

  const requestAction = async (row: Row, action: 'approve' | 'reject') => {
    const remarks = window.prompt(action === 'reject' ? 'Reason for rejection' : 'Approval remarks (optional)');
    if (remarks === null) return;
    setSaving(true);
    setError('');
    try {
      await mutate('post', `/certificates/requests/${row.id}/${action}`, { remarks });
      setNotice(`Request ${action === 'approve' ? 'approved' : 'rejected'}.`);
      refresh();
    } catch (cause) {
      setError(getApiErrorMessage(cause, 'Unable to process request.'));
    } finally {
      setSaving(false);
    }
  };

  const addRemark = async (row: Row) => {
    const type = ({ enrollments: 'enrollment', attendance: 'attendance_record', certificates: 'certificate', batches: 'batch' } as Record<string, string>)[key];
    if (!type) return;
    const remark = window.prompt('Verification remark');
    if (!remark?.trim()) return;
    try {
      await mutate('post', '/remarks', { resourceType: type, resourceId: row.id, remark: remark.trim(), status: 'NOTED' });
      setNotice('Verification remark saved.');
    } catch (cause) {
      setError(getApiErrorMessage(cause));
    }
  };

  if (!canRead) {
    return (
      <div role="alert" className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
        Your account does not have access to this section.{' '}
        <Link href="/trainer/dashboard" className="font-medium text-[#CD7355] underline">
          Back to dashboard
        </Link>
      </div>
    );
  }

  const scopeText =
    user?.organizations?.map((item) => item.name).join(', ') || user?.institutions?.map((item) => item.name).join(', ') || 'Your assigned scope';

  const renderField = (field: Field) => {
    const value = draft[field.key] ?? '';
    const setValue = (next: string) => setDraft((previous) => ({ ...previous, [field.key]: next }));
    const wide = field.kind === 'textarea' || field.kind === 'lines' || field.kind === 'choices';
    let control: ReactNode;
    if (field.options || field.source) {
      control = (
        <select className={INPUT} required={field.required} value={value} onChange={(event) => setValue(event.target.value)}>
          <option value="">{field.required ? 'Select…' : 'Not set'}</option>
          {field.options?.map((option) => (
            <option key={option} value={option}>
              {labelFor(option.toLowerCase())}
            </option>
          ))}
          {field.source &&
            (lookups[field.source] ?? []).map((row) => (
              <option key={String(row.id)} value={String(row.id)}>
                {rowLabel(row)}
              </option>
            ))}
        </select>
      );
    } else if (wide) {
      control = (
        <textarea
          className={INPUT}
          rows={field.kind === 'textarea' ? 3 : 4}
          required={field.required}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder={field.kind === 'lines' ? 'One item per line' : field.kind === 'choices' ? 'One option per line. Start correct answers with *' : undefined}
        />
      );
    } else {
      control = <input className={INPUT} type={field.kind ?? 'text'} step="any" required={field.required} value={value} onChange={(event) => setValue(event.target.value)} />;
    }
    return (
      <label key={field.key} className={`block ${wide ? 'md:col-span-2' : ''}`}>
        <span className="mb-1.5 block text-sm font-medium text-slate-700">
          {field.label}
          {field.required && <span className="text-red-500"> *</span>}
        </span>
        {control}
      </label>
    );
  };

  const dialogTitle =
    dialog?.mode === 'edit'
      ? `Edit ${singular.toLowerCase()}`
      : dialog?.mode === 'view'
        ? `${singular} details`
        : dialog?.mode === 'deactivate'
          ? resource.deleteStatus
            ? 'Drop record'
            : 'Deactivate record'
          : `Create ${singular.toLowerCase()}`;

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#CD7355]">{scopeText}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">{title ?? resource.label}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {subtitle ? `${subtitle} · ` : ''}{total.toLocaleString()} {total === 1 ? 'record' : 'records'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={refresh}>
            <RefreshCw className="mr-2 h-4 w-4" />
            Refresh
          </Button>
          {canCreate && (!resource.parent || parent) && (
            <Button onClick={() => openForm(null)}>
              <Plus className="mr-2 h-4 w-4" />
              {createLabel ?? `Create ${singular.toLowerCase()}`}
            </Button>
          )}
        </div>
      </header>

      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        {!lockSection && available.length > 1 && (
          <label className="min-w-48 space-y-1 text-xs font-medium text-slate-600">
            Section
            <select aria-label="Management section" className={INPUT} value={key} onChange={(event) => selectSection(event.target.value)}>
              {available.map(([value, item]) => (
                <option key={value} value={value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="relative min-w-64 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input aria-label="Search this page" className={`${INPUT} pl-9`} placeholder={`Search ${resource.label.toLowerCase()}…`} value={search} onChange={(event) => setSearch(event.target.value)} />
        </div>
        {resource.parent && (
          <label className="min-w-48 space-y-1 text-xs font-medium text-slate-600">
            {resource.parent.label}
            <select
              className={INPUT}
              value={parent}
              onChange={(event) => {
                setParent(event.target.value);
                setPage(1);
                setLoading(true);
              }}
            >
              <option value="">Select {resource.parent.label.toLowerCase()}</option>
              {(lookups[resource.parent.source] ?? []).map((row) => (
                <option key={String(row.id)} value={String(row.id)}>
                  {rowLabel(row)}
                </option>
              ))}
            </select>
          </label>
        )}
        {(resource.filters ?? []).map((filter) => (
          <label key={filter.key} className="min-w-44 space-y-1 text-xs font-medium text-slate-600">
            {filter.label}
            <select
              className={INPUT}
              value={filters[filter.key] ?? ''}
              onChange={(event) => {
                setFilters((previous) => {
                  const next = { ...previous };
                  if (event.target.value) next[filter.key] = event.target.value;
                  else delete next[filter.key];
                  return next;
                });
                setPage(1);
                setLoading(true);
              }}
            >
              <option value="">All in your scope</option>
              {filter.options?.map((option) => (
                <option key={option} value={option}>
                  {labelFor(option.toLowerCase())}
                </option>
              ))}
              {filter.source &&
                (lookups[filter.source] ?? []).map((row) => (
                  <option key={String(row.id)} value={String(row.id)}>
                    {rowLabel(row)}
                  </option>
                ))}
            </select>
          </label>
        ))}
        {key === 'enrollments' && allowed('trainee:create') && (
          <Link href="/trainees/add" className="self-end rounded-lg bg-[#FBECE7] px-4 py-2 text-sm font-medium text-[#A74F40] hover:bg-[#F4C4B5]">
            Create trainee and enroll
          </Link>
        )}
      </div>

      {error && !dialog && (
        <div role="alert" className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>{error}</span>
          <button type="button" aria-label="Dismiss" onClick={() => setError('')}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      {notice && (
        <div role="status" className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <span className="inline-flex items-center gap-2">
            <Check className="h-4 w-4" />
            {notice}
          </span>
          <button type="button" aria-label="Dismiss" onClick={() => setNotice('')}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                {resource.columns.map((column) => (
                  <th key={column} scope="col" className="whitespace-nowrap px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    {resource.columnLabels?.[column] ?? labelFor(column)}
                  </th>
                ))}
                <th scope="col" className="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading &&
                rows.length === 0 &&
                [0, 1, 2].map((index) => (
                  <tr key={`skeleton-${index}`} className="animate-pulse">
                    {resource.columns.map((column) => (
                      <td key={column} className="px-5 py-4">
                        <div className="h-3 w-24 rounded bg-slate-100" />
                      </td>
                    ))}
                    <td className="px-5 py-4" />
                  </tr>
                ))}
              {visibleRows.map((row) => (
                <tr key={String(row.id)} className="transition-colors hover:bg-slate-50/80">
                  {resource.columns.map((column, index) => (
                    <td key={column} className={`max-w-xs truncate px-5 py-3.5 text-sm ${index === 0 ? 'font-medium text-slate-900' : 'text-slate-600'}`}>
                      {column === 'status' ? <StatusPill value={row[column]} /> : display(readColumn(row, column))}
                    </td>
                  ))}
                  <td className="whitespace-nowrap px-5 py-3.5 text-right">
                    <div className="inline-flex items-center gap-1">
                      <IconButton title="View" onClick={() => setDialog({ mode: 'view', row })} className={ICON_BUTTON}>
                        <Eye className="h-4 w-4" />
                      </IconButton>
                      {canUpdate && (
                        <IconButton title="Edit" onClick={() => openForm(row)} className={ICON_BUTTON}>
                          <Pencil className="h-4 w-4" />
                        </IconButton>
                      )}
                      {allowed('remark:create') && ['enrollments', 'attendance', 'certificates', 'batches'].includes(key) && (
                        <IconButton title="Add remark" onClick={() => addRemark(row)} className={ICON_BUTTON}>
                          <MessageSquarePlus className="h-4 w-4" />
                        </IconButton>
                      )}
                      {key === 'requests' && row.status === 'PENDING' && user?.role === 'SUPER_ADMIN' && allowed('certificate:approve') && (
                        <>
                          <IconButton title="Approve" onClick={() => requestAction(row, 'approve')} className={SUCCESS_ICON_BUTTON} disabled={saving}>
                            <Check className="h-4 w-4" />
                          </IconButton>
                          <IconButton title="Reject" onClick={() => requestAction(row, 'reject')} className={DANGER_ICON_BUTTON} disabled={saving}>
                            <X className="h-4 w-4" />
                          </IconButton>
                        </>
                      )}
                      {canDelete && (
                        <IconButton
                          title={resource.deleteStatus ? 'Drop' : 'Deactivate or archive'}
                          onClick={() => setDialog({ mode: 'deactivate', row })}
                          className={DANGER_ICON_BUTTON}
                          disabled={saving}
                        >
                          <Archive className="h-4 w-4" />
                        </IconButton>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!loading && visibleRows.length === 0 && (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-medium text-slate-700">
              {resource.parent && !parent
                ? `Select a ${resource.parent.label.toLowerCase()} to see its records.`
                : search
                  ? 'No records match this search on the current page.'
                  : emptyTitle ?? 'No records in your scope yet.'}
            </p>
            {emptyHint && !(resource.parent && !parent) && !search && <p className="mt-1 text-xs text-slate-500">{emptyHint}</p>}
          </div>
        )}
      </div>

      <footer className="flex items-center justify-between text-sm text-slate-500">
        <span>
          Page {page} of {Math.max(pages, 1)}
        </span>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => {
              setPage((value) => value - 1);
              setLoading(true);
            }}
          >
            <ChevronLeft className="mr-1 h-4 w-4" />
            Previous
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= pages}
            onClick={() => {
              setPage((value) => value + 1);
              setLoading(true);
            }}
          >
            Next
            <ChevronRight className="ml-1 h-4 w-4" />
          </Button>
        </div>
      </footer>

      <Dialog open={dialog !== null} onOpenChange={(open) => (!open ? closeDialog() : undefined)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{dialogTitle}</DialogTitle>
          </DialogHeader>

          {dialog && (dialog.mode === 'create' || dialog.mode === 'edit') && (
            <form id="resource-form" onSubmit={submit} className="space-y-4">
              {error && (
                <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {error}
                </p>
              )}
              <fieldset disabled={saving} className="grid gap-4 md:grid-cols-2">
                {fields.map(renderField)}
              </fieldset>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={closeDialog} disabled={saving}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? 'Saving…' : 'Save'}
                </Button>
              </DialogFooter>
            </form>
          )}

          {dialog?.mode === 'view' && dialog.row && (
            <div className="space-y-5">
              <dl className="grid gap-4 sm:grid-cols-2">
                {Object.entries(dialog.row).map(([field, value]) => (
                  <div key={field} className="rounded-lg bg-slate-50 px-3 py-2">
                    <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{labelFor(field)}</dt>
                    <dd className="mt-0.5 break-words text-sm text-slate-900">{display(value)}</dd>
                  </div>
                ))}
              </dl>
              {key === 'submissions' && (
                <SubmissionReview key={String(dialog.row.id)} id={String(dialog.row.id)} canEvaluate={allowed('assessment:evaluate')} onSaved={refresh} />
              )}
              <DialogFooter>
                <Button variant="outline" onClick={closeDialog}>
                  Close
                </Button>
              </DialogFooter>
            </div>
          )}

          {dialog?.mode === 'deactivate' && dialog.row && (
            <div className="space-y-4">
              <p className="text-sm text-slate-700">
                {resource.deleteStatus ? 'Drop' : 'Deactivate or archive'} <strong>{rowLabel(dialog.row)}</strong>? Its history is kept where it is required.
              </p>
              {error && (
                <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {error}
                </p>
              )}
              <DialogFooter>
                <Button variant="outline" onClick={closeDialog} disabled={saving}>
                  Cancel
                </Button>
                <Button variant="destructive" onClick={confirmDeactivate} disabled={saving}>
                  {resource.deleteStatus ? 'Drop' : 'Deactivate'}
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
