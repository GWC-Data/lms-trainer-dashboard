"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import { DataTable, type Column } from "@/components/data/DataTable";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { useElementWidth } from "@/hooks/useElementWidth";
import { useListQuery } from "@/hooks/useListQuery";
import { cn } from "@/lib/utils";

type Row = Record<string, unknown>;

const BADGE_KEYS = new Set(["status", "evaluationStatus"]);

/**
 * Narrow-width presentation of the same rows and columns: the first column is the record title, status-like columns
 * sit beside it as a badge and every other column appears as a label/value pair. Data, paging and cells are the
 * table's own, so nothing is dropped or fetched twice.
 */
function CompactRecords({
  columns,
  rows,
  loading,
  error,
  onRetry,
  emptyState,
  emptyTitle,
  emptyHint,
  actions,
  page,
  totalPages,
  totalRecords,
  onPage,
  caption,
  onRowClick,
}: {
  columns: Column[];
  rows: Row[];
  loading: boolean;
  error?: string;
  onRetry: () => void;
  emptyState?: ReactNode;
  emptyTitle: string;
  emptyHint: string;
  actions?: (row: Row) => ReactNode;
  page: number;
  totalPages: number;
  totalRecords: number;
  onPage: (page: number) => void;
  caption: string;
  onRowClick?: (row: Row) => void;
}) {
  const [titleCol, ...rest] = columns;
  const badgeCols = rest.filter((c) => BADGE_KEYS.has(c.key));
  const metaCols = rest.filter((c) => !BADGE_KEYS.has(c.key));
  const render = (col: Column, row: Row) =>
    col.cell ? col.cell(row) : String(row[col.key] ?? "").trim() || "—";

  if (error) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3 p-4">
        <p className="text-[13px] text-destructive">{error}</p>
        <Button variant="outline" onClick={onRetry} className="min-h-11 px-4">
          Try again
        </Button>
      </div>
    );
  }

  if (loading && rows.length === 0) {
    return (
      <div role="status" aria-label={`Loading ${caption}`} className="divide-y divide-[#F1F5F9]">
        {[0, 1, 2].map((i) => (
          <div key={i} className="space-y-2 px-4 py-3.5">
            <Skeleton className="h-4 w-3/5 rounded-[6px]" />
            <Skeleton className="h-3.5 w-4/5 rounded-[6px]" />
          </div>
        ))}
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      emptyState ?? (
        <div className="px-4 py-6 text-center">
          <p className="text-[14px] font-semibold text-[#0F172A]">{emptyTitle}</p>
          <p className="mt-1 text-[13px] text-[#64748B]">{emptyHint}</p>
        </div>
      )
    );
  }

  return (
    <div>
      <ul
        aria-label={caption}
        className={cn(
          "divide-y divide-[#F1F5F9] transition-opacity duration-150 motion-reduce:transition-none",
          loading && "opacity-60"
        )}
      >
        {rows.map((row) => (
          <li
            key={String(row.id)}
            onClick={
              onRowClick
                ? (event) => {
                    if ((event.target as Element).closest("a, button, input, select, textarea")) return;
                    onRowClick(row);
                  }
                : undefined
            }
            className={cn(
              "min-w-0 px-4 py-3 [&_.truncate]:!overflow-visible [&_.truncate]:!whitespace-normal [&_.truncate]:![text-overflow:clip] [&_.truncate]:break-words",
              onRowClick && "cursor-pointer hover:bg-[#FDF8F6]/70"
            )}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1 text-[14px] font-medium leading-5 text-[#0F172A] [overflow-wrap:anywhere] [&_a]:min-h-[44px] [&_a]:items-center">
                {titleCol ? render(titleCol, row) : null}
              </div>
              {badgeCols.length > 0 && (
                <div className="flex shrink-0 flex-col items-end gap-1 pt-0.5">
                  {badgeCols.map((c) => (
                    <span key={c.key}>{render(c, row)}</span>
                  ))}
                </div>
              )}
            </div>
            {metaCols.length > 0 && (
              <dl className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-2">
                {metaCols.map((c) => (
                  <div key={c.key} className="min-w-0">
                    <dt className="text-[12px] leading-4 text-[#64748B]">{c.header}</dt>
                    <dd className="mt-0.5 break-words text-[13px] leading-5 text-[#0F172A] [overflow-wrap:anywhere]">
                      {render(c, row)}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
            {actions && <div className="mt-2 flex justify-end gap-2">{actions(row)}</div>}
          </li>
        ))}
      </ul>

      <div className="flex items-center justify-between gap-2 border-t border-[#E5E7EB] bg-[#F8FAFC] px-3 py-2">
        <Button
          variant="outline"
          onClick={() => onPage(page - 1)}
          disabled={page <= 1 || loading}
          className="min-h-11 min-w-[88px] bg-white px-3"
        >
          Previous
        </Button>
        <p className="text-center text-[12px] leading-4 tabular-nums text-[#64748B]" aria-live="polite">
          Page {page} of {Math.max(totalPages, 1)}
          <span className="block">{totalRecords} records</span>
        </p>
        <Button
          variant="outline"
          onClick={() => onPage(page + 1)}
          disabled={page >= totalPages || loading}
          className="min-h-11 min-w-[88px] bg-white px-3"
        >
          Next
        </Button>
      </div>
    </div>
  );
}

/** Paged list of records related to a course, batch, or trainee. */
export default function RelatedList({
  path,
  params,
  columns,
  emptyTitle,
  emptyHint,
  emptyIcon,
  emptyState,
  toolbar,
  actions,
  actionsWidth,
  actionsMinWidth,
  actionsHeaderClass,
  label,
  rowHeight = 48,
  containerClassName,
  footerClassName = "py-1.5 min-h-[44px]",
  onTotalRecordsChange,
  compactBelow,
  rowHref,
}: {
  path: string;
  params?: Record<string, string | number | undefined>;
  columns: Column[];
  emptyTitle: string;
  emptyHint: string;
  emptyIcon?: ComponentType<{ className?: string }>;
  emptyState?: ReactNode;
  toolbar?: ReactNode;
  actions?: (row: Record<string, unknown>) => ReactNode;
  actionsWidth?: number;
  actionsMinWidth?: number;
  actionsHeaderClass?: string;
  label: string;
  rowHeight?: number;
  containerClassName?: string;
  footerClassName?: string;
  onTotalRecordsChange?: (total: number) => void;
  /** Opt-in: below this container width (px) show compact record rows instead of the grid. */
  compactBelow?: number;
  /** Makes every row open this URL when clicked (the name cell should also be a real link, see `linkCol`). */
  rowHref?: (row: Record<string, unknown>) => string | undefined;
}) {
  const router = useRouter();
  const onRowClick = rowHref
    ? (row: Record<string, unknown>) => {
        const href = rowHref(row);
        if (href) router.push(href);
      }
    : undefined;
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const paramsKey = JSON.stringify(params ?? {});

  useEffect(() => {
    setPage(1);
  }, [paramsKey]);

  const list = useListQuery(path, params ?? {}, page, pageSize);

  useEffect(() => {
    if (onTotalRecordsChange && !list.loading && !list.error) {
      onTotalRecordsChange(list.totalRecords);
    }
  }, [onTotalRecordsChange, list.loading, list.error, list.totalRecords]);

  const compact = compactBelow !== undefined && width > 0 && width < compactBelow;

  return (
    <div ref={wrapRef} className="w-full min-w-0">
      {compact ? (
        <CompactRecords
          caption={label}
          columns={columns}
          rows={list.rows}
          loading={list.loading}
          error={list.error}
          onRetry={list.reload}
          emptyState={emptyState}
          emptyTitle={emptyTitle}
          emptyHint={emptyHint}
          actions={actions}
          onRowClick={onRowClick}
          page={page}
          totalPages={list.totalPages}
          totalRecords={list.totalRecords}
          onPage={setPage}
        />
      ) : (
        <DataTable
          caption={label}
          columns={columns}
          rows={list.rows}
          rowKey={(row) => String(row.id)}
          rowHeight={rowHeight}
          toolbar={toolbar}
          actions={actions}
          actionsWidth={actionsWidth}
          actionsMinWidth={actionsMinWidth}
          actionsHeaderClass={actionsHeaderClass}
          onRowClick={onRowClick}
          containerClassName={cn(onRowClick && "[&_.ag-row:hover]:!bg-[#FDF8F6]/70", containerClassName)}
          footerClassName={footerClassName}
          loading={list.loading}
          error={list.error}
          onRetry={list.reload}
          emptyTitle={emptyTitle}
          emptyHint={emptyHint}
          emptyIcon={emptyIcon}
          emptyState={emptyState}
          page={page}
          totalPages={list.totalPages}
          totalRecords={list.totalRecords}
          onPage={setPage}
          pageSize={pageSize}
          onPageSize={(size) => {
            setPageSize(size);
            setPage(1);
          }}
        />
      )}
    </div>
  );
}
