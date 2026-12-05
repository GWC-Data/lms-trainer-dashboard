import type { ReactNode } from "react";
import Link from "next/link";
import type { Column } from "@/components/data/DataTable";
import { StatusBadge, humanize } from "@/components/data/StatusBadge";
import { formatTime12 } from "@/components/ui/time-input";
import { formatDateOnly } from "@/lib/dateOnly";

type Row = Record<string, unknown>;
export type ColumnKind = "text" | "status" | "date" | "time" | "percent" | "number" | "enum" | "name";

const DASH = <span className="text-muted-foreground">—</span>;

/** "75.00" -> "75%", "62.5" -> "62.5%". */
export const formatPercent = (value: unknown): string => {
  if (value == null || value === "") return "";
  const n = Number(value);
  return Number.isFinite(n) ? `${Number.isInteger(n) ? n : Number(n.toFixed(1))}%` : "";
};

/** One formatter per kind, shared by tables and detail summaries so values look the same everywhere. */
export const formatValue = (kind: ColumnKind, row: Row, key: string): ReactNode => {
  const value = row[key];
  switch (kind) {
    case "status": return <StatusBadge status={value} />;
    case "date": return formatDateOnly(value) || DASH;
    case "time": return formatTime12(String(value ?? "")) || DASH;
    case "percent": return formatPercent(value) || DASH;
    case "number": return value == null || value === "" ? DASH : String(Number(value));
    case "enum": return value ? humanize(String(value)) : DASH;
    case "name": return [row.firstName, row.lastName].filter(Boolean).join(" ") || String(row.traineeName ?? "") || DASH;
    default: return value == null || value === "" ? DASH : String(value);
  }
};

export const col = (key: string, header: string, kind: ColumnKind = "text"): Column => ({
  key,
  header,
  align: kind === "percent" || kind === "number" ? "right" : "left",
  cell: (row) => formatValue(kind, row, key),
});

/**
 * A text column whose value is a real link to the record (keyboard focus, middle-click and "open in new tab" work).
 * Clicking the rest of the row navigates too when the list is given `rowHref`; this link stays the accessible target.
 */
export const linkCol = (key: string, header: string, hrefOf: (row: Row) => string): Column => ({
  key,
  header,
  align: "left",
  cell: (row) => {
    const text = formatValue("text", row, key);
    return (
      <Link
        href={hrefOf(row)}
        className="block min-w-0 max-w-full truncate rounded-sm text-[13px] font-medium text-[#142B49] transition-colors hover:text-[#8C4438] no-underline hover:no-underline focus:no-underline focus-visible:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
      >
        {text}
      </Link>
    );
  },
});
