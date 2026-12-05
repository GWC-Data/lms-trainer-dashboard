"use client";

import { useMemo, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export interface SearchableOption {
  value: string;
  label: string;
}

/** Single-select Popover + Command combobox with type-ahead search. */
export function SearchableSelect({
  id,
  value,
  options,
  onValueChange,
  placeholder = "Select...",
  searchPlaceholder = "Search...",
  emptyText = "No matches found.",
  disabled,
  invalid,
  describedBy,
  className,
}: {
  id?: string;
  value: string;
  options: SearchableOption[];
  onValueChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
  /** Extra classes for the trigger button (e.g. a different height). */
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const selected = options.find((o) => o.value === value);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options;
  }, [options, query]);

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
          <span className={cn("min-w-0 truncate", !selected && "text-[#64748B]")}>
            {selected ? selected.label : placeholder}
          </span>
          <ChevronDown
            className={cn("h-4 w-4 shrink-0 text-[#64748B] transition-transform duration-150", open && "rotate-180")}
            aria-hidden="true"
          />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] min-w-[240px] p-0">
        <Command>
          <CommandInput
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
          />
          <CommandList role="listbox">
            {filtered.length === 0 ? (
              <CommandEmpty>{emptyText}</CommandEmpty>
            ) : (
              <CommandGroup>
                {filtered.map((o) => (
                  <CommandItem
                    key={o.value}
                    selected={o.value === value}
                    onSelect={() => {
                      onValueChange(o.value);
                      setOpen(false);
                      setQuery("");
                    }}
                  >
                    <span className="min-w-0 flex-1 break-words font-medium">{o.label}</span>
                    {o.value === value && (
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#DE896A]" aria-hidden="true" />
                    )}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
