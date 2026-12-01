"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AgGridReact } from "ag-grid-react";
import type { ColDef, ColGroupDef, ICellRendererParams, IHeaderGroupParams, IHeaderParams } from "ag-grid-community";
import { Info, RefreshCw, SearchX, Users } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { DropdownSelect } from "@/components/ui/Select";
import { Skeleton } from "@/components/ui/Skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
// Importing the shared grid module also registers the AG Grid Community modules (once, app-wide).
import { trainerGridTheme } from "@/components/data/SharedDataGrid";
import { formatDateOnly } from "@/lib/dateOnly";
import { cn } from "@/lib/utils";
import type { AttendanceMatrix, MatrixCode } from "@/services/api/attendanceMatrixApi";

/**
 * Trainee-wise attendance register on AG Grid Community (a dedicated grid: the shared one is left untouched).
 *
 *   left pinned    Registration no. + Trainee name (one combined identity column on small screens)
 *   centre         one column per displayed date; dates with several sessions become a header group with one
 *                  sub-column per session. Only this section scrolls horizontally.
 *   right pinned   Attendance %
 *
 * Preview rule (display only): 1-10 selected days show every date; more than 10 show the latest 5. Every figure
 * (Attendance %, KPIs, Excel) still comes from the complete selected range, because the server computes it that way
 * and the percentage here is the server's number, never recomputed from the visible columns.
 */

/** Status code -> meaning (tooltip and accessible name) and colours. */
export const MATRIX_STATUS: Record<MatrixCode, { label: string; short: string; className: string }> = {
  P: { label: "Present", short: "Present", className: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  A: { label: "Absent", short: "Absent", className: "border-red-200 bg-red-50 text-red-700" },
  L: { label: "Late (counts as attended)", short: "Late", className: "border-amber-200 bg-amber-50 text-amber-800" },
  E: { label: "Excused (not counted in the percentage)", short: "Excused", className: "border-sky-200 bg-sky-50 text-sky-700" },
  "—": { label: "No class session on this date", short: "No session", className: "border-transparent bg-transparent text-[#94A3B8]" },
  NM: { label: "Session held, attendance not marked", short: "Not marked", className: "border-[#E2E8F0] bg-[#F1F5F9] text-[#475569]" },
  NE: { label: "Not enrolled or not eligible for this session", short: "Not enrolled", className: "border-transparent bg-[#F8FAFC] text-[#94A3B8]" },
  UK: { label: "Unknown: eligibility cannot be established from the enrolment record", short: "Unknown", className: "border-violet-200 bg-violet-50 text-violet-700" },
};

const LEGEND_ORDER: MatrixCode[] = ["P", "A", "L", "E", "—", "NM", "NE", "UK"];
const PAGE_SIZES = [10, 20, 50];

/** Inclusive calendar-day thresholds for the on-screen preview. */
export const PREVIEW_FULL_MAX_DAYS = 10;
export const PREVIEW_LATEST_DAYS = 5;

const ROW_H = 46;
const HEADER_H = 48;
const GROUP_H = 30;
const SUB_H = 40;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const dayLabel = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return { short: `${String(d).padStart(2, "0")} ${MONTHS[m - 1]}`, weekday: WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()] };
};
const hm = (v: string | null) => (v ? v.slice(0, 5) : "");
const pctText = (p: number | null) => (p === null ? "N/A" : `${Number.isInteger(p) ? p : p.toFixed(2)}%`);

interface GridRow {
  id: string;
  registrationNumber: string;
  name: string;
  percentage: number | null;
  totals: AttendanceMatrix["rows"][number]["totals"];
  cells: MatrixCode[];
}

const CELL_BASE = { display: "flex", alignItems: "center", overflow: "hidden" } as const;

// ---------------------------------------------------------------------------
// Renderers (module scope, so AG Grid keeps stable component identities)
// ---------------------------------------------------------------------------

