"use client";

import { useMemo, useState } from "react";
import { ChevronDown, X } from "lucide-react";
import { CheckboxIndicator } from "@/components/ui/checkbox";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export interface MultiSelectOption {
  value: string;
  label: string;
  description?: string;
  /** Options sharing a group are listed under one heading with a select-all toggle. */
  group?: string;
  disabled?: boolean;
  /** Small status chip shown after the label (e.g. "Active"). */
  badge?: string;
}

/**
 * Searchable multi-select (Popover + Command) with optional grouped options, a global "Select all" and a
 * per-group select-all. Shows a compact summary in the trigger instead of a wall of chips.
 */
export function MultiSelect({
  id,
  values,
  options,
  onChange,
  placeholder = "Select...",
  searchPlaceholder = "Search...",
  emptyText = "No matches found.",
  summary,
  disabled,
  invalid,
  describedBy,
  className,
  allLabel = "Select all",
  chipMode = false,
}: {
  id?: string;
  values: string[];
  options: MultiSelectOption[];
  onChange: (values: string[]) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  /** Trigger text when something is selected; defaults to the option label or "N selected". */
  summary?: (selected: MultiSelectOption[]) => string;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
  /** Extra classes for the trigger button (e.g. a different height). */
  className?: string;
  allLabel?: string;
  /** Render selected options inline as removable brand-tinted chips inside the trigger. */
  chipMode?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const selectedSet = useMemo(() => new Set(values), [values]);
  const selected = useMemo(() => options.filter((o) => selectedSet.has(o.value)), [options, selectedSet]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => `${o.label} ${o.group ?? ""} ${o.description ?? ""}`.toLowerCase().includes(q));
  }, [options, query]);

  const groups = useMemo(() => {
    const map = new Map<string, MultiSelectOption[]>();
    for (const o of visible) {
      const key = o.group ?? "";
      const list = map.get(key) ?? [];
      list.push(o);
      map.set(key, list);
    }
    return [...map.entries()];
  }, [visible]);

  const enabledVisible = visible.filter((o) => !o.disabled);
  const allVisibleSelected = enabledVisible.length > 0 && enabledVisible.every((o) => selectedSet.has(o.value));

  const toggle = (value: string) =>
    onChange(selectedSet.has(value) ? values.filter((v) => v !== value) : [...values, value]);

  const toggleMany = (items: MultiSelectOption[]) => {
    const ids = items.filter((o) => !o.disabled).map((o) => o.value);
    const every = ids.length > 0 && ids.every((v) => selectedSet.has(v));
    if (every) onChange(values.filter((v) => !ids.includes(v)));
    else onChange([...new Set([...values, ...ids])]);
  };

  const triggerText =
    selected.length === 0
      ? placeholder
      : summary
        ? summary(selected)
        : selected.length === 1
          ? selected[0].label
          : `${selected.length} selected`;

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (disabled) return;
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <PopoverTrigger asChild>
        {chipMode ? (
          <div
            id={id}
            role="combobox"
            tabIndex={disabled ? -1 : 0}
            aria-controls=""
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-disabled={disabled}
            aria-describedby={describedBy}
            onKeyDown={(e) => {
              if (!disabled && (e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) {
                e.preventDefault();
                setOpen((prev) => !prev);
              }
            }}
            className={cn(
              "flex min-h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-[6px] border bg-white px-2.5 py-1.5 text-left text-[14px] text-[#142B49] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]",
              disabled && "cursor-not-allowed bg-[#F8FAFC] text-[#64748B]",
              invalid ? "border-destructive" : open ? "border-[#DE896A]" : "border-[#CBD5E1] hover:border-[#94A3B8]",
              className
            )}
          >
            {selected.length === 0 ? (
              <span className="min-w-0 truncate px-0.5 text-[#64748B]">{placeholder}</span>
            ) : (
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                {selected.map((o) => (
                  <span
                    key={o.value}
                    className="inline-flex max-w-full items-center gap-1 rounded-[5px] bg-[#FDF3F0] px-2 py-0.5 text-[12.5px] font-medium text-[#B45339]"
                  >
                    <span className="truncate">{o.label}</span>
                    {!disabled && !o.disabled && (
                      <button
                        type="button"
                        aria-label={`Remove ${o.label}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggle(o.value);
                        }}
                        className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full text-[#B45339]/75 transition-colors hover:bg-[#DE896A]/20 hover:text-[#8C4438] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#DE896A]"
                      >
                        <X className="h-3 w-3" aria-hidden="true" />
                      </button>
                    )}
                  </span>
                ))}
              </div>
            )}
            <ChevronDown
              className={cn("h-4 w-4 shrink-0 text-[#64748B] transition-transform duration-150", open && "rotate-180")}
              aria-hidden="true"
            />
          </div>
        ) : (
          <button
            id={id}
            type="button"
            disabled={disabled}
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-describedby={describedBy}
            className={cn(
              "flex h-9 w-full items-center justify-between gap-2 rounded-[6px] border bg-white px-3 text-left text-[14px] text-[#142B49] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] disabled:cursor-not-allowed disabled:bg-[#F8FAFC] disabled:text-[#64748B] max-sm:min-h-11",
              invalid ? "border-destructive" : open ? "border-[#DE896A]" : "border-[#CBD5E1] hover:border-[#94A3B8]",
              className
            )}
          >
            <span className={cn("min-w-0 truncate", selected.length === 0 && "text-[#64748B]")}>{triggerText}</span>
            <ChevronDown
              className={cn("h-4 w-4 shrink-0 text-[#64748B] transition-transform duration-150", open && "rotate-180")}
              aria-hidden="true"
            />
          </button>
        )}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] min-w-[280px] p-0">
        <Command>
          <CommandInput
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
          />
          <CommandList role="listbox" aria-multiselectable="true" className="max-h-[300px]">
            {visible.length === 0 ? (
              <CommandEmpty>{emptyText}</CommandEmpty>
            ) : (
              <>
                {enabledVisible.length > 1 && (
                  <CommandItem onSelect={() => toggleMany(visible)} className="border-b border-[#F1F5F9] font-medium">
                    <CheckboxIndicator
                      checked={allVisibleSelected}
                      indeterminate={!allVisibleSelected && enabledVisible.some((o) => selectedSet.has(o.value))}
                    />
                    <span>{query ? `${allLabel} (matching)` : allLabel}</span>
                  </CommandItem>
                )}
                {groups.map(([group, items]) => {
                  const enabled = items.filter((o) => !o.disabled);
                  const every = enabled.length > 0 && enabled.every((o) => selectedSet.has(o.value));
                  return (
                    <CommandGroup key={group || "_"} heading={group || undefined}>
                      {group && enabled.length > 1 && (
                        <CommandItem
                          onSelect={() => toggleMany(items)}
                          className="py-1.5 text-[12px] font-medium text-[#8C4438]"
                        >
                          <CheckboxIndicator
                            checked={every}
                            indeterminate={!every && enabled.some((o) => selectedSet.has(o.value))}
                          />
                          <span>All in {group}</span>
                        </CommandItem>
                      )}
                      {items.map((o) => (
                        <CommandItem
                          key={o.value}
                          role="option"
                          aria-selected={selectedSet.has(o.value)}
                          disabled={o.disabled}
                          selected={selectedSet.has(o.value)}
                          onSelect={() => toggle(o.value)}
                          className={cn(group && "pl-5", o.disabled && "cursor-not-allowed opacity-50")}
                        >
                          <CheckboxIndicator checked={selectedSet.has(o.value)} disabled={o.disabled} />
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span className="break-words font-medium">{o.label}</span>
                              {o.badge && (
                                <span className="inline-flex h-[18px] items-center rounded-[4px] border border-[#E5E7EB] bg-[#F8FAFC] px-1.5 text-[11px] font-medium leading-none text-[#475569]">
                                  {o.badge}
                                </span>
                              )}
                            </span>
                            {o.description && <span className="block text-[12px] text-[#64748B]">{o.description}</span>}
                          </span>
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  );
                })}
              </>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
