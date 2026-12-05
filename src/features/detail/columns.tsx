import type { ReactNode } from "react";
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
