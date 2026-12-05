"use client";

import * as React from "react";
import { ChevronDown, Clock, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const pad = (n: number) => String(n).padStart(2, "0");

/** "HH:MM" (24h, what the backend stores) to "10:00 AM". */
export const formatTime12 = (value?: string | null): string => {
  const match = /^(\d{1,2}):(\d{2})/.exec(String(value ?? ""));
  if (!match) return "";
  const h = Number(match[1]);
  return `${h % 12 === 0 ? 12 : h % 12}:${match[2]} ${h >= 12 ? "PM" : "AM"}`;
};

export interface TimeInputProps {
  id?: string;
  value: string; // "HH:MM" 24h or ""
  onChange: (value: string) => void;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
  label: string;
  placeholder?: string;
  clearable?: boolean;
  /** Extra classes for the trigger (e.g. a different height). */
  className?: string;
  /** Where the clock icon sits; the default is the left edge. */
  iconPosition?: "left" | "right";
}

const HOURS_12 = Array.from({ length: 12 }, (_, i) => String(i + 1));
const BASE_MINUTES = Array.from({ length: 12 }, (_, i) => pad(i * 5));

/**
 * Compact, accessible time selector built with shadcn Popover.
 * Emits and consumes 24-hour "HH:MM" strings while displaying 12-hour "hh:mm AM/PM".
 */
export function TimeInput({
  id,
  value,
  onChange,
  disabled = false,
  invalid = false,
  describedBy,
  label,
  placeholder = "Select time",
  clearable = false,
  className,
  iconPosition = "left",
}: TimeInputProps) {
  const [open, setOpen] = React.useState(false);
  const hourListRef = React.useRef<HTMLDivElement>(null);
  const minuteListRef = React.useRef<HTMLDivElement>(null);

  const match = /^(\d{1,2}):(\d{2})/.exec(value);
  const h24 = match ? Number(match[1]) : null;
  const minute = match ? match[2] : "";
  const meridiem: "AM" | "PM" | "" = h24 === null ? "" : h24 >= 12 ? "PM" : "AM";
  const hour12 = h24 === null ? "" : String(h24 % 12 === 0 ? 12 : h24 % 12);

  const minuteOptions = React.useMemo(
    () => (minute && !BASE_MINUTES.includes(minute) ? [...BASE_MINUTES, minute].sort() : BASE_MINUTES),
    [minute]
  );

  const emit = (h: string, m: string, mer: "AM" | "PM") => {
    const base = Number(h) % 12;
    onChange(`${pad(mer === "PM" ? base + 12 : base)}:${m}`);
  };

  const selectHour = (nextHour: string) => {
    emit(nextHour, minute || "00", meridiem || "AM");
  };

  const selectMinute = (nextMinute: string) => {
    emit(hour12 || "12", nextMinute, meridiem || "AM");
  };

  const selectMeridiem = (nextMer: "AM" | "PM") => {
    emit(hour12 || "12", minute || "00", nextMer);
  };

  React.useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(() => {
      hourListRef.current
        ?.querySelector<HTMLElement>('[aria-pressed="true"]')
        ?.scrollIntoView({ block: "nearest" });
      minuteListRef.current
        ?.querySelector<HTMLElement>('[aria-pressed="true"]')
        ?.scrollIntoView({ block: "nearest" });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [open]);

  const formatted = value ? formatTime12(value) : "";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          disabled={disabled}
          aria-label={formatted ? `${label}: ${formatted}` : label}
          aria-describedby={describedBy}
          aria-invalid={invalid ? true : undefined}
          data-invalid={invalid ? "true" : undefined}
          onKeyDown={(e) => {
            if (disabled) return;
            if (e.key === "ArrowDown" && !open) {
              e.preventDefault();
              setOpen(true);
            } else if ((e.key === "Backspace" || e.key === "Delete") && clearable && value) {
              e.preventDefault();
              onChange("");
            }
          }}
          className={cn(
            "flex h-9 w-full min-w-0 items-center justify-between gap-2 rounded-[6px] border border-[#E5E7EB] bg-white px-3 text-left text-[13px] font-normal transition-colors duration-150 hover:border-[#CBD5E1] focus-visible:border-[#DE896A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]/15 disabled:cursor-not-allowed disabled:opacity-50 max-sm:min-h-11 max-sm:text-base cursor-pointer",
            open && "border-[#DE896A] ring-2 ring-[#DE896A]/15",
            invalid &&
              "border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20",
            formatted ? "text-[#142B49]" : "text-[#64748B]",
            className
          )}
        >
          <span className="flex min-w-0 flex-1 items-center gap-2">
            {iconPosition === "left" && (
              <Clock className="h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
            )}
            <span className="truncate tabular-nums">{formatted || placeholder}</span>
            {iconPosition === "right" && (
              <Clock className="ml-auto h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
            )}
          </span>
          <ChevronDown
            className={cn(
              "h-4 w-4 shrink-0 text-[#64748B] transition-transform duration-150 motion-reduce:transition-none",
              open && "rotate-180"
            )}
            aria-hidden="true"
          />
        </button>
      </PopoverTrigger>

      <PopoverContent
        align="start"
        sideOffset={6}
        collisionPadding={8}
        data-select-portal="true"
        className="w-[min(calc(100vw-1rem),264px)] rounded-[10px] border border-[#E5E7EB] bg-white p-2.5 shadow-[0_10px_28px_rgba(16,39,71,0.12)]"
      >
        <div role="group" aria-label={`${label} selector`} className="space-y-2.5">
          <div className="grid grid-cols-[1fr_1fr_auto] gap-2">
            {/* Hours */}
            <div className="min-w-0">
              <p className="mb-1 px-1 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64748B]">
                Hour
              </p>
              <div
                ref={hourListRef}
                className="max-h-[184px] space-y-0.5 overflow-y-auto pr-0.5 [scrollbar-width:thin] [scrollbar-color:#CBD5E1_transparent]"
              >
                {HOURS_12.map((h) => {
                  const active = hour12 === h;
                  return (
                    <button
                      key={h}
                      type="button"
                      aria-pressed={active}
                      onClick={() => selectHour(h)}
                      className={cn(
                        "flex h-8 w-full items-center justify-center rounded-[6px] text-[13px] tabular-nums transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] max-sm:min-h-9 cursor-pointer",
                        active
                          ? "bg-[#DE896A] font-semibold text-white"
                          : "font-normal text-[#142B49] hover:bg-[#FDF3F0] hover:text-[#8C4438]"
                      )}
                    >
                      {h}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Minutes */}
            <div className="min-w-0">
              <p className="mb-1 px-1 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64748B]">
                Min
              </p>
              <div
                ref={minuteListRef}
                className="max-h-[184px] space-y-0.5 overflow-y-auto pr-0.5 [scrollbar-width:thin] [scrollbar-color:#CBD5E1_transparent]"
              >
                {minuteOptions.map((m) => {
                  const active = minute === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={active}
                      onClick={() => selectMinute(m)}
                      className={cn(
                        "flex h-8 w-full items-center justify-center rounded-[6px] text-[13px] tabular-nums transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] max-sm:min-h-9 cursor-pointer",
                        active
                          ? "bg-[#DE896A] font-semibold text-white"
                          : "font-normal text-[#142B49] hover:bg-[#FDF3F0] hover:text-[#8C4438]"
                      )}
                    >
                      {m}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* AM / PM */}
            <div className="w-[54px] shrink-0">
              <p className="mb-1 px-1 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64748B]">
                Period
              </p>
              <div className="space-y-1">
                {(["AM", "PM"] as const).map((period) => {
                  const active = meridiem === period;
                  return (
                    <button
                      key={period}
                      type="button"
                      aria-pressed={active}
                      onClick={() => selectMeridiem(period)}
                      className={cn(
                        "flex h-9 w-full items-center justify-center rounded-[6px] border text-[12.5px] font-medium transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] max-sm:min-h-10 cursor-pointer",
                        active
                          ? "border-[#DE896A] bg-[#FDF3F0] text-[#8C4438]"
                          : "border-[#E5E7EB] bg-white text-[#475569] hover:border-[#CBD5E1] hover:text-[#142B49]"
                      )}
                    >
                      {period}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-[#F1F5F9] pt-2">
            {clearable && value ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  onChange("");
                  setOpen(false);
                }}
                className="h-7 px-2 text-[12px] font-medium text-[#64748B] hover:text-[#8C4438]"
              >
                <X className="mr-1 h-3 w-3" aria-hidden="true" />
                Clear
              </Button>
            ) : (
              <span className="text-[11.5px] text-[#64748B] tabular-nums">
                {formatted || "Pick a time"}
              </span>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setOpen(false)}
              className="h-7 px-2.5 text-[12px] font-medium"
            >
              Done
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
