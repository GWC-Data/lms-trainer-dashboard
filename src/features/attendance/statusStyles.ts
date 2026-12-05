/**
 * One set of soft status colours for attendance: Present emerald, Absent rose, Late amber, Excused sky.
 * Every text colour is the 800 shade on a 50 tint (AA contrast); the label text is always shown next to the colour.
 */
export type AttendanceStatusKey = "PRESENT" | "ABSENT" | "LATE" | "EXCUSED";

export interface AttendanceStatusStyle {
  label: string;
  /** Solid dot. */
  dot: string;
  /** Coloured number / text on a tinted background. */
  text: string;
  /** KPI tile: tint, border and the coloured left edge. */
  tile: string;
  /** Status dropdown trigger. */
  trigger: string;
  /** Table row tint (Present stays white). */
  row: string;
}

export const ATTENDANCE_STATUS_STYLES: Record<AttendanceStatusKey, AttendanceStatusStyle> = {
  PRESENT: {
    label: "Present",
    dot: "bg-emerald-600",
    text: "text-emerald-800",
    tile: "border-emerald-100 border-l-emerald-500 bg-emerald-50",
    trigger: "border-emerald-200 bg-emerald-50 text-emerald-800 hover:border-emerald-300",
    row: "",
  },
  ABSENT: {
    label: "Absent",
    dot: "bg-rose-600",
    text: "text-rose-800",
    tile: "border-rose-100 border-l-rose-500 bg-rose-50",
    trigger: "border-rose-200 bg-rose-50 text-rose-800 hover:border-rose-300",
    row: "bg-rose-50",
  },
  LATE: {
    label: "Late",
    dot: "bg-amber-500",
    text: "text-amber-800",
    tile: "border-amber-100 border-l-amber-500 bg-amber-50",
    trigger: "border-amber-200 bg-amber-50 text-amber-800 hover:border-amber-300",
    row: "bg-amber-50",
  },
  EXCUSED: {
    label: "Excused",
    dot: "bg-sky-600",
    text: "text-sky-800",
    tile: "border-sky-100 border-l-sky-500 bg-sky-50",
    trigger: "border-sky-200 bg-sky-50 text-sky-800 hover:border-sky-300",
    row: "bg-sky-50",
  },
};

export const attendanceStatusStyle = (status: unknown): AttendanceStatusStyle | null =>
  ATTENDANCE_STATUS_STYLES[String(status ?? "").toUpperCase() as AttendanceStatusKey] ?? null;

/** Neutral look for a tile whose count is 0. */
export const MUTED_TILE = "border-[#EEF1F5] border-l-[#CBD5E1] bg-[#F8FAFC]";
export const MUTED_NUMBER = "text-[#94A3B8]";
/** Invalid / blank rows and the tile that counts them. */
export const INVALID_TILE = "border-rose-300 border-l-rose-600 bg-white";
