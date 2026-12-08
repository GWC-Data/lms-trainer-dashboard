import { cn } from "@/lib/utils";
import { ATTENDANCE_STATUS_STYLES, INVALID_TILE, MUTED_NUMBER, MUTED_TILE, type AttendanceStatusKey } from "./statusStyles";

export interface AttendanceTileCounts {
  total: number;
  present: number;
  absent: number;
  late: number;
  excused: number;
}

/**
 * The attendance KPI tiles shared by the Excel upload preview and "Mark in app": Total trainees (neutral), Present (green),
 * Absent (rose), Late (amber), Excused (sky); a tile at 0 is muted. `extra` adds the preview's Missing / Invalid tile.
 */
export function AttendanceTiles({
  counts,
  extra,
  className,
}: {
  counts: AttendanceTileCounts;
  extra?: { label: string; value: number };
  className?: string;
}) {
  const items: Array<{ label: string; value: number; status: AttendanceStatusKey | "TOTAL" | "INVALID" }> = [
    { label: "Total trainees", value: counts.total, status: "TOTAL" },
    { label: "Present", value: counts.present, status: "PRESENT" },
    { label: "Absent", value: counts.absent, status: "ABSENT" },
    { label: "Late", value: counts.late, status: "LATE" },
    { label: "Excused", value: counts.excused, status: "EXCUSED" },
    ...(extra ? [{ label: extra.label, value: extra.value, status: "INVALID" as const }] : []),
  ];
  return (
    <dl className={cn("grid grid-cols-2 gap-2 sm:grid-cols-3", extra ? "lg:grid-cols-6" : "lg:grid-cols-5", className)} aria-live="polite">
      {items.map(({ label, value, status }) => {
        const style = status !== "TOTAL" && status !== "INVALID" ? ATTENDANCE_STATUS_STYLES[status] : null;
        const zero = value === 0;
        const tile = status === "TOTAL" ? "border-[#EEF1F5] border-l-[#94A3B8] bg-[#F8FAFC]" : zero ? MUTED_TILE : style ? style.tile : INVALID_TILE;
        const number = status === "TOTAL" ? "text-[#142B49]" : zero ? MUTED_NUMBER : style ? style.text : "text-rose-800";
        return (
          <div key={label} className={cn("rounded-[6px] border border-l-[3px] px-3 py-2", tile)}>
            <dt className="flex items-center gap-1.5 text-[11.5px] font-medium text-[#475569]">
              {style && !zero && <span aria-hidden="true" className={cn("h-1.5 w-1.5 rounded-full", style.dot)} />}
              {label}
            </dt>
            <dd className={cn("text-[18px] font-semibold leading-6 tabular-nums", number)}>{value}</dd>
          </div>
        );
      })}
    </dl>
  );
}
