import { APP_TIME_ZONE } from "@/lib/dateOnly";

const dateTime = new Intl.DateTimeFormat("en-IN", {
  timeZone: APP_TIME_ZONE,
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

/** "03 Dec 2026, 5:09 pm" in the application time zone (Asia/Kolkata). */
export const formatSubmittedAt = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : dateTime.format(d);
};

const datePart = new Intl.DateTimeFormat("en-IN", { timeZone: APP_TIME_ZONE, day: "2-digit", month: "short", year: "numeric" });
const timePart = new Intl.DateTimeFormat("en-IN", { timeZone: APP_TIME_ZONE, hour: "numeric", minute: "2-digit", hour12: true });

/** { date: "07 Dec 2026", time: "10:26 am" } in the application time zone, or null for a missing/invalid value. */
export const formatDateParts = (iso: string | null | undefined): { date: string; time: string } | null => {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return { date: datePart.format(d), time: timePart.format(d).toLowerCase() };
};
