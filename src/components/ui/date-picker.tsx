"use client";

import * as React from "react";
import { CalendarDays, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { dateOnly, formatDateOnly } from "@/lib/dateOnly";
import styles from "./date-picker.module.css";

/** "YYYY-MM-DD" to a local-midnight Date: a calendar day, never shifted by the browser zone. */
export const ymdToDate = (ymd: string): Date | undefined => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : undefined;
};

export const dateToYmd = (date: Date): string => {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

export interface DatePickerProps {
  id?: string;
  value: string; // YYYY-MM-DD or ""
  onChange: (value: string) => void;
  placeholder?: string;
  /** Inclusive bounds as YYYY-MM-DD; days outside are disabled. */
  min?: string;
  max?: string;
  clearable?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  error?: boolean;
  describedBy?: string;
  /** Extra classes for the trigger (e.g. a different height). */
  className?: string;
}

/** Date-only picker (shadcn Popover + Calendar), shown as 25 Nov 2026. */
export function DatePicker({
  id,
  value,
  onChange,
  placeholder = "Select a date",
  min,
  max,
  clearable = false,
  disabled,
  invalid,
  error,
  describedBy,
  className,
}: DatePickerProps) {
  const [open, setOpen] = React.useState(false);
  const selected = ymdToDate(value);
  const minDate = min ? ymdToDate(min) : undefined;
  const maxDate = max ? ymdToDate(max) : undefined;
  const isInvalid = Boolean(invalid ?? error);

  const todayYmd = dateOnly(new Date());
  const todayDate = ymdToDate(todayYmd);
  const canSelectToday = (!min || todayYmd >= min) && (!max || todayYmd <= max);

  const [viewMonth, setViewMonth] = React.useState<Date | undefined>(
    () => selected ?? minDate ?? todayDate
  );

  React.useEffect(() => {
    if (open) {
      setViewMonth(selected ?? minDate ?? todayDate);
    }
    // Sync displayed month when popover opens without fighting month navigation while open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const currentYear = new Date().getFullYear();
  const fromYear = minDate ? Math.min(currentYear - 1, minDate.getFullYear()) : currentYear - 1;
  const toYear = maxDate ? Math.max(currentYear + 6, maxDate.getFullYear()) : currentYear + 6;

  return (
    <div className="flex items-center gap-1">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            id={id}
            type="button"
            disabled={disabled}
            aria-describedby={describedBy}
            data-invalid={isInvalid ? "true" : undefined}
            className={cn(
              "flex h-9 w-full min-w-0 items-center justify-between gap-2 rounded-[6px] border border-[#E5E7EB] bg-white px-3 text-left text-[13px] font-normal text-[#142B49] max-sm:min-h-11 max-sm:text-base transition-colors duration-150 hover:border-[#CBD5E1] focus-visible:outline-none focus-visible:border-[#DE896A] focus-visible:ring-2 focus-visible:ring-[#DE896A]/15 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer",
              open && "border-[#DE896A] ring-2 ring-[#DE896A]/15",
              isInvalid && "border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20",
              !selected && "text-[#64748B]",
              className
            )}
          >
            <span className="min-w-0 flex-1 truncate tabular-nums">
              {selected ? formatDateOnly(value) || value : placeholder}
            </span>
            <CalendarDays className="h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
          </button>
        </PopoverTrigger>

        <PopoverContent
          align="start"
          sideOffset={6}
          collisionPadding={8}
          data-select-portal="true"
          className={cn(
            styles.popoverEnter,
            "w-[min(calc(100vw-1rem),292px)] overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white p-0 shadow-[0_10px_28px_rgba(16,39,71,0.12)]"
          )}
        >
          <Calendar
            mode="single"
            selected={selected}
            month={viewMonth}
            onMonthChange={setViewMonth}
            onSelect={(date) => {
              if (date) {
                onChange(dateToYmd(date));
                setOpen(false);
              }
            }}
            disabled={[
              ...(minDate ? [{ before: minDate }] : []),
              ...(maxDate ? [{ after: maxDate }] : []),
            ]}
            captionLayout="dropdown-buttons"
            fromYear={fromYear}
            toYear={toYear}
            initialFocus
          />

          <div className="flex items-center justify-between gap-2 border-t border-[#F1F5F9] bg-[#FDF3F0]/60 px-3 py-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={!canSelectToday}
              onClick={() => {
                onChange(todayYmd);
                setOpen(false);
              }}
              className="h-7 px-2 text-[12px] font-medium text-[#8C4438] hover:bg-[#FDF3F0] hover:text-[#3F1C16] disabled:opacity-40"
            >
              Today
            </Button>

            {clearable ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={!value}
                onClick={() => {
                  onChange("");
                  setOpen(false);
                }}
                className="h-7 px-2 text-[12px] font-medium text-[#64748B] hover:text-[#142B49] disabled:opacity-40"
              >
                Clear
              </Button>
            ) : (
              <span className="text-[11.5px] text-[#64748B] tabular-nums">
                {selected ? formatDateOnly(value) : "Pick a date"}
              </span>
            )}
          </div>
        </PopoverContent>
      </Popover>

      {clearable && value && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Clear date"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] text-[#64748B] transition-colors hover:bg-[#FDF3F0] hover:text-[#DE896A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] max-sm:min-h-11 max-sm:min-w-11 cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
