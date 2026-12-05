/**
 * Date-only fields (session date, batch start/end, due date).
 *
 * The backend serialises SQL DATE columns as ISO timestamps at the server's
 * local midnight (e.g. "2026-10-31T18:30:00.000Z" for 1 Nov on an IST server,
 * "2026-11-01T00:00:00.000Z" on a UTC server). Taking the first 10 characters
 * or reading the value in the browser's zone can therefore show the previous
 * day. Reading the instant in the application time zone (backend
 * APP_TIMEZONE, Asia/Kolkata) gives the right calendar day for both server
 * zones and for any browser zone. A plain "YYYY-MM-DD" is returned unchanged.
 */
export const APP_TIME_ZONE = "Asia/Kolkata";

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const ymdFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: APP_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function dateOnly(value: unknown): string {
  if (value === null || value === undefined) return "";
  const raw =
    typeof value === "object" && value !== null && "value" in (value as Record<string, unknown>)
      ? (value as Record<string, unknown>).value
      : value;
  const text = String(raw ?? "").trim();
  if (!text) return "";
  if (DATE_ONLY.test(text)) return text;
  const d = new Date(text);
  if (Number.isNaN(d.getTime())) return "";
  return ymdFormatter.format(d);
}

/** Display form (e.g. "01 Nov 2026") of a date-only value, zone-independent. */
export function formatDateOnly(value: unknown, locale = "en-GB"): string {
  const ymd = dateOnly(value);
  if (!ymd) return "";
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(locale, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/**
 * Assessment availability is chosen as whole days. The backend stores TIMESTAMPTZ, so a day is sent as
 * an instant in the application zone (Asia/Kolkata is a fixed +05:30 offset with no daylight saving):
 * availability opens at 00:00:00 of the chosen day and the deadline is inclusive through 23:59:59.999
 * of its day. The backend requires scheduledEnd to be strictly after scheduledStart, which holds even
 * when both are the same day. These semantics are a frontend convention; the backend does not define them.
 */
const IST_OFFSET = "+05:30";
export const startOfDayIso = (ymd: string): string => new Date(`${ymd}T00:00:00.000${IST_OFFSET}`).toISOString();
export const endOfDayIso = (ymd: string): string => new Date(`${ymd}T23:59:59.999${IST_OFFSET}`).toISOString();
