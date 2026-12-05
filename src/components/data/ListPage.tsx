"use client";
import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import { Input } from "@/components/ui/Input";
import { DropdownSelect } from "@/components/ui/Select";
import { PageHeader } from "@/components/layouts/PageHeader";
import { DataTable, type Column } from "@/components/data/DataTable";
import { useListQuery } from "@/hooks/useListQuery";
import { useAppSelector } from "@/store/hooks";

type Row = Record<string, unknown>;

export interface ListFilter { key: string; label: string; options: { value: string; label: string }[]; allLabel: string }

/**
 * Standard list page: header, optional search (backend `search`, 2+ characters), optional select filters,
 * the shared DataTable with backend pagination, and a read-permission guard. Pages supply columns and copy only.
 */
export default function ListPage({ title, subtitle, permission, path, params, columns, caption, emptyTitle, emptyHint, emptyIcon, searchPlaceholder, filters, headerAction, actions, actionsWidth, rowHeight, enabled = true, children }: {
  title: string; subtitle: string; permission: string; path: string; params?: Record<string, string | undefined>;
  columns: Column[]; caption?: string; emptyTitle: string; emptyHint: string; emptyIcon?: ComponentType<{ className?: string }>; searchPlaceholder?: string;
  filters?: ListFilter[]; headerAction?: ReactNode; actions?: (row: Row) => ReactNode; actionsWidth?: number; rowHeight?: number; enabled?: boolean; children?: ReactNode;
}) {
  const permissions = useAppSelector((state) => state.auth.user?.permissions ?? []);
  const allowed = permissions.includes(permission);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [selected, setSelected] = useState<Record<string, string>>({});

  useEffect(() => {
    const next = search.trim();
    const resolved = next.length >= 2 ? next : "";
    if (resolved === term) return;
    const id = setTimeout(() => { setTerm(resolved); setPage(1); }, 400);
    return () => clearTimeout(id);
  }, [search, term]);

  const list = useListQuery(path, { ...(params ?? {}), ...selected, search: searchPlaceholder ? term || undefined : undefined }, page, pageSize, allowed && enabled);
  const filtered = Boolean(term || Object.values(selected).some(Boolean));

  if (!allowed) return <div role="alert" className="rounded-[8px] border border-[#E5E7EB] bg-white p-6 text-sm text-[#102747]">Your account does not have access to {title.toLowerCase()}.</div>;

  return (
    <div className="space-y-5">
      <PageHeader title={title} subtitle={subtitle} action={headerAction} />

      {(searchPlaceholder || (filters && filters.some((f) => f.options.length > 0))) && (
        <div className="flex flex-wrap items-end gap-3">
          {searchPlaceholder && (
            <div className="min-w-56 flex-1 sm:max-w-xs">
              <label htmlFor="list-search" className="mb-1.5 block text-[13px] font-medium text-[#64748B]">Search</label>
              <Input id="list-search" type="search" placeholder={searchPlaceholder} value={search} onChange={(event) => setSearch(event.target.value)} />
            </div>
          )}
          {(filters ?? []).filter((f) => f.options.length > 0).map((filter) => (
            <div key={filter.key} className="min-w-44">
              <label htmlFor={`f-${filter.key}`} className="mb-1.5 block text-[13px] font-medium text-[#64748B]">{filter.label}</label>
              <DropdownSelect
                id={`f-${filter.key}`}
                value={selected[filter.key] ?? ""}
                onValueChange={(val) => { setSelected((prev) => ({ ...prev, [filter.key]: val })); setPage(1); }}
                placeholder={filter.allLabel}
                options={[
                  { value: "", label: filter.allLabel },
                  ...filter.options,
                ]}
              />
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
        rowHeight={rowHeight}
        actionsWidth={actionsWidth}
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
