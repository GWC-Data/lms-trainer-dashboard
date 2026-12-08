"use client";

import * as React from "react";
import {
  AllCommunityModule,
  ModuleRegistry,
  themeQuartz,
  type CellStyle,
  type ColDef,
  type ICellRendererParams,
} from "ag-grid-community";
import { AgGridReact } from "ag-grid-react";
import { ChevronLeft, ChevronRight, Inbox } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { DropdownSelect } from "@/components/ui/Select";
import { Skeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/utils";
import { OverflowTooltip } from "@/components/data/OverflowTooltip";
import { useElementWidth } from "@/hooks/useElementWidth";

ModuleRegistry.registerModules([AllCommunityModule]);

type AnyRow = Record<string, unknown>;

/**
 * Shared AG Grid Community theme following Trainer Portal visual tokens:
 * - Clean white canvas & #F6F7F9 header strip
 * - Inter/Geist sans typography, 12.5px header (600), 13.5px body (400)
 * - 42px header height, 14px horizontal cell padding, light neutral borders
 * - #DE896A reserved strictly for interactive accent states
 */
export const trainerGridTheme = themeQuartz.withParams({
  backgroundColor: "#FFFFFF",
  dataBackgroundColor: "#FFFFFF",
  wrapperBackgroundColor: "#FFFFFF",
  chromeBackgroundColor: "#F6F7F9",
  headerBackgroundColor: "#F6F7F9",
  headerTextColor: "#475569",
  headerFontSize: 12,
  headerFontWeight: 500,
  headerHeight: 38,
  rowHeight: 44,
  cellFontSize: 12.5,
  dataFontSize: 12.5,
  cellFontWeight: 400,
  cellTextColor: "#142B49",
  subtleTextColor: "#64748B",
  textColor: "#142B49",
  fontFamily: "var(--font-sans), system-ui, -apple-system, sans-serif",
  headerFontFamily: "var(--font-sans), system-ui, -apple-system, sans-serif",
  cellHorizontalPadding: 14,
  borderRadius: 6,
  wrapperBorderRadius: 0,
  borderColor: "#E5E7EB",
  wrapperBorder: false,
  headerRowBorder: { style: "solid", width: 1, color: "#E5E7EB" },
  rowBorder: { style: "solid", width: 1, color: "#F1F5F9" },
  columnBorder: false,
  headerColumnBorder: false,
  pinnedColumnBorder: { style: "solid", width: 1, color: "#E5E7EB" },
  rowHoverColor: "#FDF3F0",
  accentColor: "#DE896A",
  selectedRowBackgroundColor: "#FDF3F0",
});

export interface SharedGridColumn<T = AnyRow> {
  key: string;
  header: string;
  cell?: (row: T) => React.ReactNode;
  align?: "left" | "center" | "right";
  /** Optional header cell class (e.g. to align a header independently of the built-in right-align reversal). */
  headerClass?: string;
  className?: string;
  width?: number;
  minWidth?: number;
  maxWidth?: number;
  flex?: number;
  pinned?: "left" | "right";
  tooltipValue?: (row: T) => string | undefined;
}

export interface SharedDataGridProps<T = AnyRow> {
  caption: string;
  rows: T[];
  rowKey: (row: T) => string;
  /** Declarative column definitions (mapped cleanly to AG Grid ColDefs). */
  columns?: SharedGridColumn<T>[];
  /** Full AG Grid column definitions for screens needing custom cellRenderers. */
  columnDefs?: ColDef<T>[];
  /** Standard row height is 48px; use 56–60px for two-line content rows. */
  rowHeight?: number;
  headerHeight?: number;
  loading?: boolean;
  error?: string;
  onRetry?: () => void;
  emptyTitle: string;
  emptyHint?: string;
  emptyIcon?: React.ComponentType<{ className?: string }>;
  emptyAction?: React.ReactNode;
  emptyState?: React.ReactNode;
  toolbar?: React.ReactNode;
  /** Optional right-aligned row action controls. */
  actions?: (row: T) => React.ReactNode;
  actionsWidth?: number;
  actionsMinWidth?: number;
  actionsMaxWidth?: number;
  /** Optional override for the Actions header cell class. */
  actionsHeaderClass?: string;
  /** Keep the Actions column fixed at the right edge while the rest scrolls horizontally. */
  actionsPinned?: boolean;
  /** Server-side pagination metadata & handlers. */
  page: number;
  totalPages: number;
  totalRecords: number;
  onPage: (page: number) => void;
  pageSize?: number;
  onPageSize?: (size: number) => void;
  containerClassName?: string;
  footerClassName?: string;
  /** Optional row click handler (ignored when clicking links or buttons inside a cell). */
  /** Whole-row click or Enter on a focused cell. The event lets callers honour Ctrl/Cmd+click and the clicked column. */
  onRowClick?: (row: T, event?: MouseEvent | KeyboardEvent) => void;
}

const PAGE_SIZES = [10, 20, 50];

const BASE_CELL_STYLE: CellStyle = {
  display: "flex",
  alignItems: "center",
  overflow: "hidden",
  lineHeight: "1.4",
};

function buildColDefFromColumn<T>(col: SharedGridColumn<T>): ColDef<T> {
  const isRight = col.align === "right";
  return {
    colId: col.key,
    field: col.key as never,
    headerName: col.header,
    // Long dynamic headers (assessment names) stay readable through the header tooltip.
    headerTooltip: col.header,
    ...(col.pinned ? { pinned: col.pinned } : {}),
    minWidth: col.minWidth ?? (isRight ? 96 : 130),
    ...(col.width !== undefined ? { width: col.width } : {}),
    ...(col.maxWidth !== undefined ? { maxWidth: col.maxWidth } : {}),
    flex: col.width !== undefined ? undefined : (col.flex ?? (isRight ? 0.7 : 1)),
    headerClass: col.headerClass ?? (isRight ? "ag-right-aligned-header" : undefined),
    cellClass: cn(
      "text-[13px] font-normal text-[#142B49]",
      isRight && "text-right tabular-nums",
      col.className
    ),
    cellStyle: {
      ...BASE_CELL_STYLE,
      justifyContent: isRight ? "flex-end" : col.align === "center" ? "center" : "flex-start",
    },
    cellRenderer: col.cell
      ? (params: ICellRendererParams<T>) => {
          if (!params.data) return null;
          return (
            <OverflowTooltip
              text={col.tooltipValue?.(params.data)}
              className={cn(
                "flex w-full min-w-0 items-center leading-normal",
                isRight && "justify-end",
                col.align === "center" && "justify-center"
              )}
            >
              {col.cell!(params.data)}
            </OverflowTooltip>
          );
        }
      : (params: ICellRendererParams<T>) => {
          const val = params.data ? (params.data as AnyRow)[col.key] : undefined;
          const text = val == null || val === "" ? "—" : String(val);
          return (
            <OverflowTooltip text={text !== "—" ? text : undefined} className="w-full min-w-0">
              <span className="block w-full truncate">{text}</span>
            </OverflowTooltip>
          );
        },
  };
}

/**
 * Shared AG Grid Community wrapper for Trainer Portal listing tables.
 * Preserves server-side pagination, SSR hydration safety, consistent typography,
 * neutral #F6F7F9 headers, and accessible error/empty states.
 */
export function SharedDataGrid<T = AnyRow>({
  caption,
  rows,
  rowKey,
  columns,
  columnDefs,
  rowHeight = 46,
  headerHeight = 40,
  loading = false,
  error,
  onRetry,
  emptyTitle,
  emptyHint,
  emptyIcon: EmptyIcon = Inbox,
  emptyAction,
  emptyState,
  toolbar,
  actions,
  actionsWidth,
  actionsMinWidth = 110,
  actionsMaxWidth,
  actionsHeaderClass,
  actionsPinned = false,
  page,
  totalPages,
  totalRecords,
  onPage,
  pageSize,
  onPageSize,
  containerClassName,
  footerClassName,
  onRowClick,
}: SharedDataGridProps<T>) {
  const [mounted, setMounted] = React.useState(false);
  const [sectionRef, sectionWidth] = useElementWidth<HTMLElement>();
  React.useEffect(() => {
    setMounted(true);
  }, []);
  // On narrow containers frozen columns would take most of the width: keep only the last frozen-left column
  // (the trainee name) pinned, capped in width, and let the rest scroll with the data.
  const narrow = sectionWidth > 0 && sectionWidth < 640;

  const resolvedColumns = React.useMemo<ColDef<T>[]>(() => {
    let base: ColDef<T>[] = columnDefs
      ? columnDefs
      : (columns ?? []).map((col) => buildColDefFromColumn(col));

    if (narrow) {
      const pinnedLeft = base.filter((c) => c.pinned === "left");
      if (pinnedLeft.length > 1) {
        const keep = pinnedLeft[pinnedLeft.length - 1];
        base = base.map((c) => {
          if (c.pinned !== "left") return c;
          if (c === keep) return { ...c, ...(c.width ? { width: Math.min(c.width, 150) } : {}) };
          return { ...c, pinned: null, ...(c.flex === undefined && c.width !== undefined ? { width: Math.min(c.width, 120) } : {}) };
        });
      }
    }

    if (!actions) return base;

    const actionsCol: ColDef<T> = {
      colId: "__actions",
      headerName: "Actions",
      sortable: false,
      filter: false,
      resizable: false,
      suppressMovable: true,
      suppressHeaderMenuButton: true,
      headerClass: actionsHeaderClass ?? "ag-right-aligned-header",
      minWidth: actionsMinWidth,
      ...(actionsWidth !== undefined ? { width: actionsWidth } : {}),
      ...(actionsMaxWidth !== undefined ? { maxWidth: actionsMaxWidth } : {}),
      flex: actionsWidth !== undefined ? undefined : 0,
      ...(actionsPinned ? { pinned: "right" as const } : {}),
      cellStyle: {
        ...BASE_CELL_STYLE,
        justifyContent: "flex-end",
      },
      cellRenderer: (params: ICellRendererParams<T>) => {
        if (!params.data) return null;
        return (
          <div className="flex w-full items-center justify-end gap-2 whitespace-nowrap leading-normal">
            {actions(params.data)}
          </div>
        );
      },
    };

    return [...base, actionsCol];
  }, [columnDefs, columns, actions, actionsMinWidth, actionsWidth, actionsMaxWidth, actionsHeaderClass, actionsPinned, narrow]);

  const defaultColDef = React.useMemo<ColDef<T>>(
    () => ({
      sortable: false,
      filter: false,
      resizable: false,
      suppressMovable: true,
      suppressHeaderMenuButton: true,
      cellStyle: BASE_CELL_STYLE,
    }),
    []
  );

  const skeletonCount = Math.max(1, resolvedColumns.length);
  const showSkeleton = !mounted || loading;

  return (
    <section
      ref={sectionRef}
      aria-label={caption}
      className={cn(
        "ag-trainer-grid w-full min-w-0 overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white",
        containerClassName
      )}
    >
      {toolbar && (
        <div className="border-b border-[#E5E7EB] bg-white px-4 py-2.5">
          {toolbar}
        </div>
      )}
      {showSkeleton ? (
        <div className="scrollbar-hide w-full overflow-x-auto" aria-busy="true">
          <div className="min-w-[560px]">
            <div
              className="grid border-b border-[#E5E7EB] bg-[#F6F7F9] px-3.5"
              style={{
                height: `${headerHeight}px`,
                gridTemplateColumns: `repeat(${skeletonCount}, minmax(0, 1fr))`,
              }}
            >
              {resolvedColumns.map((col, idx) => (
                <div
                  key={col.colId ?? String(idx)}
                  className={cn(
                    "flex items-center text-[13px] font-medium text-[#475569] truncate",
                    col.headerClass === "ag-right-aligned-header" && "justify-end"
                  )}
                >
                  {col.headerName}
                </div>
              ))}
            </div>
            {Array.from({ length: 4 }, (_, rIdx) => (
              <div
                key={rIdx}
                className="grid items-center border-b border-[#F1F5F9] last:border-b-0 px-3.5"
                style={{
                  height: `${rowHeight}px`,
                  gridTemplateColumns: `repeat(${skeletonCount}, minmax(0, 1fr))`,
                }}
              >
                {resolvedColumns.map((col, cIdx) => (
                  <div
                    key={col.colId ?? String(cIdx)}
                    className={cn(
                      "flex items-center pr-3",
                      col.headerClass === "ag-right-aligned-header" && "justify-end pr-0"
                    )}
                  >
                    <Skeleton className="h-3.5 w-3/4 max-w-[140px]" />
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      ) : error ? (
        <div role="alert" className="flex flex-col items-center gap-3 px-6 py-10 text-center">
          <p className="text-sm text-destructive">{error}</p>
          {onRetry && (
            <Button variant="outline" size="sm" onClick={onRetry}>
              Try again
            </Button>
          )}
        </div>
      ) : rows.length === 0 ? (
        emptyState ? (
          emptyState
        ) : (
          <div className="flex flex-col items-center px-6 py-12 text-center">
            <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-[8px] bg-[#FDF3F0] text-[#DE896A] ring-1 ring-[#DE896A]/15">
              <EmptyIcon className="h-6 w-6 stroke-[1.75]" aria-hidden="true" />
            </span>
            <p className="text-[15px] font-medium text-[#102747]">{emptyTitle}</p>
            {emptyHint && (
              <p className="mt-1 max-w-md text-[12px] text-[#64748B]">{emptyHint}</p>
            )}
            {emptyAction && <div className="mt-4">{emptyAction}</div>}
          </div>
        )
      ) : (
        <div className="w-full min-w-0">
          <AgGridReact<T>
            theme={trainerGridTheme}
            rowData={rows}
            columnDefs={resolvedColumns}
            defaultColDef={defaultColDef}
            getRowId={(params) => rowKey(params.data)}
            domLayout="autoHeight"
            headerHeight={headerHeight}
            rowHeight={rowHeight}
            rowClass={onRowClick ? "cursor-pointer" : undefined}
            onRowClicked={
              onRowClick
                ? (event) => {
                    if (!event.data) return;
                    const target = event.event?.target;
                    if (target instanceof Element && target.closest("a, button, input, select, textarea")) {
                      return;
                    }
                    // A drag that selected text is not a click on the row.
                    const selection = typeof window !== "undefined" ? window.getSelection() : null;
                    if (selection && !selection.isCollapsed && selection.toString().trim() !== "") return;
                    onRowClick(event.data, event.event as MouseEvent | undefined);
                  }
                : undefined
            }
            onCellKeyDown={
              onRowClick
                ? (event) => {
                    const key = event.event as KeyboardEvent | undefined;
                    if (!event.data || key?.key !== "Enter") return;
                    const target = key.target;
                    if (target instanceof Element && target.closest("a, button, input, select, textarea")) return;
                    onRowClick(event.data, key);
                  }
                : undefined
            }
            // With a row action the cells take keyboard focus (Tab into the grid, arrows, Enter opens the row).
            suppressCellFocus={!onRowClick}
            suppressDragLeaveHidesColumns
            pagination={false}
            animateRows={false}
          />
        </div>
      )}

      {!error && (totalRecords > 0 || loading) && (
        <div
          className={cn(
            "flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-[#E5E7EB] bg-white px-3 py-2 text-[12.5px] text-[#64748B] sm:px-4",
            footerClassName
          )}
        >
          <span className="tabular-nums">
            {totalRecords} {totalRecords === 1 ? "record" : "records"} · Page {page} of{" "}
            {Math.max(1, totalPages)}
          </span>
          <div className="flex items-center gap-3">
            {onPageSize && pageSize && (
              <label className="flex items-center gap-2">
                <span>Rows</span>
                <DropdownSelect
                  aria-label="Rows per page"
                  value={String(pageSize)}
                  onValueChange={(val) => onPageSize(Number(val))}
                  options={PAGE_SIZES.map((size) => ({ value: String(size), label: String(size) }))}
                  className="h-9 w-[76px] rounded-[6px] border-[#E5E7EB] px-2.5 text-[13px] max-sm:min-h-11"
                />
              </label>
            )}
            <div className="flex gap-1.5">
              <Button
                variant="outline"
                size="sm"
                className="h-9 rounded-[6px] px-3 text-[13px] transition-colors duration-150 max-sm:min-h-11 motion-reduce:transition-none"
                onClick={() => onPage(page - 1)}
                disabled={page <= 1 || loading}
                aria-label="Previous page"
              >
                <ChevronLeft className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-9 rounded-[6px] px-3 text-[13px] transition-colors duration-150 max-sm:min-h-11 motion-reduce:transition-none"
                onClick={() => onPage(page + 1)}
                disabled={page >= totalPages || loading}
                aria-label="Next page"
              >
                Next
                <ChevronRight className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