function StatusCell(params: ICellRendererParams<GridRow> & { index: number; when: string }) {
  const code = params.data?.cells[params.index];
  if (!code) return null;
  const meta = MATRIX_STATUS[code];
  const label = `${meta.label}: ${params.when}`;
  if (code === "—") {
    return (
      <span role="img" aria-label={label} title={label} className="mx-auto text-[13px] text-[#94A3B8]">
        —
      </span>
    );
  }
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={cn(
        "mx-auto inline-flex h-[26px] min-w-[26px] items-center justify-center rounded-[6px] border px-1 text-[11px] font-semibold",
        meta.className
      )}
    >
      {code}
    </span>
  );
}

const RegistrationCell = (p: ICellRendererParams<GridRow>) => (
  <span className="block truncate text-[12px] font-normal tabular-nums text-[#475569]" title={p.data?.registrationNumber}>
    {p.data?.registrationNumber}
  </span>
);

const NameCell = (p: ICellRendererParams<GridRow>) => (
  <span className="block truncate text-[13px] font-medium text-[#142B49]" title={p.data?.name}>
    {p.data?.name}
  </span>
);

const IdentityCell = (p: ICellRendererParams<GridRow>) => (
  <div className="min-w-0 leading-tight" title={`${p.data?.name} (${p.data?.registrationNumber})`}>
    <p className="truncate text-[13px] font-medium text-[#142B49]">{p.data?.name}</p>
    <p className="mt-0.5 truncate text-[11.5px] tabular-nums text-[#64748B]">{p.data?.registrationNumber}</p>
  </div>
);

const PercentCell = (p: ICellRendererParams<GridRow>) => {
  const t = p.data?.totals;
  return (
    <span
      className={cn("text-[13px] font-semibold tabular-nums", p.data?.percentage == null ? "text-[#94A3B8]" : "text-[#142B49]")}
      title={t ? `Present ${t.present} · Absent ${t.absent} · Late ${t.late} · Excused ${t.excused}` : undefined}
    >
      {pctText(p.data?.percentage ?? null)}
    </span>
  );
};

function DateLabel({ date }: { date: string }) {
  const { short, weekday } = dayLabel(date);
  return (
    <div className="flex w-full flex-col items-center leading-4">
      <span className="text-[12px] font-medium text-[#334155]">{short}</span>
      <span className="text-[11px] font-normal text-[#94A3B8]">{weekday}</span>
    </div>
  );
}
const DateHeader = (p: IHeaderParams & { date: string }) => <DateLabel date={p.date} />;
const DateGroupHeader = (p: IHeaderGroupParams & { date: string }) => <DateLabel date={p.date} />;

