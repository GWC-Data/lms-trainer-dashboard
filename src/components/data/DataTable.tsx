"use client";
import * as React from "react";
import { ChevronLeft, ChevronRight, Inbox } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";

type Row = Record<string, unknown>;

export interface Column<T = Row> {
  key: string;
  header: string;
  cell?: (row: T) => React.ReactNode;
  align?: "left" | "right";
  className?: string;
}

export interface DataTableProps<T = Row> {
  caption: string;
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  loading?: boolean;
  error?: string;
  onRetry?: () => void;
  emptyTitle: string;
  emptyHint?: string;
  emptyIcon?: React.ComponentType<{ className?: string }>;
  /** Row actions as separate accessible controls. */
  actions?: (row: T) => React.ReactNode;
  page: number;
  totalPages: number;
  totalRecords: number;
  onPage: (page: number) => void;
  pageSize?: number;
  onPageSize?: (size: number) => void;
}

const SIZES = [10, 20, 50];

/** Reusable enterprise table: skeleton, empty and error states, backend pagination, scrolling on narrow screens. */
export function DataTable<T = Row>({ caption, columns, rows, rowKey, loading, error, onRetry, emptyTitle, emptyHint, emptyIcon: EmptyIcon = Inbox, actions, page, totalPages, totalRecords, onPage, pageSize, onPageSize }: DataTableProps<T>) {
  const colCount = columns.length + (actions ? 1 : 0);
  return (
    <div className="overflow-hidden rounded-2xl border border-[#F2DED2] bg-white shadow-[0_2px_10px_rgba(23,43,69,0.05)]">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-control" aria-busy={loading || undefined}>
          <caption className="sr-only">{caption}</caption>
          <thead className="bg-[#FFF7F2] text-th text-[#172B45]">
            <tr>
              {columns.map((column) => (
                <th key={column.key} scope="col" className={cn("whitespace-nowrap px-4 py-3", column.align === "right" && "text-right", column.className)}>{column.header}</th>
              ))}
              {actions && <th scope="col" className="px-4 py-3 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody>
            {loading
              ? Array.from({ length: 4 }, (_, index) => (
                  <tr key={index} className="border-t border-[#F1E4DC]/70">
                    {Array.from({ length: colCount }, (_, cell) => (
                      <td key={cell} className="px-4 py-3.5"><div className="h-3.5 w-3/4 animate-pulse rounded bg-[#FFF7F2]" /></td>
                    ))}
                  </tr>
                ))
              : rows.map((row) => (
                  <tr key={rowKey(row)} className="border-t border-[#F1E4DC]/70 transition-colors hover:bg-[#FFF7F2]/70">
                    {columns.map((column) => (
                      <td key={column.key} className={cn("h-[44px] px-4 py-2 align-middle text-[#1E293B]", column.align === "right" && "text-right tabular-nums", column.className)}>
                        {column.cell ? column.cell(row) : String((row as Row)[column.key] ?? "—")}
                      </td>
                    ))}
                    {actions && <td className="px-4 py-2 text-right"><div className="flex items-center justify-end gap-1.5">{actions(row)}</div></td>}
                  </tr>
                ))}
          </tbody>
        </table>
      </div>

      {!loading && error && (
        <div role="alert" className="flex flex-col items-center gap-3 border-t border-[#F1E4DC]/70 px-6 py-10 text-center">
          <p className="text-sm text-destructive">{error}</p>
          {onRetry && <Button variant="outline" size="sm" onClick={onRetry}>Try again</Button>}
        </div>
      )}
      {!loading && !error && rows.length === 0 && (
        <div className="flex flex-col items-center border-t border-[#F1E4DC]/70 px-6 py-12 text-center">
          <span className="mb-3.5 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#FFF1E8] text-[#EA580C]">
            <EmptyIcon className="h-8 w-8 stroke-[1.75]" aria-hidden="true" />
          </span>
          <p className="text-[16px] font-bold text-[#1E293B]">{emptyTitle}</p>
          {emptyHint && <p className="mt-1 max-w-md text-helper text-[#64748B]">{emptyHint}</p>}
        </div>
      )}

      {!error && (totalRecords > 0 || loading) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#F1E4DC]/70 px-4 py-3 text-helper text-[#64748B]">
          <span className="tabular-nums">{totalRecords} {totalRecords === 1 ? "record" : "records"} · Page {page} of {totalPages}</span>
          <div className="flex items-center gap-3">
            {onPageSize && pageSize && (
              <label className="flex items-center gap-2">
                Rows
                <select value={pageSize} onChange={(event) => onPageSize(Number(event.target.value))} className="h-8 rounded-lg border border-[#F1E4DC] bg-white px-2 text-xs text-[#1E293B] focus-visible:outline-none focus-visible:border-[#EA580C] focus-visible:ring-2 focus-visible:ring-[#EA580C]/15">
                  {SIZES.map((size) => <option key={size} value={size}>{size}</option>)}
                </select>
              </label>
            )}
            <div className="flex gap-1.5">
              <Button variant="outline" size="sm" onClick={() => onPage(page - 1)} disabled={page <= 1 || loading} aria-label="Previous page"><ChevronLeft className="mr-1 h-3.5 w-3.5" aria-hidden="true" />Previous</Button>
              <Button variant="outline" size="sm" onClick={() => onPage(page + 1)} disabled={page >= totalPages || loading} aria-label="Next page">Next<ChevronRight className="ml-1 h-3.5 w-3.5" aria-hidden="true" /></Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
