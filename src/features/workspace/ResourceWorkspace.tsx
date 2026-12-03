"use client";
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { Archive, Check, ChevronLeft, ChevronRight, Eye, MessageSquarePlus, Pencil, Plus, RefreshCw, Search, X, Lock } from 'lucide-react';
import { deduplicatedGet } from '@/services/api/apiClient';
import { useAppSelector } from '@/store/hooks';
import { Button } from '@/components/ui/Button';
import { DropdownSelect } from '@/components/ui/Select';
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/Dialog';
import { getApiErrorMessage } from './errors';
import { display, listAll, mutate, rowLabel, type Envelope } from './api';
import { resources, labelFor, type Field, type Row } from './resources';
import SubmissionReview from './SubmissionReview';
import { StatusPill } from './StatusPill';
import { AssessmentQuestionsTable } from './AssessmentQuestionsTable';
import { QuestionViewDialog } from './QuestionViewDialog';
import { QuestionEditorDialog, type QuestionSavePayload } from './QuestionEditorDialog';
import { readQuestionText } from './questionUtils';

type Dialogue = { mode: 'create' | 'edit' | 'view' | 'deactivate'; row: Row | null } | null;
type PromptDialogState =
  | { kind: 'request'; row: Row; action: 'approve' | 'reject'; value: string }
  | { kind: 'remark'; row: Row; resourceType: string; value: string }
  | null;

const PAGE_SIZE = 20;
const INPUT = 'w-full rounded-[6px] border border-[#E5E7EB] bg-white px-3 py-1.5 text-[13px] font-normal text-[#102747] placeholder:text-[#64748B] focus:border-[#DE896A] focus:outline-none focus:ring-2 focus:ring-[#DE896A]/15 transition-colors';
const QUESTION_INPUT = 'w-full rounded-[6px] border border-[#E5E7EB] bg-white px-3 text-[13px] font-normal text-[#102747] placeholder:text-[#64748B] focus:border-[#DE896A] focus:outline-none focus:ring-2 focus:ring-[#DE896A]/15 transition-colors';
const ICON_BUTTON = 'inline-flex h-8 w-8 items-center justify-center rounded-md text-[#64748B] transition hover:bg-[#FDF3F0] hover:text-[#DE896A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] disabled:opacity-40';
const DANGER_ICON_BUTTON = 'inline-flex h-8 w-8 items-center justify-center rounded-md text-[#64748B] transition hover:bg-red-50 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] disabled:opacity-40';
const SUCCESS_ICON_BUTTON = 'inline-flex h-8 w-8 items-center justify-center rounded-md text-[#64748B] transition hover:bg-emerald-50 hover:text-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] disabled:opacity-40';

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
  /** Human-readable parent assessment title for question dialogs. */
  assessmentTitle?: string;
  title?: string;
  subtitle?: string;
  createLabel?: string;
  emptyTitle?: string;
  emptyHint?: string;
  /** Question paper is locked (the parent quiz is no longer a draft): view only. */
  questionsReadOnly?: boolean;
  /** Word used for the parent record in the UI, e.g. 'Quiz'. */
  assessmentNoun?: string;
}

