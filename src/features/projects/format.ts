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
