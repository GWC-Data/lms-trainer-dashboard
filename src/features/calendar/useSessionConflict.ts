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
  /** Selected batches; changing batches clears stale conflict state and re-checks. */
  batchIds?: string[];
  /** Ids that never count as a clash (the session being edited, and its group when the whole group moves). */
  excludeIds?: string[];
  enabled?: boolean;
}

/**
 * Live "you already have a session" check for the date/time being scheduled. Sessions are compared on the chosen
 * Asia/Kolkata calendar day only, as half-open ranges [start, end) so back-to-back sessions are fine; cancelled
 * sessions are ignored. The result belongs to the exact inputs it was computed for: the moment any input changes the
 * message disappears, and a response for older inputs is dropped.
 */
export function useSessionConflict({ date, start, end, batchIds = [], excludeIds = [], enabled = true }: Inputs): string | null {
  const batchKey = [...batchIds].sort().join(",");
  const excludeKey = [...excludeIds].sort().join(",");
  const key = `${date}|${start}|${end}|${batchKey}|${excludeKey}`;
  const [result, setResult] = useState<{ key: string; message: string | null }>({ key: "", message: null });

  useEffect(() => {
    const s = toMinutes(start);
    const e = toMinutes(end);
    if (!enabled || !YMD.test(date) || s === null || e === null || e <= s) return;
    let current = true; // flips on the next input change or unmount, so an older response can never win
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      getCalendarSessionsApi({ startDate: date, endDate: date })
        .then((rows) => {
          if (!current) return;
          const skip = new Set(excludeKey ? excludeKey.split(",") : []);
          const selectedBatches = new Set(batchKey ? batchKey.split(",") : []);
          const dayRows = rows.filter(
            (r) => dateOnly(r.sessionDate) === date && r.status !== "CANCELLED" && !r.cancelledAt && !skip.has(r.id)
          );
          const timeClash = dayRows.find((r) => {
            const os = toMinutes(r.startTime);
            const oe = r.endTime ? toMinutes(r.endTime) : null;
            if (os === null) return false;
            if (oe === null) return os >= s && os < e;
            return s < oe && os < e;
          });
          const batchDayClash =
            selectedBatches.size > 0 ? dayRows.find((r) => selectedBatches.has(r.batchId)) : undefined;
          setResult({
            key,
            message: timeClash
              ? `You already have a session at ${timeClash.startTime}${timeClash.endTime ? `–${timeClash.endTime}` : ""} on ${date} (${timeClash.institutionName} · ${timeClash.batchName}).`
              : batchDayClash
                ? `${batchDayClash.institutionName} · ${batchDayClash.batchName} already has a session on ${date}.`
                : null,
          });
        })
        .catch(() => {
          if (current) setResult({ key, message: null }); // advisory only; the server still decides on submit
        });
    }, DEBOUNCE_MS);
    return () => {
      current = false;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [key, batchKey, date, start, end, excludeKey, enabled]);

  return result.key === key ? result.message : null;
}