const PercentHeader = () => (
  <Tooltip>
    <TooltipTrigger asChild>
      <span className="inline-flex cursor-help items-center gap-1 text-[12px] font-medium text-[#475569]">
        Attendance %
        <Info className="h-3 w-3 text-[#94A3B8]" aria-hidden="true" />
      </span>
    </TooltipTrigger>
    <TooltipContent>Covers the complete selected date range, not only the dates shown.</TooltipContent>
  </Tooltip>
);

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function AttendanceMatrixTable({
  matrix,
  loading,
  error,
  onRetry,
  onRefresh,
  disabled,
  emptyTitle,
  emptyHint,
}: {
  matrix: AttendanceMatrix | null;
  loading: boolean;
  error: string;
  onRetry: () => void;
  onRefresh: () => void;
  /** True when no valid institution / batch / range is selected: only the empty state is shown. */
  disabled: boolean;
  emptyTitle: string;
  emptyHint: string;
}) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [width, setWidth] = useState(0);

  // Track the grid container width to size the pinned columns and spread few dates across the full width.
  const measure = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    setWidth(node.clientWidth);
    const observer = new ResizeObserver(() => setWidth(node.clientWidth));
    observer.observe(node);
    (node as HTMLDivElement & { __ro?: ResizeObserver }).__ro?.disconnect();
    (node as HTMLDivElement & { __ro?: ResizeObserver }).__ro = observer;
  }, []);

  // Search narrows which trainees are listed; it never changes a cell or a percentage.
  const filtered = useMemo(() => {
    if (!matrix) return [];
    const needle = search.trim().toLowerCase();
    if (!needle) return matrix.rows;
    return matrix.rows.filter(
      (r) => r.name.toLowerCase().includes(needle) || r.registrationNumber.toLowerCase().includes(needle)
    );
  }, [matrix, search]);

  useEffect(() => {
    setPage(1);
  }, [search, pageSize, matrix]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = useMemo<GridRow[]>(
    () =>
      filtered.slice((safePage - 1) * pageSize, safePage * pageSize).map((r) => ({
        id: r.registrationNumber,
        registrationNumber: r.registrationNumber,
        name: r.name,
        percentage: r.totals.percentage,
        totals: r.totals,
        cells: r.cells,
      })),
    [filtered, safePage, pageSize]
  );

  // Preview: which dates are drawn. The data and percentages are untouched.
  const totalDates = matrix?.dates.length ?? 0;
  const previewLimited = totalDates > PREVIEW_FULL_MAX_DAYS;
  const visibleDates = useMemo(() => {
    if (!matrix) return new Set<string>();
    return new Set(previewLimited ? matrix.dates.slice(-PREVIEW_LATEST_DAYS) : matrix.dates);
  }, [matrix, previewLimited]);

  const compact = width > 0 && width < 640;
  const hasGroups = useMemo(() => {
    if (!matrix) return false;
    const perDate = new Map<string, number>();
    matrix.columns.forEach((c) => visibleDates.has(c.date) && perDate.set(c.date, (perDate.get(c.date) ?? 0) + 1));
    return Array.from(perDate.values()).some((n) => n > 1);
  }, [matrix, visibleDates]);

  const columnDefs = useMemo<(ColDef<GridRow> | ColGroupDef<GridRow>)[]>(() => {
    if (!matrix) return [];
    const nameWidth = Math.min(340, Math.max(240, Math.round((width || 1100) * 0.24)));

    const left: ColDef<GridRow>[] = compact
      ? [
          {
            colId: "identity",
            headerName: "Trainee",
            pinned: "left",
            width: 176,
            cellRenderer: IdentityCell,
            headerClass: "border-r border-[#E5E7EB]",
            cellStyle: { ...CELL_BASE, borderRight: "1px solid #E5E7EB" },
          },
        ]
      : [
          { colId: "reg", headerName: "Registration no.", pinned: "left", width: 160, cellRenderer: RegistrationCell },
          {
            colId: "name",
            headerName: "Trainee name",
            pinned: "left",
            width: nameWidth,
            cellRenderer: NameCell,
            headerClass: "border-r border-[#E5E7EB]",
            cellStyle: { ...CELL_BASE, borderRight: "1px solid #E5E7EB" },
          },
        ];

    const right: ColDef<GridRow> = {
      colId: "pct",
      headerName: "Attendance %",
      pinned: "right",
      width: compact ? 96 : 120,
      headerComponent: PercentHeader,
      cellRenderer: PercentCell,
      headerClass: "border-l border-[#E5E7EB] [&_.ag-header-cell-label]:justify-center",
      cellStyle: { ...CELL_BASE, justifyContent: "center", borderLeft: "1px solid #E5E7EB" },
    };

    const byDate = new Map<string, number[]>();
    matrix.columns.forEach((c, i) => {
      if (!visibleDates.has(c.date)) return;
      byDate.set(c.date, [...(byDate.get(c.date) ?? []), i]);
    });

    const centre: (ColDef<GridRow> | ColGroupDef<GridRow>)[] = [];
    for (const [date, indexes] of byDate) {
      const leaf = (i: number): ColDef<GridRow> => {
        const c = matrix.columns[i];
        const when = `${formatDateOnly(c.date) || c.date}${c.startTime ? ` ${hm(c.startTime)}` : ""}`;
        const base: ColDef<GridRow> = {
          colId: `c${i}`,
          flex: 1,
          cellRenderer: StatusCell,
          cellRendererParams: { index: i, when },
          cellStyle: { ...CELL_BASE, justifyContent: "center" },
        };
        if (!hasGroups) {
          return { ...base, minWidth: 82, headerComponent: DateHeader, headerComponentParams: { date }, headerClass: "[&_.ag-header-cell-label]:justify-center" };
        }
        const time = c.startTime ? `${hm(c.startTime)}${c.endTime ? `–${hm(c.endTime)}` : ""}` : "No session";
        return { ...base, minWidth: 100, headerName: time, headerClass: "[&_.ag-header-cell-label]:justify-center [&_.ag-header-cell-text]:text-[11.5px] [&_.ag-header-cell-text]:tabular-nums" };
      };
      if (!hasGroups) {
        centre.push(leaf(indexes[0]));
      } else {
        centre.push({
          groupId: `d-${date}`,
          headerName: date,
          headerGroupComponent: DateGroupHeader,
          headerGroupComponentParams: { date },
          headerClass: "border-l border-[#E5E7EB]",
          children: indexes.map(leaf),
        });
      }
    }
    return [...left, ...centre, right];
  }, [matrix, visibleDates, hasGroups, compact, width]);

  const defaultColDef = useMemo<ColDef<GridRow>>(
    () => ({ sortable: false, filter: false, resizable: false, suppressMovable: true, suppressHeaderMenuButton: true, cellStyle: CELL_BASE }),
    []
  );

  const theme = useMemo(
    () =>
      trainerGridTheme.withParams({
        headerBackgroundColor: "#F4F5F7",
        chromeBackgroundColor: "#F4F5F7",
        headerFontSize: 12,
        headerFontWeight: 500,
        rowHeight: ROW_H,
        cellHorizontalPadding: 12,
      }),
    []
  );

  const toolbar = (
    <div className="flex items-center justify-between gap-3 border-b border-[#E5E7EB] bg-white px-4 py-2.5">
      <div className="min-w-0 flex-1 sm:max-w-[320px]">
        <label htmlFor="matrix-search" className="sr-only">
          Search trainee or registration number
        </label>
        <Input
          id="matrix-search"
          type="search"
          placeholder="Search trainee or reg. no."
          value={search}
          disabled={disabled || !matrix}
          onChange={(e) => setSearch(e.target.value)}
          className="h-9 text-[13px]"
        />
      </div>
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="h-9 w-9 shrink-0"
        onClick={onRefresh}
        disabled={disabled || loading}
        aria-label="Refresh attendance report"
      >
        <RefreshCw className={cn("h-4 w-4", loading && "animate-spin text-[#DE896A] motion-reduce:animate-none")} aria-hidden="true" />
      </Button>
    </div>
  );

  if (disabled) {
    return (
      <div>
        {toolbar}
        <div className="flex flex-col items-center px-6 py-10 text-center">
          <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-[8px] bg-[#FDF3F0] text-[#DE896A] ring-1 ring-[#DE896A]/15">
            <Users className="h-6 w-6 stroke-[1.75]" aria-hidden="true" />
          </span>
          <p className="text-[15px] font-medium text-[#102747]">{emptyTitle}</p>
          <p className="mt-1 max-w-md text-[12px] text-[#64748B]">{emptyHint}</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div>
        {toolbar}
        <div role="alert" className="flex flex-col items-center gap-3 px-6 py-10 text-center">
          <p className="text-sm text-destructive">{error}</p>
          <Button variant="outline" size="sm" onClick={onRetry}>
            Try again
          </Button>
        </div>
      </div>
    );
  }

  if (!matrix) {
    return (
      <div>
        {toolbar}
        <div className="space-y-2 p-4" role="status" aria-label="Loading attendance report" aria-busy="true">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-9 w-full rounded-[6px]" />
          ))}
        </div>
      </div>
    );
  }

  const headerTotal = hasGroups ? GROUP_H + SUB_H : HEADER_H;
  const naturalHeight = headerTotal + pageRows.length * ROW_H + 2;

  return (
    <div className={cn(loading && "opacity-60 transition-opacity")} aria-busy={loading || undefined}>
      {toolbar}

      <ul
        aria-label="Attendance status legend"
        className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-[#F1F5F9] bg-white px-4 py-2 text-[12px] text-[#64748B]"
      >
        {LEGEND_ORDER.map((code) => (
          <li key={code} className="inline-flex items-center gap-1.5" title={MATRIX_STATUS[code].label}>
            <span
              className={cn(
                "inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-[6px] border px-1 text-[11px] font-semibold",
                MATRIX_STATUS[code].className
              )}
            >
              {code}
            </span>
            <span>{MATRIX_STATUS[code].short}</span>
          </li>
        ))}
      </ul>

      {(previewLimited || matrix.summary.sessions === 0) && (
        <div className="space-y-1 border-b border-[#F1F5F9] bg-[#FAFAFB] px-4 py-1.5 text-[12px] text-[#64748B]">
          {previewLimited && (
            <p role="status" className="flex items-center gap-1.5">
              <Info className="h-3.5 w-3.5 shrink-0 text-[#DE896A]" aria-hidden="true" />
              Showing the latest {PREVIEW_LATEST_DAYS} of {totalDates} selected dates. Download the attendance report to view all dates.
            </p>
          )}
          {matrix.summary.sessions === 0 && (
            <p role="status" className="flex items-center gap-1.5">
              <Info className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" aria-hidden="true" />
              No attendance sessions were recorded between {formatDateOnly(matrix.range.startDate)} and{" "}
              {formatDateOnly(matrix.range.endDate)}. The roster is shown for reference.
            </p>
          )}
        </div>
      )}

      {matrix.rows.length === 0 ? (
        <div className="flex flex-col items-center px-6 py-10 text-center">
          <p className="text-[15px] font-medium text-[#102747]">No trainees in this period</p>
          <p className="mt-1 max-w-md text-[12px] text-[#64748B]">
            No trainee was enrolled in this batch on any date of the selected range.
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center px-6 py-10 text-center">
          <SearchX className="mb-2 h-6 w-6 text-[#DE896A]" aria-hidden="true" />
          <p className="text-[15px] font-medium text-[#102747]">Nothing matches your search</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => setSearch("")}>
            Clear search
          </Button>
        </div>
      ) : (
        <div
          ref={measure}
          role="region"
          aria-label={`Trainee-wise attendance for ${matrix.batch.name} from ${matrix.range.startDate} to ${matrix.range.endDate}`}
          className="w-full min-w-0"
          style={{ height: `min(${naturalHeight}px, 68vh)` }}
        >
          <AgGridReact<GridRow>
            theme={theme}
            rowData={pageRows}
            columnDefs={columnDefs}
            defaultColDef={defaultColDef}
            getRowId={(p) => p.data.id}
            headerHeight={hasGroups ? SUB_H : HEADER_H}
            groupHeaderHeight={GROUP_H}
            rowHeight={ROW_H}
            suppressCellFocus
            suppressDragLeaveHidesColumns
            animateRows={false}
          />
        </div>
      )}

      {filtered.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E7EB] bg-white px-4 py-2.5 text-[12px] text-[#64748B]">
          <span className="tabular-nums">
            {filtered.length} {filtered.length === 1 ? "trainee" : "trainees"} · Page {safePage} of {totalPages}
          </span>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2">
              <span>Rows</span>
              <DropdownSelect
                aria-label="Trainees per page"
                value={String(pageSize)}
                onValueChange={(v) => setPageSize(Number(v))}
                options={PAGE_SIZES.map((n) => ({ value: String(n), label: String(n) }))}
                className="h-8 w-[72px] rounded-[6px] border-[#E5E7EB] px-2.5 text-xs"
              />
            </label>
            <div className="flex gap-1.5">
              <Button variant="outline" size="sm" onClick={() => setPage(safePage - 1)} disabled={safePage <= 1} aria-label="Previous page">
                Previous
              </Button>
              <Button variant="outline" size="sm" onClick={() => setPage(safePage + 1)} disabled={safePage >= totalPages} aria-label="Next page">
                Next
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
