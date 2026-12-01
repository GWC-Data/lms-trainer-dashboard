"use client";

import * as React from "react";
import { Clock } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/**
 * Segmented time input for Take attendance: one compact field showing "09 : 30 AM". Each segment (hour, minute,
 * period) opens its own small dropdown, one at a time. The value is exchanged as 24-hour "HH:mm" (what the backend
 * expects); the 12-hour display is purely presentational. Scoped to this page; the shared TimeInput is untouched.
 *
 *   09:30 AM -> "09:30"   02:15 PM -> "14:15"   12:00 AM -> "00:00"   12:00 PM -> "12:00"
 */

type Segment = "hour" | "minute" | "period";
type Period = "AM" | "PM";

const pad = (n: number) => String(n).padStart(2, "0");

/** 12-hour clock parts to 24-hour "HH:mm". */
export const to24h = (hour12: number, minute: number, period: Period): string =>
  `${pad((hour12 % 12) + (period === "PM" ? 12 : 0))}:${pad(minute)}`;

/** 24-hour "HH:mm" to 12-hour clock parts, or null when empty / malformed. */
export const from24h = (value: string): { hour: number; minute: number; period: Period } | null => {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h > 23 || m > 59) return null;
  return { hour: h % 12 === 0 ? 12 : h % 12, minute: m, period: h >= 12 ? "PM" : "AM" };
};

const HOURS = Array.from({ length: 12 }, (_, i) => i + 1);
const MINUTES = Array.from({ length: 60 }, (_, i) => i);

