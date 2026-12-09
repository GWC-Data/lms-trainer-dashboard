"use client";
import { useEffect, useState } from "react";
import { usePageView } from "@/hooks/usePageQuery";
import { CALENDAR_PAGE, type ConflictView } from "@/services/pages/calendar";
import { toMinutes } from "./calendarUi";

const YMD = /^\d{4}-\d{2}-\d{2}$/;
const DEBOUNCE_MS = 300;

interface Inputs {
  date: string;
  start: string;
  end: string;
  excludeIds?: string[];
  enabled?: boolean;
}

export function useSessionConflict({ date, start, end, excludeIds = [], enabled = true }: Inputs): string | null {
  const s = toMinutes(start);
  const e = toMinutes(end);
  const valid = enabled && YMD.test(date) && s !== null && e !== null && e > s;
  const exclude = [...excludeIds].sort().join(",");
  const key = valid ? JSON.stringify({ date, start, end, exclude }) : "";
  const [settledKey, setSettledKey] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => setSettledKey(key), DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [key]);

  const active = key !== "" && settledKey === key;
  const check = usePageView<ConflictView>(
    CALENDAR_PAGE,
    { view: "conflict", date, startTime: start, endTime: end, exclude: exclude || undefined },
    active
  );
  const clash = active && !check.loading && !check.error ? check.data?.clash : null;
  return clash
    ? `You already have a session at ${clash.startTime}${clash.endTime ? `–${clash.endTime}` : ""} on ${date} (${clash.institutionName} · ${clash.batchName}).`
    : null;
}
