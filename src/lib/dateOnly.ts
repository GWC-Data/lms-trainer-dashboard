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

const IST_OFFSET = "+05:30";
export const startOfDayIso = (ymd: string): string => new Date(`${ymd}T00:00:00.000${IST_OFFSET}`).toISOString();
export const endOfDayIso = (ymd: string): string => new Date(`${ymd}T23:59:59.999${IST_OFFSET}`).toISOString();