function OptionList({
  items,
  selected,
  label,
  onPick,
}: {
  items: Array<{ value: string; label: string }>;
  selected: string | null;
  label: string;
  onPick: (value: string) => void;
}) {
  const ref = React.useRef<HTMLDivElement>(null);

  // Scroll the current value into view when the dropdown opens.
  React.useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      ref.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: "center" });
    });
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const options = Array.from(ref.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? []);
    const index = options.indexOf(document.activeElement as HTMLElement);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const next = options[Math.max(0, Math.min(options.length - 1, index + (e.key === "ArrowDown" ? 1 : -1)))];
      next?.focus();
    }
  };

  return (
    <div
      ref={ref}
      role="listbox"
      aria-label={label}
      onKeyDown={onKeyDown}
      className="max-h-[220px] min-w-[72px] overflow-y-auto p-1 [scrollbar-color:#CBD5E1_transparent] [scrollbar-width:thin]"
    >
      {items.map((item) => {
        const active = item.value === selected;
        return (
          <button
            key={item.value}
            type="button"
            role="option"
            aria-selected={active}
            tabIndex={active || (selected === null && item === items[0]) ? 0 : -1}
            onClick={() => onPick(item.value)}
            className={cn(
              "flex h-8 w-full items-center justify-center rounded-[6px] px-3 text-[13px] tabular-nums transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] cursor-pointer",
              active ? "bg-[#DE896A] font-semibold text-white" : "text-[#142B49] hover:bg-[#FDF3F0] hover:text-[#8C4438]"
            )}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

export interface SegmentedTimeInputProps {
  id?: string;
  /** "HH:mm" (24h) or "". */
  value: string;
  onChange: (value: string) => void;
  label: string;
  invalid?: boolean;
  disabled?: boolean;
}

export function SegmentedTimeInput({ id, value, onChange, label, invalid, disabled }: SegmentedTimeInputProps) {
  const parsed = from24h(value);
  // Partial input (e.g. only the hour chosen so far) is kept locally and emitted once hour and minute are both set.
  const [hour, setHour] = React.useState<number | null>(parsed?.hour ?? null);
  const [minute, setMinute] = React.useState<number | null>(parsed?.minute ?? null);
  const [period, setPeriod] = React.useState<Period>(parsed?.period ?? "AM");
  const [open, setOpen] = React.useState<Segment | null>(null);
  const typed = React.useRef("");

  // Follow external changes (reset, programmatic value) without fighting our own emissions.
  const lastEmitted = React.useRef(value);
  React.useEffect(() => {
    if (value === lastEmitted.current) return;
    lastEmitted.current = value;
    const p = from24h(value);
    if (p) {
      setHour(p.hour);
      setMinute(p.minute);
      setPeriod(p.period);
    } else {
      setHour(null);
      setMinute(null);
    }
  }, [value]);

  const commit = (h: number | null, m: number | null, p: Period) => {
    setHour(h);
    setMinute(m);
    setPeriod(p);
    if (h !== null && m !== null) {
      const next = to24h(h, m, p);
      lastEmitted.current = next;
      onChange(next);
    }
  };

  const pickHour = (h: number) => commit(h, minute ?? 0, period);
  const pickMinute = (m: number) => commit(hour ?? (parsed?.hour ?? 12), m, period);
  const pickPeriod = (p: Period) => commit(hour, minute, p);

  const step = (segment: Segment, delta: number) => {
    if (segment === "hour") pickHour((((hour ?? (delta > 0 ? 0 : 1)) - 1 + delta + 12) % 12) + 1);
    else if (segment === "minute") pickMinute(((minute ?? (delta > 0 ? -1 : 0)) + delta + 60) % 60);
    else pickPeriod(period === "AM" ? "PM" : "AM");
  };

  const onSegmentKey = (segment: Segment) => (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      if (e.altKey || open) setOpen(segment);
      else step(segment, e.key === "ArrowUp" ? 1 : -1);
      return;
    }
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setOpen(open === segment ? null : segment);
      return;
    }
    if (segment === "period") {
      if (/^[aA]$/.test(e.key)) pickPeriod("AM");
      else if (/^[pP]$/.test(e.key)) pickPeriod("PM");
      return;
    }
    if (/^\d$/.test(e.key)) {
      e.preventDefault();
      const buffer = (typed.current + e.key).slice(-2);
      const n = Number(buffer);
      if (segment === "hour") {
        if (n >= 1 && n <= 12) {
          pickHour(n);
          typed.current = n >= 2 || buffer.length === 2 ? "" : buffer; // "1" may continue to 10-12
        } else {
          const single = Number(e.key);
          typed.current = "";
          if (single >= 1) pickHour(single);
        }
      } else if (n <= 59) {
        pickMinute(n);
        typed.current = buffer.length === 2 || Number(e.key) > 5 ? "" : buffer;
      } else {
        typed.current = "";
        pickMinute(Number(e.key));
      }
    } else if (e.key === "Backspace" || e.key === "Delete") {
      e.preventDefault();
      typed.current = "";
      lastEmitted.current = "";
      if (segment === "hour") commit(null, minute, period);
      else commit(hour, null, period);
      onChange("");
    }
  };

  const segmentButton = (segment: Segment, text: string, items: Array<{ value: string; label: string }>, selected: string | null, pick: (v: string) => void, first = false) => (
    <Popover
      open={open === segment}
      onOpenChange={(next) => {
        setOpen((current) => (next ? segment : current === segment ? null : current));
        if (!next) typed.current = "";
      }}
    >
      <PopoverTrigger asChild>
        <button
          id={first ? id : undefined}
          type="button"
          disabled={disabled}
          aria-label={`${label} ${segment}`}
          aria-haspopup="listbox"
          aria-expanded={open === segment}
          onKeyDown={onSegmentKey(segment)}
          onFocus={() => {
            typed.current = "";
          }}
          className={cn(
            "inline-flex h-7 min-w-[28px] items-center justify-center rounded-[5px] px-1 tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] disabled:cursor-not-allowed cursor-pointer",
            open === segment ? "bg-[#FDF3F0] text-[#8C4438]" : "hover:bg-[#F8FAFC]",
            text.startsWith("-") && "text-[#94A3B8]"
          )}
        >
          {text}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        sideOffset={8}
        collisionPadding={8}
        data-select-portal="true"
        onOpenAutoFocus={(e) => e.preventDefault()}
        className="w-auto"
      >
        <OptionList
          items={items}
          selected={selected}
          label={`${label} ${segment}`}
          onPick={(v) => {
            pick(v);
            setOpen(null);
          }}
        />
      </PopoverContent>
    </Popover>
  );

  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "flex h-9 w-full min-w-0 items-center gap-1 rounded-[6px] border border-[#E5E7EB] bg-white px-2 text-[13px] text-[#142B49] transition-colors duration-150 focus-within:border-[#DE896A] focus-within:ring-2 focus-within:ring-[#DE896A]/15 max-sm:min-h-11",
        invalid && "border-destructive focus-within:border-destructive focus-within:ring-destructive/20",
        disabled && "opacity-50"
      )}
    >
      <Clock className="mr-0.5 h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
      {segmentButton(
        "hour",
        hour === null ? "--" : pad(hour),
        HOURS.map((h) => ({ value: String(h), label: pad(h) })),
        hour === null ? null : String(hour),
        (v) => pickHour(Number(v)),
        true
      )}
      <span aria-hidden="true" className="text-[#64748B]">
        :
      </span>
      {segmentButton(
        "minute",
        minute === null ? "--" : pad(minute),
        MINUTES.map((m) => ({ value: String(m), label: pad(m) })),
        minute === null ? null : String(minute),
        (v) => pickMinute(Number(v))
      )}
      {segmentButton(
        "period",
        period,
        [
          { value: "AM", label: "AM" },
          { value: "PM", label: "PM" },
        ],
        period,
        (v) => pickPeriod(v as Period)
      )}
    </div>
  );
}
