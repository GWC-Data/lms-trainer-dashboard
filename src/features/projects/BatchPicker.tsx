"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronDown, Search, X } from "lucide-react";
import { CheckboxIndicator } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export interface BatchPickerOption {
  value: string;
  label: string;
  trainees: number;
  status?: string;
}

const plural = (n: number, one: string, many: string) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

/**
 * Batch dropdown for the assign-project dialog: summary chip in the trigger, a panel with search, a tri-state
 * "Select all eligible batches", rows (name, trainee count, status) and a "N batches · M trainees selected" footer.
 * Rows are single buttons with a presentational checkbox span (no nested buttons).
 */
export function BatchPicker({
  id,
  values,
  options,
  onChange,
  disabled,
  invalid,
  describedBy,
  placeholder = "Select batches",
  emptyText = "No active or upcoming batches.",
}: {
  id?: string;
  values: string[];
  options: BatchPickerOption[];
  onChange: (values: string[]) => void;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
  placeholder?: string;
  emptyText?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  useEffect(() => {
    if (!open) setQuery("");
  }, [open]);

  const chosen = useMemo(() => new Set(values), [values]);
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options;
  }, [options, query]);
  const allSelected = options.length > 0 && options.every((o) => chosen.has(o.value));
  const some = options.some((o) => chosen.has(o.value));
  const selected = options.filter((o) => chosen.has(o.value));
  const trainees = selected.reduce((sum, o) => sum + o.trainees, 0);

  const toggle = (value: string) => onChange(chosen.has(value) ? values.filter((v) => v !== value) : [...values, value]);
  const toggleAll = () => onChange(allSelected ? values.filter((v) => !options.some((o) => o.value === v)) : Array.from(new Set([...values, ...options.map((o) => o.value)])));

  const row = "flex w-full cursor-pointer items-center gap-3 rounded-[6px] px-1.5 text-left transition-colors hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:bg-[#F8FAFC] focus-visible:ring-2 focus-visible:ring-[#DE896A]/50";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <div
          id={id}
          role="combobox"
          tabIndex={disabled ? -1 : 0}
          aria-expanded={open}
          aria-controls={`${id ?? "batch-picker"}-list`}
          aria-haspopup="listbox"
          aria-disabled={disabled || undefined}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          onKeyDown={(e) => {
            if (disabled) return;
            if (e.key === "Enter" || e.key === " " || e.key === "ArrowDown") {
              e.preventDefault();
              setOpen(true);
            }
          }}
          className={cn(
            "flex h-[38px] w-full min-w-0 cursor-pointer items-center justify-between gap-2 rounded-[6px] border bg-white px-3 text-[13px] transition-colors hover:border-[#CBD5E1] focus-visible:outline-none focus-visible:border-[#DE896A] focus-visible:ring-2 focus-visible:ring-[#DE896A]/15",
            open && "border-[#DE896A] ring-2 ring-[#DE896A]/15",
            invalid ? "border-destructive" : "border-[#E5E7EB]",
            disabled && "cursor-not-allowed opacity-50"
          )}
        >
          {selected.length > 0 ? (
            <span className="inline-flex max-w-full items-center gap-1 rounded-[6px] bg-[#FFF1EA] py-0.5 pl-2 pr-1 text-[13px] text-[#B5532F]">
              <span className="truncate">{plural(selected.length, "batch", "batches")} selected</span>
              <span
                role="button"
                tabIndex={-1}
                aria-label="Clear selected batches"
                onClick={(e) => {
                  e.stopPropagation();
                  onChange(values.filter((v) => !options.some((o) => o.value === v)));
                }}
                className="flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] hover:bg-[#FBD5C5]"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </span>
            </span>
          ) : (
            <span className="truncate text-[#9CA3AF]">{placeholder}</span>
          )}
          <ChevronDown className={cn("h-4 w-4 shrink-0 text-[#64748B] transition-transform duration-150 motion-reduce:transition-none", open && "rotate-180")} aria-hidden="true" />
        </div>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] min-w-[260px] rounded-[8px] p-2.5 shadow-sm" data-select-portal="true">
        <label className="relative block">
          <span className="sr-only">Search batches</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" aria-hidden="true" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search batches..."
            className="h-9 w-full rounded-[6px] border border-[#E5E7EB] bg-white pl-9 pr-3 text-[13px] text-[#142B49] placeholder:text-[#9CA3AF] focus:border-[#DE896A] focus:outline-none focus:ring-2 focus:ring-[#DE896A]/15"
          />
        </label>
        {options.length === 0 ? (
          <p className="px-1 py-4 text-center text-[13px] text-[#64748B]">{emptyText}</p>
        ) : (
          <>
            <button type="button" role="checkbox" aria-checked={allSelected ? true : some ? "mixed" : false} onClick={toggleAll} className={cn(row, "mt-2 h-9")}>
              <CheckboxIndicator checked={allSelected} indeterminate={!allSelected && some} />
              <span className="text-[13px] font-semibold text-[#142B49]">Select all eligible batches</span>
            </button>
            <div className="my-2 border-t border-[#E5E7EB]" />
            <ul id={`${id ?? "batch-picker"}-list`} role="listbox" aria-multiselectable="true" aria-label="Batches" className="max-h-[236px] space-y-0.5 overflow-y-auto [scrollbar-width:thin]">
              {visible.map((o) => (
                <li key={o.value} role="presentation">
                  <button type="button" role="option" aria-selected={chosen.has(o.value)} onClick={() => toggle(o.value)} className={cn(row, "min-h-[46px] py-1.5")}>
                    <CheckboxIndicator checked={chosen.has(o.value)} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold leading-[18px] text-[#142B49]">{o.label}</span>
                      <span className="block text-[12px] leading-4 text-[#64748B]">{plural(o.trainees, "trainee", "trainees")}</span>
                    </span>
                    {o.status && <span className="shrink-0 pr-1 text-[12px] text-[#64748B]">{o.status}</span>}
                  </button>
                </li>
              ))}
              {visible.length === 0 && <li className="px-1 py-3 text-center text-[13px] text-[#64748B]">No batches match your search.</li>}
            </ul>
            <div className="my-2 border-t border-[#E5E7EB]" />
            <div className="flex items-center justify-between gap-2 px-1">
              <span className="text-[12px] tabular-nums text-[#64748B]" aria-live="polite">
                {plural(selected.length, "batch", "batches")} · {plural(trainees, "trainee", "trainees")} selected
              </span>
              <button type="button" onClick={() => setOpen(false)} className="cursor-pointer rounded-[4px] px-1 text-[13px] font-semibold text-[#DE896A] hover:text-[#B5532F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]/50">
                Done
              </button>
            </div>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}