export default function ResourceWorkspace({ initial = 'institutions', only, lockSection, parentId, assessmentTitle, questionsReadOnly = false, assessmentNoun, title, subtitle, createLabel, emptyTitle, emptyHint }: { initial?: string; only?: string[] } & WorkspaceExtras) {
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
  const [promptModal, setPromptModal] = useState<PromptDialogState>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const filterKey = JSON.stringify(filters);
  const path = resource.path.replace(':parent', encodeURIComponent(parent));
  const canRead = allowed(`${resource.permission}:read`);
  const locked = questionsReadOnly && key === 'questions';
  const canCreate = !locked && !resource.noCreate && allowed(resource.createPermission ?? `${resource.permission}:create`);
  const canUpdate = !locked && !resource.noUpdate && allowed(resource.updatePermission ?? `${resource.permission}:update`);
  const canDelete = !locked && !resource.noDelete && allowed(resource.deletePermission ?? `${resource.permission}:delete`);
  const parentNoun = (label?: string) => (label === 'Assessment' && assessmentNoun ? assessmentNoun : label);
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
    deduplicatedGet<Envelope<Row[]>>(path, { params })
      .then((envelope) => {
        if (cancelled) return;
        if (!Array.isArray(envelope.data)) throw new Error('Unable to read the record list.');
        setRows(envelope.data);
        setPages(envelope.pagination?.totalPages ?? 1);
        setTotal(envelope.pagination?.totalRecords ?? envelope.data.length);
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

  const nextQuestionSequence = useMemo(() => {
    if (key !== 'questions') return 1;
    const maxSequence = rows.reduce((max, row) => {
      const seq = Number(row.sequence);
      return Number.isFinite(seq) && seq > max ? seq : max;
    }, 0);
    return maxSequence + 1;
  }, [key, rows]);

  const resolvedAssessmentTitle = useMemo(() => {
    if (assessmentTitle?.trim()) return assessmentTitle.trim();
    if (key !== 'questions' || !parent || !resource.parent?.source) return undefined;
    const match = (lookups[resource.parent.source] ?? []).find(
      (row) => String(row.id) === parent
    );
    return match ? rowLabel(match) : undefined;
  }, [assessmentTitle, key, parent, resource.parent, lookups]);

  const saveQuestion = async (payload: QuestionSavePayload) => {
    setSaving(true);
    setError('');
    try {
      const body: Row = { ...payload };
      if (editing) {
        const questions = (await listAll(path)).map((row) =>
          row.id === editing.id
            ? body
            : Object.fromEntries(
                resource.fields
                  .map((field) => [field.key, row[field.key]])
                  .filter(([, value]) => value != null)
              )
        );
        await mutate('put', path, { questions });
      } else {
        await mutate('post', resource.createPath ?? path, body);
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

  const requestAction = (row: Row, action: 'approve' | 'reject') => {
    setPromptModal({ kind: 'request', row, action, value: '' });
  };

  const addRemark = (row: Row) => {
    const type = ({ enrollments: 'enrollment', attendance: 'attendance_record', certificates: 'certificate', batches: 'batch' } as Record<string, string>)[key];
    if (!type) return;
    setPromptModal({ kind: 'remark', row, resourceType: type, value: '' });
  };

  const submitPromptModal = async (event: FormEvent) => {
    event.preventDefault();
    if (!promptModal) return;
    if (promptModal.kind === 'remark' && !promptModal.value.trim()) {
      setError('Enter a verification remark before saving.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      if (promptModal.kind === 'request') {
        await mutate('post', `/certificates/requests/${promptModal.row.id}/${promptModal.action}`, { remarks: promptModal.value });
        setNotice(`Request ${promptModal.action === 'approve' ? 'approved' : 'rejected'}.`);
        refresh();
      } else {
        await mutate('post', '/remarks', {
          resourceType: promptModal.resourceType,
          resourceId: promptModal.row.id,
          remark: promptModal.value.trim(),
          status: 'NOTED',
        });
        setNotice('Verification remark saved.');
      }
      setPromptModal(null);
    } catch (cause) {
      setError(getApiErrorMessage(cause, 'Unable to save.'));
    } finally {
      setSaving(false);
    }
  };

  if (!canRead) {
    return (
      <div role="alert" className="rounded-[8px] border border-[#E5E7EB] bg-white p-8 text-[13px] text-[#64748B]">
        Your account does not have access to this section.{' '}
        <Link href="/trainer/dashboard" className="font-medium text-[#8C4438] underline">
          Back to dashboard
        </Link>
      </div>
    );
  }

  const scopeText =
    user?.organizations?.map((item) => item.name).join(', ') || user?.institutions?.map((item) => item.name).join(', ') || 'Your assigned scope';

  const isQuestionForm = key === 'questions';

  const renderField = (field: Field) => {
    const value = draft[field.key] ?? '';
    const setValue = (next: string) => setDraft((previous) => ({ ...previous, [field.key]: next }));
    const wide = field.kind === 'textarea' || field.kind === 'lines' || field.kind === 'choices';
    const fullWidth = wide || (isQuestionForm && (field.key === 'sequence' || field.key === 'expectedAnswer'));
    let control: ReactNode;
    if (field.options || field.source) {
      const fieldOptions = [
        { value: '', label: field.required ? 'Select…' : 'Not set' },
        ...(field.options?.map((option) => ({ value: option, label: labelFor(option.toLowerCase()) })) ?? []),
        ...(field.source
          ? (lookups[field.source] ?? []).map((row) => ({ value: String(row.id), label: rowLabel(row) }))
          : []),
      ];
      control = (
        <DropdownSelect
          value={value}
          onValueChange={setValue}
          placeholder={field.required ? 'Select…' : 'Not set'}
          options={fieldOptions}
        />
      );
    } else if (wide) {
      control = (
        <textarea
          className={isQuestionForm ? `${QUESTION_INPUT} py-2.5 leading-relaxed` : INPUT}
          rows={field.kind === 'textarea' ? 3 : 4}
          required={field.required}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder={field.kind === 'lines' ? 'One item per line' : field.kind === 'choices' ? 'One option per line. Start correct answers with *' : undefined}
        />
      );
    } else {
      control = (
        <input
          className={isQuestionForm ? `${QUESTION_INPUT} h-9` : `${INPUT} h-9`}
          type={field.kind ?? 'text'}
          step="any"
          required={field.required}
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
      );
    }
    return (
      <label key={field.key} className={`block ${fullWidth ? 'md:col-span-2' : ''}`}>
        <span className={isQuestionForm ? 'mb-2 block text-[13px] font-medium text-[#102747]' : 'mb-1.5 block text-[13px] font-medium text-[#102747]'}>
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
          ? isQuestionForm
            ? 'Archive question'
            : resource.deleteStatus
              ? 'Drop record'
              : 'Deactivate record'
          : `Create ${singular.toLowerCase()}`;

  const HeadingTag = lockSection ? 'h2' : 'h1';

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          {!lockSection && <p className="text-xs font-medium uppercase tracking-wider text-[#8C4438]">{scopeText}</p>}
          <HeadingTag className={lockSection ? 'section-heading' : 'page-title mt-1'}>
            {title ?? resource.label}
          </HeadingTag>
          <p className="mt-[4px] text-[13px] text-[#64748B]">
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

      {locked && (
        <p role="note" className="flex items-center gap-2 rounded-[8px] border border-[#E5E7EB] bg-[#F8FAFC] px-3.5 py-2 text-[12.5px] text-[#64748B]">
          <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Questions cannot be modified after the quiz is published.
        </p>
      )}

      <div className="flex flex-wrap items-end gap-3 rounded-[8px] border border-[#E5E7EB] bg-white p-4 shadow-xs">
        {!lockSection && available.length > 1 && (
          <div className="min-w-48 space-y-1 text-[13px] font-medium text-[#64748B]">
            <span className="block">Section</span>
            <DropdownSelect
              aria-label="Management section"
              value={key}
              onValueChange={selectSection}
              options={available.map(([value, item]) => ({ value, label: item.label }))}
            />
          </div>
        )}
        <div className="relative min-w-64 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
          <input aria-label="Search this page" className={`${INPUT} h-9 pl-9`} placeholder={`Search ${resource.label.toLowerCase()}…`} value={search} onChange={(event) => setSearch(event.target.value)} />
        </div>
        {resource.parent && (
          <div className="min-w-48 space-y-1 text-xs font-medium text-[#64748B]">
            <span className="block">{parentNoun(resource.parent.label)}</span>
            <DropdownSelect
              value={parent}
              onValueChange={(val) => {
                setParent(val);
                setPage(1);
                setLoading(true);
              }}
              placeholder={`Select ${parentNoun(resource.parent.label)?.toLowerCase()}`}
              options={[
                { value: '', label: `Select ${parentNoun(resource.parent.label)?.toLowerCase()}` },
                ...(lookups[resource.parent.source] ?? []).map((row) => ({ value: String(row.id), label: rowLabel(row) })),
              ]}
            />
          </div>
        )}
        {(resource.filters ?? []).map((filter) => (
          <div key={filter.key} className="min-w-44 space-y-1 text-xs font-medium text-slate-600">
            <span className="block">{filter.label}</span>
            <DropdownSelect
              value={filters[filter.key] ?? ''}
              onValueChange={(val) => {
                setFilters((previous) => {
                  const next = { ...previous };
                  if (val) next[filter.key] = val;
                  else delete next[filter.key];
                  return next;
                });
                setPage(1);
                setLoading(true);
              }}
              placeholder="All in your scope"
              options={[
                { value: '', label: 'All in your scope' },
                ...(filter.options?.map((option) => ({ value: option, label: labelFor(option.toLowerCase()) })) ?? []),
                ...(filter.source
                  ? (lookups[filter.source] ?? []).map((row) => ({ value: String(row.id), label: rowLabel(row) }))
                  : []),
              ]}
            />
          </div>
        ))}
        {key === 'enrollments' && allowed('trainee:create') && (
          <Link href="/trainees/add" className="self-end rounded-lg bg-[#FBECE7] px-4 py-2 text-[13px] font-medium text-[#A74F40] hover:bg-[#F4C4B5]">
            Create trainee and enroll
          </Link>
        )}
      </div>

      {error && !dialog && (
        <div role="alert" className="flex items-start justify-between gap-3 rounded-[8px] border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700">
          <span>{error}</span>
          <button type="button" aria-label="Dismiss" onClick={() => setError('')}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      {notice && (
        <div role="status" className="flex items-center justify-between gap-3 rounded-[8px] border border-emerald-200 bg-emerald-50 px-4 py-3 text-[13px] text-emerald-800">
          <span className="inline-flex items-center gap-2">
            <Check className="h-4 w-4" />
            {notice}
          </span>
          <button type="button" aria-label="Dismiss" onClick={() => setNotice('')}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {isQuestionForm ? (
        <AssessmentQuestionsTable
          rows={visibleRows}
          loading={loading}
          hasParent={!resource.parent || Boolean(parent)}
          parentLabel={parentNoun(resource.parent?.label) ?? assessmentNoun ?? 'Assessment'}
          search={search}
          emptyTitle={emptyTitle}
          emptyHint={emptyHint}
          canUpdate={canUpdate}
          canDelete={canDelete}
          saving={saving}
          onView={(row) => {
            setError('');
            setDialog({ mode: 'view', row });
          }}
          onEdit={(row) => openForm(row)}
          onArchive={(row) => {
            setError('');
            setDialog({ mode: 'deactivate', row });
          }}
        />
      ) : (
      <div className="overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-[#F1F5F9]">
            <thead className="border-b border-[#E5E7EB] bg-[#F6F7F9]">
              <tr className="h-[42px]">
                {resource.columns.map((column) => (
                  <th key={column} scope="col" className="whitespace-nowrap px-3.5 text-left text-[13px] font-medium text-[#475569]">
                    {resource.columnLabels?.[column] ?? labelFor(column)}
                  </th>
                ))}
                <th scope="col" className="px-3.5 text-right text-[13px] font-medium text-[#475569]">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {loading &&
                rows.length === 0 &&
                [0, 1, 2].map((index) => (
                  <tr key={`skeleton-${index}`} className="h-[48px] animate-pulse">
                    {resource.columns.map((column) => (
                      <td key={column} className="px-3.5 py-2.5">
                        <div className="h-3.5 w-24 rounded bg-slate-100" />
                      </td>
                    ))}
                    <td className="px-3.5 py-2.5" />
                  </tr>
                ))}
              {visibleRows.map((row) => (
                <tr key={String(row.id)} className="h-[48px] transition-colors hover:bg-[#FDF3F0]">
                  {resource.columns.map((column, index) => {
                    const cellText = display(readColumn(row, column));
                    const isQuestionText = column === 'questionText';
                    return (
                      <td
                        key={column}
                        title={cellText !== '—' ? cellText : undefined}
                        className={`px-3.5 py-2.5 text-[13px] ${isQuestionText ? 'min-w-[260px] max-w-md whitespace-normal break-words leading-snug' : 'max-w-xs truncate'} ${index === 0 ? 'font-medium text-[#102747]' : 'font-normal text-[#475569]'}`}
                      >
                        {column === 'status' ? <StatusPill value={row[column]} /> : cellText}
                      </td>
                    );
                  })}
                  <td className="whitespace-nowrap px-3.5 py-2.5 text-right">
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
            <p className="text-[13px] font-medium text-slate-700">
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
      )}

      <footer className="flex items-center justify-between text-[13px] text-slate-500">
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

      {isQuestionForm && dialog?.mode === 'view' && (
        <QuestionViewDialog
          open
          question={dialog.row}
          assessmentTitle={resolvedAssessmentTitle}
          canUpdate={canUpdate}
          assessmentNoun={assessmentNoun}
          onClose={closeDialog}
          onEdit={(row) => openForm(row)}
        />
      )}

      {isQuestionForm && (dialog?.mode === 'create' || dialog?.mode === 'edit') && (
        <QuestionEditorDialog
          open
          mode={dialog.mode}
          question={dialog.row}
          assessmentTitle={resolvedAssessmentTitle}
          nextSequence={nextQuestionSequence}
          saving={saving}
          serverError={error}
          onClose={closeDialog}
          onSave={saveQuestion}
        />
      )}

      <Dialog
        open={dialog !== null && (!isQuestionForm || dialog.mode === 'deactivate')}
        onOpenChange={(open) => (!open && !saving ? closeDialog() : undefined)}
      >
        <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] sm:max-w-2xl p-0 flex flex-col">
          <DialogHeader>
            <DialogTitle>{dialogTitle}</DialogTitle>
          </DialogHeader>

          {dialog && (dialog.mode === 'create' || dialog.mode === 'edit') && (
            <form id="resource-form" onSubmit={submit} className="flex flex-col flex-1 overflow-hidden">
              <DialogBody className={isQuestionForm ? 'px-6 py-5 space-y-5' : 'px-6 py-5 space-y-4'}>
                {error && (
                  <p role="alert" className="rounded-[6px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-700">
                    {error}
                  </p>
                )}
                <fieldset
                  disabled={saving}
                  className={isQuestionForm ? 'grid grid-cols-1 gap-x-4 gap-y-5 md:grid-cols-2' : 'grid gap-4 md:grid-cols-2'}
                >
                  {fields.map(renderField)}
                </fieldset>
              </DialogBody>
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
            <div className="flex flex-col flex-1 overflow-hidden">
              <DialogBody className="px-6 py-5 space-y-5">
                <dl className="grid gap-4 sm:grid-cols-2">
                  {Object.entries(dialog.row).map(([field, value]) => (
                    <div key={field} className="rounded-[6px] border border-[#E5E7EB] bg-[#FDF3F0] px-3.5 py-2.5">
                      <dt className="text-xs font-medium uppercase tracking-wide text-[#64748B]">{labelFor(field)}</dt>
                      <dd className="mt-0.5 break-words text-[13px] text-[#102747]">{display(value)}</dd>
                    </div>
                  ))}
                </dl>
                {key === 'submissions' && (
                  <SubmissionReview key={String(dialog.row.id)} id={String(dialog.row.id)} canEvaluate={allowed('assessment:evaluate')} onSaved={refresh} embedded />
                )}
              </DialogBody>
              <DialogFooter>
                <Button variant="outline" onClick={closeDialog}>
                  Close
                </Button>
              </DialogFooter>
            </div>
          )}

          {dialog?.mode === 'deactivate' && dialog.row && (
            <div className="flex flex-col flex-1 overflow-hidden">
              <DialogBody className="px-6 py-5 space-y-4">
                {isQuestionForm ? (
                  <div className="space-y-2 text-[13px] text-[#102747]">
                    <p>
                      Archive <strong>Question #{String(dialog.row.sequence ?? '—')}</strong>? Its history is kept where it is required.
                    </p>
                    {readQuestionText(dialog.row) && (
                      <p className="line-clamp-2 rounded-[6px] border border-[#E5E7EB] bg-[#FDF3F0] px-3 py-2 text-[12.5px] text-[#475569]">
                        {readQuestionText(dialog.row)}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-[13px] text-[#102747]">
                    {resource.deleteStatus ? 'Drop' : 'Deactivate or archive'} <strong>{rowLabel(dialog.row)}</strong>? Its history is kept where it is required.
                  </p>
                )}
                {error && (
                  <p role="alert" className="rounded-[6px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-700">
                    {error}
                  </p>
                )}
              </DialogBody>
              <DialogFooter>
                <Button variant="outline" onClick={closeDialog} disabled={saving}>
                  Cancel
                </Button>
                <Button variant="destructive" onClick={confirmDeactivate} disabled={saving}>
                  {isQuestionForm ? 'Archive' : resource.deleteStatus ? 'Drop' : 'Deactivate'}
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={promptModal !== null} onOpenChange={(open) => { if (!open && !saving) setPromptModal(null); }}>
        <DialogContent className="max-w-[460px]">
          <DialogHeader>
            <DialogTitle>
              {promptModal?.kind === 'remark'
                ? 'Verification remark'
                : promptModal?.action === 'reject'
                  ? 'Reason for rejection'
                  : 'Approval remarks'}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={submitPromptModal} className="flex flex-col flex-1 overflow-hidden">
            <DialogBody>
              {error && (
                <p role="alert" className="rounded-[6px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-700">
                  {error}
                </p>
              )}
              <label className="block space-y-1.5">
                <span className="text-[13px] font-medium text-[#102747]">
                  {promptModal?.kind === 'remark'
                    ? 'Remark'
                    : promptModal?.action === 'reject'
                      ? 'Reason for rejection'
                      : 'Remarks (optional)'}
                </span>
                <input
                  type="text"
                  autoFocus
                  className={INPUT}
                  value={promptModal?.value ?? ''}
                  onChange={(e) => setPromptModal((prev) => (prev ? { ...prev, value: e.target.value } : null))}
                />
              </label>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setPromptModal(null)} disabled={saving}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Submit'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
