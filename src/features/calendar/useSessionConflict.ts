"use client";
import { useEffect, useState } from "react";
import { dateOnly, formatDateOnly } from "@/lib/dateOnly";
import { getCalendarSessionsApi, getHolidaysApi } from "@/services/api/trainerCalendarApi";
import type { Holiday } from "@/services/types/trainerCalendar.types";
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
    // Time is optional: with no start only the one-session-per-batch-per-day check applies.
    const s = toMinutes(start);
    const e = end ? toMinutes(end) : null;
    const hasTime = s !== null;
    if (!enabled || !YMD.test(date) || (end && !hasTime) || (hasTime && e !== null && e <= s)) return;
    if (!hasTime && batchKey === "") return;
    let current = true; // flips on the next input change or unmount, so an older response can never win
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      Promise.all([
        getCalendarSessionsApi({ startDate: date, endDate: date }),
        getHolidaysApi({ startDate: date, endDate: date }).catch((): Holiday[] => []),
      ])
        .then(([rows, holidays]) => {
          if (!current) return;
          const skip = new Set(excludeKey ? excludeKey.split(",") : []);
          const selectedBatches = new Set(batchKey ? batchKey.split(",") : []);
          const dayRows = rows.filter(
            (r) => dateOnly(r.sessionDate) === date && r.status !== "CANCELLED" && !r.cancelledAt && !skip.has(r.id)
          );
          const timeClash = hasTime
            ? dayRows.find((r) => {
                const os = r.startTime ? toMinutes(r.startTime) : null;
                const oe = r.endTime ? toMinutes(r.endTime) : null;
                if (os === null) return false;
                const myEnd = e ?? s + 1; // no end time: treated as a single minute at the start
                if (oe === null) return os >= s && os < myEnd;
                return s < oe && os < myEnd;
              })
            : undefined;
          // A batch can have several sessions a day (timed ones may not overlap, checked above); only a second session
          // without a time on the same batch + day is refused.
          const batchDayClash =
            !hasTime && selectedBatches.size > 0 ? dayRows.find((r) => !r.startTime && selectedBatches.has(r.batchId)) : undefined;
          // A holiday set (by an administrator or the trainer) for a selected batch closes the whole day for it.
          const holidayClash = holidays.find((h) => h.holidayDate === date && selectedBatches.has(h.batchId));
          setResult({
            key,
            message: holidayClash
              ? `${formatDateOnly(date)} is a holiday (${holidayClash.title}) for ${holidayClash.institutionName} · ${holidayClash.batchName}. Choose another day.`
              : timeClash
              ? `${timeClash.source === "SELF" ? "You already have a session" : "A session scheduled by someone else already takes this time"} at ${timeClash.startTime}${timeClash.endTime ? `–${timeClash.endTime}` : ""} on ${formatDateOnly(date)} (${timeClash.institutionName} · ${timeClash.batchName}).`
              : batchDayClash
                ? `${batchDayClash.institutionName} · ${batchDayClash.batchName} already has a session without a time on ${date}. Give this one a time.`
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
