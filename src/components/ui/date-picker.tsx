"use client";
import * as React from "react";
import { CalendarDays, X } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { formatDateOnly } from "@/lib/dateOnly";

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
}: DatePickerProps) {
  const [open, setOpen] = React.useState(false);
  const selected = ymdToDate(value);
  const minDate = min ? ymdToDate(min) : undefined;
  const maxDate = max ? ymdToDate(max) : undefined;
  const isInvalid = Boolean(invalid ?? error);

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
              "flex h-control w-full items-center justify-between gap-2 rounded-lg border border-input bg-card px-3 text-left text-control transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
              isInvalid && "border-destructive focus-visible:ring-destructive",
              !selected && "text-muted-foreground"
            )}
          >
            <span className="truncate tabular-nums">{selected ? formatDateOnly(value) || value : placeholder}</span>
            <CalendarDays className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </button>
        </PopoverTrigger>
        <PopoverContent>
          <Calendar
            mode="single"
            selected={selected}
            defaultMonth={selected ?? minDate}
            onSelect={(date) => { if (date) { onChange(dateToYmd(date)); setOpen(false); } }}
            disabled={[...(minDate ? [{ before: minDate }] : []), ...(maxDate ? [{ after: maxDate }] : [])]}
            captionLayout="dropdown-buttons"
            fromYear={new Date().getFullYear() - 1}
            toYear={new Date().getFullYear() + 6}
            initialFocus
          />
        </PopoverContent>
      </Popover>
      {clearable && value && (
        <button type="button" onClick={() => onChange("")} aria-label="Clear date" className="flex h-control w-10 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
