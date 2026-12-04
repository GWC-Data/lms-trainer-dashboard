"use client";

import * as React from "react";
import { ChevronDown, Clock, X } from "lucide-react";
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
  /** Extra classes for the field (e.g. a different height). */
  className?: string;
  /** Where the clock icon sits; the default is the left edge. */
  iconPosition?: "left" | "right";
}

type Segment = "hour" | "minute" | "meridiem";

const HOURS_12 = Array.from({ length: 12 }, (_, i) => String(i + 1));
const BASE_MINUTES = Array.from({ length: 12 }, (_, i) => pad(i * 5));
const MERIDIEMS = ["AM", "PM"] as const;

/**
 * Single outlined time field showing "09 : 00 AM". Hour, minute and AM/PM are separate segments; each opens its own
 * compact list directly below it (shadcn Popover: click-outside and Escape dismiss, keyboard navigable).
 * Emits and consumes 24-hour "HH:MM" strings, so Attendance and Assignments keep their wire format.
 */
export function TimeInput({
  id,
  value,
  onChange,
  disabled = false,
  invalid = false,
  describedBy,
  label,
  placeholder,
  clearable = false,
  className,
  iconPosition = "left",
}: TimeInputProps) {
  const [openSeg, setOpenSeg] = React.useState<Segment | null>(null);

  const match = /^(\d{1,2}):(\d{2})/.exec(value);
  const h24 = match ? Number(match[1]) : null;
  const minute = match ? match[2] : "";
  const meridiem: "AM" | "PM" | "" = h24 === null ? "" : h24 >= 12 ? "PM" : "AM";
  const hour12 = h24 === null ? "" : String(h24 % 12 === 0 ? 12 : h24 % 12);

  // Every 5 minutes, plus the stored minute when it is not on that grid (minute precision is never lost).
  const minuteOptions = React.useMemo(
    () => (minute && !BASE_MINUTES.includes(minute) ? [...BASE_MINUTES, minute].sort() : BASE_MINUTES),
    [minute]
  );

  const emit = (h: string, m: string, mer: "AM" | "PM") => {
    const base = Number(h) % 12;
    onChange(`${pad(mer === "PM" ? base + 12 : base)}:${m}`);
  };
  const pick = (seg: Segment, option: string) => {
    if (seg === "hour") emit(option, minute || "00", meridiem || "AM");
    else if (seg === "minute") emit(hour12 || "12", option, meridiem || "AM");
    else emit(hour12 || "12", minute || "00", option as "AM" | "PM");
  };

  const optionsOf = (seg: Segment): readonly string[] => (seg === "hour" ? HOURS_12 : seg === "minute" ? minuteOptions : MERIDIEMS);
  const currentOf = (seg: Segment) => (seg === "hour" ? hour12 : seg === "minute" ? minute : meridiem);

  // ArrowUp / ArrowDown on a closed segment steps its value without opening the list.
  const step = (seg: Segment, dir: 1 | -1) => {
    const options = optionsOf(seg);
    const at = options.indexOf(currentOf(seg));
    const next = at < 0 ? (dir === 1 ? 0 : options.length - 1) : (at + dir + options.length) % options.length;
    pick(seg, options[next]);
  };

  const segmentButton = (seg: Segment, text: string, buttonId?: string) => {
    const options = optionsOf(seg);
    const selected = currentOf(seg);
    const segName = seg === "meridiem" ? "AM or PM" : seg;
    return (
      <Popover open={openSeg === seg} onOpenChange={(next) => setOpenSeg(next ? seg : null)}>
        <PopoverTrigger asChild>
          <button
            id={buttonId}
            type="button"
            disabled={disabled}
            aria-label={`${label}, ${segName}${selected ? `: ${selected}` : ""}`}
            aria-haspopup="listbox"
            aria-describedby={describedBy}
            onKeyDown={(e) => {
              if (disabled) return;
              if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                e.preventDefault();
                step(seg, e.key === "ArrowDown" ? 1 : -1);
              } else if ((e.key === "Backspace" || e.key === "Delete") && clearable && value) {
                e.preventDefault();
                onChange("");
              }
            }}
            className={cn(
              "inline-flex h-7 cursor-pointer items-center rounded-[4px] px-1 text-[14px] tabular-nums transition-colors duration-100 hover:bg-[#FDF3F0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]/60 disabled:cursor-not-allowed max-sm:text-base",
              openSeg === seg && "bg-[#FDF3F0] text-[#8C4438]",
              selected ? "text-[#142B49]" : "text-[#64748B]"
            )}
          >
            {text}
            {seg === "meridiem" && (
              <ChevronDown
                className={cn("ml-1 h-3.5 w-3.5 text-[#64748B] transition-transform duration-150 motion-reduce:transition-none", openSeg === seg && "rotate-180")}
                aria-hidden="true"
              />
            )}
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          sideOffset={4}
          collisionPadding={8}
          data-select-portal="true"
          // Focus lands on the selected option so the list can be driven from the keyboard.
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            const list = (e.currentTarget as HTMLElement).querySelector<HTMLElement>('[role="listbox"]');
            const active = list?.querySelector<HTMLElement>('[aria-selected="true"]') ?? list?.querySelector<HTMLElement>('[role="option"]');
            if (list && active) {
              list.scrollTop = active.offsetTop - list.clientHeight / 2 + active.clientHeight / 2;
              active.focus({ preventScroll: true });
            }
          }}
          className="w-[68px] rounded-[8px] border border-[#E5E7EB] bg-white p-1 shadow-[0_6px_18px_rgba(16,39,71,0.10)]"
        >
          <div
            role="listbox"
            aria-label={`${label} ${segName}`}
            className="relative max-h-[188px] space-y-0.5 overflow-y-auto [scrollbar-width:thin] [scrollbar-color:#CBD5E1_transparent]"
            onKeyDown={(e) => {
              const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role="option"]'));
              const at = items.indexOf(document.activeElement as HTMLElement);
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                items[Math.min(items.length - 1, Math.max(0, at + (e.key === "ArrowDown" ? 1 : -1)))]?.focus();
              } else if (e.key === "Home" || e.key === "End") {
                e.preventDefault();
                items[e.key === "Home" ? 0 : items.length - 1]?.focus();
              }
            }}
          >
            {options.map((option) => {
              const active = selected === option;
              return (
                <button
                  key={option}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => {
                    pick(seg, option);
                    setOpenSeg(null);
                  }}
                  className={cn(
                    "flex h-8 w-full cursor-pointer items-center justify-center rounded-[6px] text-[13px] tabular-nums transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]/60",
                    active ? "bg-[#FDF3F0] font-semibold text-[#8C4438]" : "text-[#142B49] hover:bg-[#F8FAFC]"
                  )}
                >
                  {seg === "hour" ? pad(Number(option)) : option}
                </button>
              );
            })}
          </div>
        </PopoverContent>
      </Popover>
    );
  };

  const hasValue = Boolean(value);
  const empty = placeholder ?? "Time";

  return (
    <div
      role="group"
      aria-label={label}
      data-invalid={invalid ? "true" : undefined}
      className={cn(
        "flex h-9 w-full min-w-0 items-center gap-0.5 rounded-[6px] border border-[#E5E7EB] bg-white pl-2.5 pr-1.5 transition-colors duration-150 hover:border-[#CBD5E1] focus-within:border-[#DE896A] focus-within:ring-2 focus-within:ring-[#DE896A]/15 max-sm:min-h-11",
        openSeg && "border-[#DE896A] ring-2 ring-[#DE896A]/15",
        invalid && "border-destructive focus-within:border-destructive focus-within:ring-destructive/20",
        disabled && "cursor-not-allowed opacity-50 hover:border-[#E5E7EB]",
        className
      )}
    >
      {iconPosition === "left" && <Clock className="mr-1.5 h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />}
      {hasValue || openSeg ? (
        <>
          {segmentButton("hour", hour12 ? pad(Number(hour12)) : "--", id)}
          <span aria-hidden="true" className="text-[13px] text-[#64748B]">
            :
          </span>
          {segmentButton("minute", minute || "--")}
          <span className="ml-auto" />
          {segmentButton("meridiem", meridiem || "--")}
        </>
      ) : (
        // Nothing chosen yet: a single placeholder that opens the hour list (a first pick defaults to :00 AM).
        <>
          {segmentButton("hour", empty, id)}
          <span className="ml-auto" />
        </>
      )}
      {clearable && hasValue && !disabled && (
        <button
          type="button"
          aria-label={`Clear ${label}`}
          onClick={() => onChange("")}
          className="ml-1 flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-[4px] text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#142B49] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]/60"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}
      {iconPosition === "right" && <Clock className="ml-1.5 mr-1 h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />}
    </div>
  );
}
