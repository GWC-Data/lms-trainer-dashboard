"use client";
import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import { Input } from "@/components/ui/Input";
import { DataTable, type Column } from "@/components/data/DataTable";
import { useListQuery } from "@/hooks/useListQuery";
import { useAppSelector } from "@/store/hooks";

type Row = Record<string, unknown>;

export interface ListFilter { key: string; label: string; options: { value: string; label: string }[]; allLabel: string }

/**
 * Standard list page: header, optional search (backend `search`, 2+ characters), optional select filters,
 * the shared DataTable with backend pagination, and a read-permission guard. Pages supply columns and copy only.
 */
export default function ListPage({ title, subtitle, permission, path, params, columns, caption, emptyTitle, emptyHint, emptyIcon, searchPlaceholder, filters, headerAction, actions, enabled = true, children }: {
  title: string; subtitle: string; permission: string; path: string; params?: Record<string, string | undefined>;
  columns: Column[]; caption?: string; emptyTitle: string; emptyHint: string; emptyIcon?: ComponentType<{ className?: string }>; searchPlaceholder?: string;
  filters?: ListFilter[]; headerAction?: ReactNode; actions?: (row: Row) => ReactNode; enabled?: boolean; children?: ReactNode;
}) {
  const permissions = useAppSelector((state) => state.auth.user?.permissions ?? []);
  const allowed = permissions.includes(permission);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [selected, setSelected] = useState<Record<string, string>>({});

  useEffect(() => {
    const id = setTimeout(() => { const next = search.trim(); setTerm(next.length >= 2 ? next : ""); setPage(1); }, 400);
    return () => clearTimeout(id);
  }, [search]);

  const list = useListQuery(path, { ...(params ?? {}), ...selected, search: searchPlaceholder ? term || undefined : undefined }, page, pageSize, allowed && enabled);
  const filtered = Boolean(term || Object.values(selected).some(Boolean));

  if (!allowed) return <div role="alert" className="rounded-xl border border-border bg-card p-6 text-sm">Your account does not have access to {title.toLowerCase()}.</div>;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-page-title">{title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
        </div>
        {headerAction}
      </header>

      {(searchPlaceholder || (filters && filters.some((f) => f.options.length > 0))) && (
        <div className="flex flex-wrap items-end gap-3">
          {searchPlaceholder && (
            <div className="min-w-56 flex-1 sm:max-w-xs">
              <label htmlFor="list-search" className="mb-1.5 block text-xs font-medium text-muted-foreground">Search</label>
              <Input id="list-search" type="search" placeholder={searchPlaceholder} value={search} onChange={(event) => setSearch(event.target.value)} />
            </div>
          )}
          {(filters ?? []).filter((f) => f.options.length > 0).map((filter) => (
            <div key={filter.key}>
              <label htmlFor={`f-${filter.key}`} className="mb-1.5 block text-xs font-medium text-muted-foreground">{filter.label}</label>
              <select id={`f-${filter.key}`} className="h-control min-w-44 rounded-xl border border-[#F1E4DC] bg-white px-3 text-control text-[#1E293B] focus-visible:outline-none focus-visible:border-[#EA580C] focus-visible:ring-2 focus-visible:ring-[#EA580C]/15" value={selected[filter.key] ?? ""} onChange={(event) => { setSelected((prev) => ({ ...prev, [filter.key]: event.target.value })); setPage(1); }}>
                <option value="">{filter.allLabel}</option>
                {filter.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </div>
          ))}
        </div>
      )}

      {children}

      <DataTable
        caption={caption ?? title}
        columns={columns}
        rows={list.rows}
        rowKey={(row) => String(row.id)}
        loading={list.loading}
        error={list.error}
        onRetry={list.reload}
        emptyTitle={filtered ? "Nothing matches these filters" : emptyTitle}
        emptyHint={filtered ? "Change or clear the filters." : emptyHint}
        emptyIcon={emptyIcon}
        page={page}
        totalPages={list.totalPages}
        totalRecords={list.totalRecords}
        onPage={setPage}
        pageSize={pageSize}
        onPageSize={(size) => { setPageSize(size); setPage(1); }}
        actions={actions}
      />
    </div>
  );
}
