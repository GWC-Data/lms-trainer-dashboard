"use client";
import { useEffect, useState } from "react";
import { usePageView } from "@/hooks/usePageQuery";
import { formatDateOnly } from "@/lib/dateOnly";
import { CALENDAR_PAGE, type ConflictView } from "@/services/pages/calendar";
import { toMinutes } from "./calendarUi";

const YMD = /^\d{4}-\d{2}-\d{2}$/;
const DEBOUNCE_MS = 300;

interface Inputs {
  date: string;
  start: string;
  end: string;
  batchIds?: string[];
  excludeIds?: string[];
  enabled?: boolean;
}

export function useSessionConflict({ date, start, end, batchIds = [], excludeIds = [], enabled = true }: Inputs): string | null {
  const s = toMinutes(start);
  const e = end ? toMinutes(end) : null;
  const hasTime = s !== null;
  const batches = [...batchIds].sort().join(",");
  const exclude = [...excludeIds].sort().join(",");
  const valid =
    enabled &&
    YMD.test(date) &&
    !(end && !hasTime) &&
    !(hasTime && e !== null && e <= s) &&
    (hasTime || batches !== "");
  const params = {
    view: "conflict",
    date,
    startTime: hasTime ? start : undefined,
    endTime: hasTime && e !== null ? end : undefined,
    batchIds: batches || undefined,
    exclude: exclude || undefined,
  };
  const key = valid ? JSON.stringify(params) : "";
  const [settledKey, setSettledKey] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => setSettledKey(key), DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [key]);

  const active = key !== "" && settledKey === key;
  const check = usePageView<ConflictView>(CALENDAR_PAGE, params, active);
  const data = active && !check.loading && !check.error ? check.data : null;
  if (!data) return null;
  if (data.holiday) {
    return `${formatDateOnly(date)} is a holiday (${data.holiday.title}) for ${data.holiday.institutionName} · ${data.holiday.batchName}. Choose another day.`;
  }
  if (data.clash) {
    const c = data.clash;
    return `${c.mine ? "You already have a session" : "A session scheduled by someone else already takes this time"} at ${c.startTime}${c.endTime ? `–${c.endTime}` : ""} on ${formatDateOnly(date)} (${c.institutionName} · ${c.batchName}).`;
  }
  if (data.untimed) {
    return `${data.untimed.institutionName} · ${data.untimed.batchName} already has a session without a time on ${date}. Give this one a time.`;
  }
  return null;
}
