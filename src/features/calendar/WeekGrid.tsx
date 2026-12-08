"use client";

import { useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { APP_TIME_ZONE } from "@/lib/dateOnly";
import { cn } from "@/lib/utils";
import type { CalendarSession } from "@/services/types/trainerCalendar.types";
import { eventClass, timeRange, toMinutes, type HolidayGroup } from "./calendarUi";

const HOUR_H = 52;
const DEFAULT_START = 8;
const DEFAULT_END = 19;
const MIN_CARD_MIN = 30;

const hhmm = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
const hourLabel = (h: number) => `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? "AM" : "PM"}`;

const clock = new Intl.DateTimeFormat("en-GB", { timeZone: APP_TIME_ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const istMinutes = () => {
  const parts = clock.formatToParts(new Date());
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return get("hour") * 60 + get("minute");
};

interface Placed {
  s: CalendarSession;
  top: number;
  height: number;
  lane: number;
  lanes: number;
}

/** Greedy lane assignment so overlapping sessions sit side by side instead of on top of each other. */
function layout(sessions: CalendarSession[], originMin: number): Placed[] {
  const items = sessions
    .filter((s) => Boolean(s.startTime)) // sessions without a time are listed above the grid instead
    .map((s) => {
      const start = toMinutes(s.startTime ?? "") ?? 0;
      const end = Math.max((s.endTime ? toMinutes(s.endTime) : null) ?? start + 60, start + MIN_CARD_MIN);
      return { s, start, end };
    })
    .sort((a, b) => a.start - b.start || a.end - b.end);

  const placed: Placed[] = [];
  let cluster: Array<{ start: number; end: number; lane: number; idx: number }> = [];
  let clusterEnd = -1;
  const flush = () => {
    const lanes = Math.max(1, ...cluster.map((c) => c.lane + 1));
    for (const c of cluster) placed[c.idx].lanes = lanes;
    cluster = [];
  };
  for (const it of items) {
    if (it.start >= clusterEnd) {
      flush();
      clusterEnd = -1;
    }
    const used = new Set(cluster.filter((c) => c.end > it.start).map((c) => c.lane));
    let lane = 0;
    while (used.has(lane)) lane += 1;
    cluster.push({ start: it.start, end: it.end, lane, idx: placed.length });
    clusterEnd = Math.max(clusterEnd, it.end);
    placed.push({
      s: it.s,
      top: ((it.start - originMin) / 60) * HOUR_H,
      height: ((it.end - it.start) / 60) * HOUR_H - 2,
      lane,
      lanes: 1,
    });
  }
  flush();
  return placed;
}

/** Seven equal day columns on an hourly grid. Cards are positioned by real start/end; empty slots create a session. */
export function WeekGrid({
  days,
  byDate,
  holidaysByDate,
  today,
  selected,
  onSelect,
  onOpen,
  onCreateAt,
}: {
  days: Date[];
  byDate: Map<string, CalendarSession[]>;
  holidaysByDate?: Map<string, HolidayGroup[]>;
  today: string;
  selected: string;
  onSelect: (ymd: string) => void;
  onOpen: (s: CalendarSession) => void;
  onCreateAt: (ymd: string, time: string) => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const [nowMin, setNowMin] = useState<number | null>(null);

  useEffect(() => {
    setNowMin(istMinutes());
    const timer = window.setInterval(() => setNowMin(istMinutes()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  // Teaching hours by default, widened only as far as the scheduled sessions need.
  const { startHour, endHour, outside } = useMemo(() => {
    let lo = DEFAULT_START;
    let hi = DEFAULT_END;
    let out = false;
    for (const day of days) {
      for (const s of byDate.get(format(day, "yyyy-MM-dd")) ?? []) {
        if (!s.startTime) continue;
        const a = toMinutes(s.startTime) ?? 0;
        const b = (s.endTime ? toMinutes(s.endTime) : null) ?? a + 60;
        if (a < DEFAULT_START * 60 || b > DEFAULT_END * 60) out = true;
        lo = Math.min(lo, Math.floor(a / 60));
        hi = Math.max(hi, Math.min(24, Math.ceil(b / 60)));
      }
    }
    return showAll ? { startHour: 0, endHour: 24, outside: out } : { startHour: lo, endHour: hi, outside: out };
  }, [days, byDate, showAll]);

  const hours = Array.from({ length: endHour - startHour }, (_, i) => startHour + i);
  const gridHeight = hours.length * HOUR_H;
  const origin = startHour * 60;
  const todayVisible = days.some((d) => format(d, "yyyy-MM-dd") === today);
  const hasUntimed = days.some((d) => (byDate.get(format(d, "yyyy-MM-dd")) ?? []).some((s) => !s.startTime));

  return (
    <div className="overflow-x-auto" aria-label="Week schedule">
      <div className="min-w-[720px]">
        <div className="grid grid-cols-[52px_repeat(7,minmax(0,1fr))] border-b border-[#E5E7EB] bg-[#F8FAFC]">
          <div className="flex items-center justify-center">
            {(outside || showAll) && (
              <button
                type="button"
                onClick={() => setShowAll((v) => !v)}
                title={showAll ? "Show teaching hours only" : "Show all 24 hours (sessions exist outside 8 AM – 7 PM)"}
                className="rounded-[4px] px-1 text-[10.5px] font-medium text-[#8C4438] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
              >
                {showAll ? "Less" : "24h"}
              </button>
            )}
          </div>
          {days.map((day) => {
            const ymd = format(day, "yyyy-MM-dd");
            const isToday = ymd === today;
            return (
              <button
                key={ymd}
                type="button"
                onClick={() => onSelect(ymd)}
                aria-current={isToday ? "date" : undefined}
                aria-pressed={ymd === selected}
                className={cn(
                  "flex flex-col items-center gap-0.5 border-l border-[#E5E7EB] py-2 text-center transition-colors duration-150 hover:bg-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#DE896A] motion-reduce:transition-none",
                  isToday && "bg-[#FDF3F0]",
                  !isToday && ymd === selected && "bg-[#F8FAFC]"
                )}
              >
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">{format(day, "EEE")}</span>
                <span
                  className={cn(
                    "flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-[13px] font-medium tabular-nums",
                    isToday ? "bg-[#DE896A] font-semibold text-white" : ymd === selected ? "font-semibold text-[#8C4438] ring-1 ring-[#DE896A]/50" : "text-[#142B49]"
                  )}
                >
                  {format(day, "d")}
                </span>
                {(holidaysByDate?.get(ymd) ?? []).slice(0, 1).map((g) => (
                  <span
                    key={g.key}
                    title={`Holiday: ${g.title}`}
                    className="mt-0.5 max-w-full truncate rounded-[4px] bg-[#FEF3C7] px-1.5 text-[10.5px] font-semibold leading-4 text-[#92400E]"
                  >
                    {g.title}
                  </span>
                ))}
              </button>
            );
          })}
        </div>

        {hasUntimed && (
          <div className="grid grid-cols-[52px_repeat(7,minmax(0,1fr))] border-b border-[#E5E7EB] bg-white">
            <div className="flex items-center justify-end pr-2 text-[10.5px] leading-tight text-[#64748B]">No time</div>
            {days.map((day) => {
              const ymd = format(day, "yyyy-MM-dd");
              const untimed = (byDate.get(ymd) ?? []).filter((s) => !s.startTime);
              return (
                <div key={ymd} className="flex min-w-0 flex-col gap-1 border-l border-[#E5E7EB] p-1">
                  {untimed.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        onSelect(ymd);
                        onOpen(s);
                      }}
                      title={`${s.title} · No time set · ${s.institutionName} · ${s.batchName}`}
                      className={cn(
                        "min-w-0 truncate rounded-[4px] border-l-[3px] px-1.5 py-1 text-left text-xs font-semibold leading-tight transition-[background-color,box-shadow] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] motion-reduce:transition-none",
                        eventClass(s)
                      )}
                    >
                      {s.title}
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
        )}

        <div className={cn("overflow-y-auto", showAll && "max-h-[640px]")}>
          <div className="grid grid-cols-[52px_repeat(7,minmax(0,1fr))]" style={{ height: gridHeight }}>
            <div className="relative">
              {hours.map((h, i) => (
                <span
                  key={h}
                  className="absolute right-2 -translate-y-1/2 text-[11px] tabular-nums text-[#64748B]"
                  style={{ top: i * HOUR_H, display: i === 0 ? "none" : undefined }}
                >
                  {hourLabel(h)}
                </span>
              ))}
            </div>

            {days.map((day) => {
              const ymd = format(day, "yyyy-MM-dd");
              const isToday = ymd === today;
              const placed = layout(byDate.get(ymd) ?? [], origin);
              const showNow = isToday && todayVisible && nowMin !== null && nowMin >= origin && nowMin <= endHour * 60;
              const canCreate = ymd >= today;
              return (
                <div
                  key={ymd}
                  role="gridcell"
                  aria-label={`${format(day, "EEEE, d MMMM")}. Click an empty slot to create a session.`}
                  onClick={(e) => {
                    onSelect(ymd);
                    if (!canCreate) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const minutes = origin + Math.floor(((e.clientY - rect.top) / HOUR_H) * 2) * 30;
                    if (ymd === today && nowMin !== null && minutes < nowMin) return;
                    onCreateAt(ymd, hhmm(Math.min(minutes, 23 * 60 + 30)));
                  }}
                  className={cn(
                    "relative border-l border-[#E5E7EB] transition-colors duration-150 motion-reduce:transition-none",
                    canCreate ? "cursor-pointer" : "cursor-default",
                    isToday ? "bg-[#FDF3F0]/70" : ymd === selected ? "bg-[#F8FAFC]" : "bg-white",
                    canCreate && !isToday && "hover:bg-[#F8FAFC]"
                  )}
                >
                  {hours.map((h, i) => (
                    <span
                      key={h}
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 border-t border-[#F1F5F9]"
                      style={{ top: i * HOUR_H, display: i === 0 ? "none" : undefined }}
                    />
                  ))}
                  {placed.map(({ s, top, height, lane, lanes }) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelect(ymd);
                        onOpen(s);
                      }}
                      title={`${s.title} · ${timeRange(s)} · ${s.institutionName} · ${s.batchName}`}
                      className={cn(
                        "form-reveal absolute overflow-hidden rounded-[4px] border-l-[3px] px-1.5 py-1 text-left transition-[background-color,box-shadow] duration-150 hover:z-10 hover:shadow-[0_2px_8px_rgba(20,43,73,0.1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] motion-reduce:transition-none",
                        eventClass(s)
                      )}
                      style={{
                        top: Math.max(0, top) + 1,
                        height,
                        left: `calc(${(lane / lanes) * 100}% + 2px)`,
                        width: `calc(${100 / lanes}% - 4px)`,
                      }}
                    >
                      {height >= 36 && <span className="block truncate text-[11px] leading-tight text-[#64748B] tabular-nums">{timeRange(s)}</span>}
                      <span className="block truncate text-xs font-semibold leading-tight">{s.title}</span>
                    </button>
                  ))}
                  {showNow && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 z-10 h-0.5 bg-[#DE896A]"
                      style={{ top: ((nowMin! - origin) / 60) * HOUR_H }}
                    >
                      <span className="absolute -left-1 -top-[3px] h-2 w-2 rounded-full bg-[#DE896A] ring-2 ring-white" />
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
