"use client";

import * as React from "react";
import { SharedDataGrid, type SharedGridColumn } from "@/components/data/SharedDataGrid";

type Row = Record<string, unknown>;

export interface Column<T = Row> {
  key: string;
  header: string;
  cell?: (row: T) => React.ReactNode;
  align?: "left" | "center" | "right";
  headerClass?: string;
  className?: string;
  width?: number;
  minWidth?: number;
  maxWidth?: number;
  flex?: number;
  pinned?: "left" | "right";
  tooltipValue?: (row: T) => string | undefined;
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
  emptyAction?: React.ReactNode;
  emptyState?: React.ReactNode;
  toolbar?: React.ReactNode;
  /** Row actions as separate accessible controls. */
  actions?: (row: T) => React.ReactNode;
  actionsWidth?: number;
  actionsMinWidth?: number;
  actionsMaxWidth?: number;
  actionsHeaderClass?: string;
  actionsPinned?: boolean;
  rowHeight?: number;
  page: number;
  totalPages: number;
  totalRecords: number;
  onPage: (page: number) => void;
  pageSize?: number;
  onPageSize?: (size: number) => void;
  containerClassName?: string;
  theadClassName?: string;
  thClassName?: string;
  rowClassName?: string;
  footerClassName?: string;
  /** Whole-row click (links, buttons and inputs inside the row keep their own behaviour). */
  onRowClick?: (row: T, event?: MouseEvent | KeyboardEvent) => void;
}

const COMPACT_KEYS = new Set(["status", "type", "sequence", "attemptNumber", "marked", "present", "questions", "marks", "submissions", "percentage", "attendancePct", "overallProgressPct", "scorePct"]);
const WIDE_KEYS = new Set(["name", "title", "trainee", "traineeName", "assessmentTitle", "topic", "courseName", "batchName", "description"]);

function withColumnDefaults<T>(col: Column<T>): SharedGridColumn<T> {
  const isRight = col.align === "right";
  const isCompact = isRight || COMPACT_KEYS.has(col.key);
  const isWide = WIDE_KEYS.has(col.key);

  if (col.width !== undefined) {
    return col;
  }

  return {
    ...col,
    minWidth: col.minWidth ?? (isCompact ? 96 : isWide ? 170 : 125),
    maxWidth: col.maxWidth ?? (col.key === "status" || col.key === "type" ? 140 : isRight ? 135 : undefined),
    flex: col.flex ?? (isCompact ? 0.65 : isWide ? 1.4 : 1),
  };
}

/**
 * Reusable Trainer data table backed by SharedDataGrid (AG Grid Community).
 * Preserves server-side pagination, loading/empty/error states, and row action handlers.
 */
export function DataTable<T = Row>({
  caption,
  columns,
  rows,
  rowKey,
  loading,
  error,
  onRetry,
  emptyTitle,
  emptyHint,
  emptyIcon,
  emptyAction,
  emptyState,
  toolbar,
  actions,
  actionsWidth,
  actionsMinWidth,
  actionsMaxWidth,
  actionsHeaderClass,
  actionsPinned,
  rowHeight = 48,
  page,
  totalPages,
  totalRecords,
  onPage,
  pageSize,
  onPageSize,
  containerClassName,
  footerClassName,
  onRowClick,
}: DataTableProps<T>) {
  const gridColumns = React.useMemo(
    () => columns.map((col) => withColumnDefaults(col)),
    [columns]
  );

  return (
    <SharedDataGrid<T>
      caption={caption}
      columns={gridColumns}
      rows={rows}
      rowKey={rowKey}
      rowHeight={rowHeight}
      loading={loading}
      error={error}
      onRetry={onRetry}
      emptyTitle={emptyTitle}
      emptyHint={emptyHint}
      emptyIcon={emptyIcon}
      emptyAction={emptyAction}
      emptyState={emptyState}
      toolbar={toolbar}
      actions={actions}
      actionsWidth={actionsWidth}
      actionsMinWidth={actionsMinWidth}
      actionsMaxWidth={actionsMaxWidth}
      actionsHeaderClass={actionsHeaderClass}
      actionsPinned={actionsPinned}
      page={page}
      totalPages={totalPages}
      totalRecords={totalRecords}
      onPage={onPage}
      pageSize={pageSize}
      onPageSize={onPageSize}
      containerClassName={containerClassName}
      footerClassName={footerClassName}
      onRowClick={onRowClick}
    />
  );
}
