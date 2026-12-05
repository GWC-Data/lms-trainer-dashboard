"use client";
import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import { DataTable, type Column } from "@/components/data/DataTable";
import { useListQuery } from "@/hooks/useListQuery";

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
}) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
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

  return (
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
      containerClassName={containerClassName}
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
  );
}
