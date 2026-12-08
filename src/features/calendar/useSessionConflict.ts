"use client";
import { useEffect, useState } from "react";
import { dateOnly } from "@/lib/dateOnly";
import { getCalendarSessionsApi } from "@/services/api/trainerCalendarApi";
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
  const batchKey = [...batchIds].sort().join(",");
  const excludeKey = [...excludeIds].sort().join(",");
  const key = `${date}|${start}|${end}|${batchKey}|${excludeKey}`;
  const [result, setResult] = useState<{ key: string; message: string | null }>({ key: "", message: null });

  useEffect(() => {
    const s = toMinutes(start);
    const e = toMinutes(end);
    if (!enabled || !YMD.test(date) || s === null || e === null || e <= s) return;
    let current = true;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      getCalendarSessionsApi({ startDate: date, endDate: date })
        .then((rows) => {
          if (!current) return;
          const skip = new Set(excludeKey ? excludeKey.split(",") : []);
          const clash = rows
            .filter((r) => dateOnly(r.sessionDate) === date && r.status !== "CANCELLED" && !r.cancelledAt && !skip.has(r.id))
            .find((r) => {
              const os = toMinutes(r.startTime);
              const oe = r.endTime ? toMinutes(r.endTime) : null;
              if (os === null) return false;
              if (oe === null) return os >= s && os < e;
              return s < oe && os < e;
            });
          setResult({
            key,
            message: clash
              ? `You already have a session at ${clash.startTime}${clash.endTime ? `–${clash.endTime}` : ""} on ${date} (${clash.institutionName} · ${clash.batchName}).`
              : null,
          });
        })
        .catch(() => {
          if (current) setResult({ key, message: null });
        });
    }, DEBOUNCE_MS);
    return () => {
      current = false;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [key, date, start, end, excludeKey, enabled]);

  return result.key === key ? result.message : null;
}
