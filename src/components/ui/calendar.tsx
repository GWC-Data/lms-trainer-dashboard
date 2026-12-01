"use client";

import * as React from "react";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { DayPicker, type DropdownProps } from "react-day-picker";
import { cn } from "@/lib/utils";

export type CalendarProps = React.ComponentProps<typeof DayPicker>;

/**
 * Custom single-element dropdown for react-day-picker v8.
 * Replaces the built-in Dropdown (which renders both a native <select> and a
 * separate visible caption_label div when react-day-picker/dist/style.css is not imported).
 */
function CalendarDropdown({
  value,
  onChange,
  children,
  name,
  "aria-label": ariaLabel,
  className,
}: DropdownProps) {
  return (
    <div className={cn("relative inline-flex items-center", className)}>
      <select
        name={name}
        aria-label={ariaLabel}
        value={value}
        onChange={onChange}
        className="h-7 appearance-none rounded-[6px] border border-[#E5E7EB] bg-white pl-2 pr-6 text-[13px] font-medium leading-4 text-[#141413] transition-colors duration-150 hover:border-[#CBD5E1] focus-visible:border-primary-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/20 cursor-pointer"
      >
        {children}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-1.5 h-3.5 w-3.5 text-[#64748B]"
        aria-hidden="true"
      />
    </div>
  );
}

/** shadcn/ui Calendar (react-day-picker v8) mapped to Trainer Portal tokens. */
function Calendar({ className, classNames, showOutsideDays = true, ...props }: CalendarProps) {
  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      className={cn("w-full p-3", className)}
      classNames={{
        months: "flex flex-col gap-3",
        month: "w-full space-y-2.5",
        caption: "relative flex h-8 items-center justify-center px-8",
        caption_label: "text-[13px] font-semibold leading-4 text-[#142B49]",
        caption_dropdowns: "flex items-center justify-center gap-1.5",
        dropdown_month: "relative inline-flex items-center",
        dropdown_year: "relative inline-flex items-center",
        vhidden: "sr-only",
        nav: "pointer-events-none absolute inset-x-0 top-1/2 flex -translate-y-1/2 items-center justify-between",
        nav_button:
          "pointer-events-auto inline-flex h-7 w-7 items-center justify-center rounded-[6px] border border-[#E5E7EB] bg-white text-[#475569] transition-colors duration-150 hover:border-[#CBD5E1] hover:bg-primary-50 hover:text-primary-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 disabled:pointer-events-none disabled:opacity-40 cursor-pointer",
        nav_button_previous: "",
        nav_button_next: "",
        table: "w-full border-collapse",
        head_row: "grid grid-cols-7",
        head_cell:
          "flex h-7 items-center justify-center text-[11.5px] font-medium leading-4 text-[#64748B]",
        row: "mt-1 grid grid-cols-7",
        cell: "relative flex h-[34px] items-center justify-center p-0 text-center focus-within:relative focus-within:z-20 max-sm:h-9",
        day: "inline-flex h-[34px] w-[34px] items-center justify-center rounded-[6px] p-0 text-[13px] font-medium text-[#141413] tabular-nums transition-colors duration-100 hover:bg-primary-50 hover:text-primary-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-1 aria-selected:opacity-100 max-sm:h-9 max-sm:w-9 cursor-pointer",
        day_selected:
          "bg-primary-500 text-white hover:bg-primary-700 hover:text-white focus:bg-primary-500 focus:text-white",
        day_range_start:
          "bg-primary-500 text-white hover:bg-primary-700 hover:text-white rounded-l-[6px] rounded-r-none",
        day_range_end:
          "bg-primary-500 text-white hover:bg-primary-700 hover:text-white rounded-r-[6px] rounded-l-none",
        day_range_middle:
          "!bg-primary-50 !text-primary-900 hover:!bg-primary-100 hover:!text-primary-900 rounded-none",
        day_today: "border border-primary-500/70 font-semibold text-primary-900",
        day_outside: "font-normal text-[#94A3B8]/70",
        day_disabled:
          "cursor-not-allowed font-normal text-[#CBD5E1] hover:bg-transparent hover:text-[#CBD5E1]",
        day_hidden: "invisible",
        ...classNames,
      }}
      components={{
        Dropdown: CalendarDropdown,
        IconLeft: () => <ChevronLeft className="h-4 w-4" aria-hidden="true" />,
        IconRight: () => <ChevronRight className="h-4 w-4" aria-hidden="true" />,
      }}
      {...props}
    />
  );
}
Calendar.displayName = "Calendar";

export { Calendar };
