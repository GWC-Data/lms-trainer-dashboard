"use client";

import { useMemo, useState } from "react";
import { Building2, Check, ChevronDown } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { DropdownSelect, type DropdownOption } from "@/components/ui/Select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export interface PanelBatch {
  id: string;
  name: string;
  code?: string;
}

export interface PanelInstitution {
  id: string;
  name: string;
  batches: PanelBatch[];
}

export interface BatchModuleRow {
  batchId: string;
  batchName: string;
  options: DropdownOption[];
  value: string;
}

export interface BatchAssignmentPanelProps {
  /** Eligible institutions for the chosen course, each with the trainer's own batches in it. */
  institutions: PanelInstitution[];
  selected: ReadonlySet<string>;
  /** Batches that already received the item in an earlier (partly failed) attempt. */
  added: ReadonlySet<string>;
  /** Failure message per batch from the last attempt. */
  failures: Readonly<Record<string, string>>;
  /** Single selection (Module Details dialog), instead of any number of batches. */
  single?: boolean;
  disabled?: boolean;
  /** Noun used in the empty-selection helper message (defaults to "material"). */
  noun?: string;
  /** Hide repeated institution header when only one institution is visible (already shown above). */
  hideSingleInstitutionHeader?: boolean;
  /** Optional short visibility note shown right after the single concise selection summary. */
  visibilityNote?: string;
  /** Omit the built-in footer summary when the parent card renders its own summary footer. */
  hideFooterSummary?: boolean;
  /** Optional max height class for the scrollable batch list container. */
  scrollAreaClassName?: string;
  onToggleBatch: (batchId: string, next: boolean) => void;
  onToggleInstitution: (institutionId: string, next: boolean) => void;
}

/**
 * Clean institution-grouped batch picker using Shadcn Checkbox, Command search (when large), and Tooltip.
 */
export function BatchSelectionList({
  institutions,
  selected,
  added,
  failures,
  single,
  disabled,
  noun = "material",
  hideSingleInstitutionHeader = false,
  visibilityNote,
  hideFooterSummary = false,
  scrollAreaClassName = "max-h-[280px]",
  onToggleBatch,
  onToggleInstitution,
}: BatchAssignmentPanelProps) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [batchQuery, setBatchQuery] = useState("");

  const isMultiInstitution = institutions.length > 1;
  const totalBatchesCount = institutions.reduce((n, i) => n + i.batches.length, 0);
  const batchCount = institutions.reduce((n, i) => n + i.batches.filter((b) => selected.has(b.id)).length, 0);
  const institutionCount = institutions.filter((i) => i.batches.some((b) => selected.has(b.id))).length;

  const trimmedQuery = batchQuery.trim().toLowerCase();
  const visibleGroups = useMemo(() => {
    if (!trimmedQuery) return institutions;
    return institutions
      .map((inst) => ({
        ...inst,
        batches: inst.batches.filter(
          (b) =>
            b.name.toLowerCase().includes(trimmedQuery) ||
            (b.code ? b.code.toLowerCase().includes(trimmedQuery) : false)
        ),
      }))
      .filter((inst) => inst.batches.length > 0);
  }, [institutions, trimmedQuery]);

  return (
    <div className="space-y-2">
      <div className="overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white">
        {totalBatchesCount > 5 && (
          <CommandInput
            value={batchQuery}
            onChange={(e) => setBatchQuery(e.target.value)}
            placeholder="Search batches..."
            aria-label="Search eligible batches"
          />
        )}

        <ScrollArea className={scrollAreaClassName}>
          <div className="divide-y divide-[#E5E7EB]">
            {visibleGroups.length === 0 ? (
              <div className="px-4 py-5 text-center text-[12.5px] text-[#64748B]">
                No matching batches found.
              </div>
            ) : (
              visibleGroups.map((inst) => {
                const open = inst.batches.filter((b) => !added.has(b.id));
                const chosen = open.filter((b) => selected.has(b.id)).length;
                const totalInInst = inst.batches.length;
                const showSelectAll = !single && totalInInst > 1 && open.length > 1;
                const omitGroupHeader = !isMultiInstitution && hideSingleInstitutionHeader;
                const isExpanded = !isMultiInstitution || !collapsed[inst.id];

                return (
                  <div key={inst.id} role="group" aria-label={inst.name}>
                    {omitGroupHeader ? (
                      showSelectAll ? (
                        <div className="flex items-center justify-between gap-3 border-b border-[#E5E7EB] bg-[#F8FAFC] px-3.5 py-2">
                          <span className="text-[12px] font-medium text-[#64748B]">All batches</span>
                          <div className="flex shrink-0 items-center gap-2 text-[12px] font-medium text-[#64748B]">
                            <span id={`select-all-${inst.id}`}>Select all</span>
                            <Checkbox
                              aria-labelledby={`select-all-${inst.id}`}
                              checked={chosen === open.length}
                              indeterminate={chosen > 0 && chosen < open.length}
                              disabled={disabled}
                              onCheckedChange={(next) => onToggleInstitution(inst.id, next)}
                            />
                          </div>
                        </div>
                      ) : null
                    ) : (
                      <div className="flex items-start justify-between gap-3 bg-[#F8FAFC] px-3.5 py-2.5">
                        {isMultiInstitution ? (
                          <button
                            type="button"
                            aria-expanded={isExpanded}
                            onClick={() => setCollapsed((prev) => ({ ...prev, [inst.id]: !prev[inst.id] }))}
                            className="group flex min-w-0 flex-1 items-start gap-2 rounded-[4px] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
                          >
                            <ChevronDown
                              className={cn(
                                "mt-0.5 h-4 w-4 shrink-0 text-[#64748B] transition-transform duration-150 motion-reduce:transition-none",
                                !isExpanded && "-rotate-90"
                              )}
                              aria-hidden="true"
                            />
                            <span className="min-w-0 flex-1">
                              <span className="block break-words text-[13px] font-semibold leading-snug text-[#0F172A]">
                                {inst.name}
                              </span>
                              {!isExpanded && chosen > 0 && (
                                <span className="mt-0.5 block text-[12px] font-normal leading-4 text-[#64748B]">
                                  {chosen} selected
                                </span>
                              )}
                            </span>
                          </button>
                        ) : (
                          <div className="min-w-0 flex-1">
                            <p className="break-words text-[13px] font-semibold leading-snug text-[#0F172A]">
                              {inst.name}
                            </p>
                          </div>
                        )}

                        {showSelectAll && (
                          <div className="mt-0.5 flex shrink-0 items-center gap-2 text-[12px] font-medium text-[#64748B]">
                            <span>Select all</span>
                            <Checkbox
                              aria-label={`Select all batches in ${inst.name}`}
                              checked={chosen === open.length}
                              indeterminate={chosen > 0 && chosen < open.length}
                              disabled={disabled}
                              onCheckedChange={(next) => onToggleInstitution(inst.id, next)}
                            />
                          </div>
                        )}
                      </div>
                    )}

                    {isExpanded && (
                      <ul className="divide-y divide-[#F1F5F9]">
                        {inst.batches.map((b) => {
                          const done = added.has(b.id);
                          const isSelected = selected.has(b.id);
                          const failure = failures[b.id];
                          const rowContent = (
                            <div
                              role="button"
                              tabIndex={done || disabled ? -1 : 0}
                              onClick={() => {
                                if (!done && !disabled) onToggleBatch(b.id, !isSelected);
                              }}
                              onKeyDown={(e) => {
                                if ((e.key === "Enter" || e.key === " ") && !done && !disabled) {
                                  e.preventDefault();
                                  onToggleBatch(b.id, !isSelected);
                                }
                              }}
                              className={cn(
                                "flex min-h-[38px] items-center gap-2.5 px-3.5 py-2 text-[13px] leading-snug text-[#0F172A] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#DE896A]",
                                done || isSelected ? "bg-[#FFF2ED]/65" : "bg-white hover:bg-[#F8FAFC]",
                                done || disabled ? "cursor-default" : "cursor-pointer"
                              )}
                            >
                              <span
                                className="flex shrink-0"
                                onClick={(e) => e.stopPropagation()}
                                onKeyDown={(e) => e.stopPropagation()}
                              >
                                <Checkbox
                                  aria-label={`${b.name}, ${inst.name}`}
                                  checked={done || isSelected}
                                  disabled={disabled || done}
                                  onCheckedChange={(next) => onToggleBatch(b.id, next)}
                                />
                              </span>
                              <span className="min-w-0 flex-1 break-words font-medium">{b.name}</span>
                              {done && (
                                <span className="inline-flex shrink-0 items-center gap-1 text-[12px] font-medium text-emerald-700">
                                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                  Added
                                </span>
                              )}
                            </div>
                          );

                          return (
                            <li key={b.id}>
                              {b.code ? (
                                <Tooltip>
                                  <TooltipTrigger asChild>{rowContent}</TooltipTrigger>
                                  <TooltipContent side="left" className="text-[12px]">
                                    <span className="font-medium">{b.name}</span>
                                    <span className="block text-white/80">Code: {b.code}</span>
                                  </TooltipContent>
                                </Tooltip>
                              ) : (
                                rowContent
                              )}
                              {failure && (
                                <p role="alert" className="bg-[#FDF8F6]/60 px-3.5 pb-2 pl-[38px] text-[12px] text-red-600">
                                  {failure}
                                </p>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </ScrollArea>
      </div>

      {!hideFooterSummary && (
        <div className="space-y-0.5 text-[12px] leading-4 text-[#64748B]" aria-live="polite">
          <p>
            {batchCount === 0
              ? single
                ? `Choose the batch that will see this ${noun}.`
                : `Choose one or more batches that will receive this ${noun}.`
              : `${institutionCount} ${institutionCount === 1 ? "institution" : "institutions"} · ${batchCount} ${batchCount === 1 ? "batch" : "batches"} selected`}
          </p>
          {visibilityNote && <p>{visibilityNote}</p>}
        </div>
      )}
    </div>
  );
}

/**
 * Module choice for the selected batches:
 * - Single batch: one unified Module dropdown grouping shared curriculum and that batch's own modules.
 * - Multiple batches: shared module selector plus optional per-batch overrides (hidden when none exist).
 */
export function ModuleChoice({
  loading,
  disabled,
  singleBatch,
  sharedOptions,
  sharedValue,
  onShared,
  batchRows,
  onBatchModule,
  lockedLabel,
}: {
  loading: boolean;
  disabled?: boolean;
  singleBatch?: {
    options: DropdownOption[];
    value: string;
    onChange: (value: string) => void;
  };
  sharedOptions: DropdownOption[];
  sharedValue: string;
  onShared: (value: string) => void;
  batchRows: BatchModuleRow[];
  onBatchModule: (batchId: string, value: string) => void;
  lockedLabel?: string;
}) {
  if (lockedLabel) {
    return (
      <div className="space-y-1.5">
        <span className="block text-[13px] font-medium leading-[18px] text-[#142B49]">Module</span>
        <div
          className="flex min-h-9 items-center justify-between gap-2 rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-1.5 text-[13.5px] text-[#142B49]"
          title={lockedLabel}
        >
          <span className="min-w-0 break-words font-medium">{lockedLabel}</span>
        </div>
      </div>
    );
  }

  const emptyLabel = loading ? "Loading modules..." : "No module";

  if (singleBatch) {
    return (
      <div className="space-y-1.5">
        <label htmlFor="m-module" className="block text-[13px] font-medium leading-[18px] text-[#142B49]">
          Module <span className="font-normal text-[#64748B]">(optional)</span>
        </label>
        <DropdownSelect
          id="m-module"
          disabled={disabled || loading || singleBatch.options.length === 0}
          value={singleBatch.value}
          onValueChange={singleBatch.onChange}
          placeholder={emptyLabel}
          className="h-9 rounded-[6px] bg-white text-[13.5px] max-sm:min-h-11 max-sm:text-base"
          options={[{ value: "", label: emptyLabel }, ...singleBatch.options]}
        />
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      <div className="space-y-1.5">
        <label htmlFor="m-module" className="block text-[13px] font-medium leading-[18px] text-[#142B49]">
          Shared module <span className="font-normal text-[#64748B]">(optional)</span>
        </label>
        <DropdownSelect
          id="m-module"
          disabled={disabled || loading || sharedOptions.length === 0}
          value={sharedValue}
          onValueChange={onShared}
          placeholder={emptyLabel}
          className="h-9 rounded-[6px] bg-white text-[13.5px] max-sm:min-h-11 max-sm:text-base"
          options={[{ value: "", label: emptyLabel }, ...sharedOptions]}
        />
      </div>

      {batchRows.length > 0 && (
        <div className="space-y-2 border-t border-[#F1F5F9] pt-3">
          <p className="text-[13px] font-medium leading-[18px] text-[#142B49]">
            Batch-specific overrides <span className="font-normal text-[#64748B]">(optional)</span>
          </p>
          <div className="space-y-2">
            {batchRows.map((row) => (
              <div
                key={row.batchId}
                className="grid grid-cols-1 gap-1.5 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:items-center sm:gap-2.5"
              >
                <span className="min-w-0 break-words text-[13px] font-medium text-[#142B49]">
                  {row.batchName}
                </span>
                <DropdownSelect
                  aria-label={`Module override for ${row.batchName}`}
                  disabled={disabled}
                  value={row.value}
                  onValueChange={(v) => onBatchModule(row.batchId, v)}
                  placeholder="Use shared / none"
                  className="h-9 rounded-[6px] bg-white text-[13.5px] max-sm:min-h-11 max-sm:text-base"
                  options={[{ value: "", label: "Use shared / none" }, ...row.options]}
                />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Searchable multi-select Popover + Command + Checkbox picker for picking one or more institutions under a course.
 * Automatically renders as a single auto-selected institution pill with Tooltip when only one institution exists.
 */
export function InstitutionMultiSelect({
  id,
  institutions,
  selectedIds,
  disabled,
  invalid,
  describedBy,
  onChange,
}: {
  id?: string;
  institutions: PanelInstitution[];
  selectedIds: ReadonlySet<string>;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
  onChange: (nextIds: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const filteredInstitutions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return institutions;
    return institutions.filter((inst) => inst.name.toLowerCase().includes(q));
  }, [institutions, query]);

  if (institutions.length === 1) {
    const only = institutions[0];
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <div
            id={id}
            aria-describedby={describedBy}
            className="flex min-h-9 items-center gap-2 rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-1.5 text-[13.5px] leading-snug text-[#0F172A]"
          >
            <Building2 className="h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
            <span className="min-w-0 break-words font-medium">{only.name}</span>
          </div>
        </TooltipTrigger>
        <TooltipContent side="top" className="max-w-xs text-[12px]">
          {only.name}
        </TooltipContent>
      </Tooltip>
    );
  }

  const activeInstitutions = institutions.filter((i) => selectedIds.has(i.id));
  const summaryLabel =
    activeInstitutions.length === 0
      ? "Select institutions"
      : activeInstitutions.length === 1
        ? activeInstitutions[0].name
        : activeInstitutions.length === institutions.length
          ? `All ${institutions.length} institutions selected`
          : `${activeInstitutions.length} of ${institutions.length} institutions selected`;

  const allSelected = institutions.length > 0 && activeInstitutions.length === institutions.length;
  const toggleAll = () => {
    onChange(allSelected ? [] : institutions.map((i) => i.id));
  };
  const toggleOne = (instId: string) => {
    const next = new Set(selectedIds);
    if (next.has(instId)) next.delete(instId);
    else next.add(instId);
    onChange(Array.from(next));
  };

  const triggerButton = (
    <button
      id={id}
      type="button"
      disabled={disabled}
      aria-haspopup="listbox"
      aria-expanded={open}
      aria-describedby={describedBy}
      className={cn(
        "flex h-9 max-sm:min-h-11 w-full items-center justify-between gap-2 rounded-[6px] border bg-white px-3 text-left text-[13.5px] text-[#142B49] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] disabled:cursor-not-allowed disabled:bg-[#F8FAFC] disabled:text-[#64748B]",
        invalid ? "border-destructive" : open ? "border-[#DE896A]" : "border-[#CBD5E1] hover:border-[#94A3B8]"
      )}
    >
      <span className={cn("min-w-0 truncate", activeInstitutions.length === 0 && "text-[#64748B]")}>
        {summaryLabel}
      </span>
      <ChevronDown
        className={cn(
          "h-4 w-4 shrink-0 text-[#64748B] transition-transform duration-150",
          open && "rotate-180"
        )}
        aria-hidden="true"
      />
    </button>
  );

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (!disabled) {
          setOpen(next);
          if (!next) setQuery("");
        }
      }}
    >
      {activeInstitutions.length === 1 ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <PopoverTrigger asChild>{triggerButton}</PopoverTrigger>
          </TooltipTrigger>
          <TooltipContent side="top" className="max-w-xs text-[12px]">
            {activeInstitutions[0].name}
          </TooltipContent>
        </Tooltip>
      ) : (
        <PopoverTrigger asChild>{triggerButton}</PopoverTrigger>
      )}

      <PopoverContent
        align="start"
        className="w-[var(--radix-popover-trigger-width)] min-w-[260px] p-0"
      >
        <Command>
          <CommandInput
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search institutions..."
            aria-label="Search institutions"
          />
          <div className="flex items-center justify-between border-b border-[#F1F5F9] px-3 py-1.5 text-[12px] font-semibold text-[#142B49]">
            <span>{allSelected ? "Clear all institutions" : `Select all (${institutions.length})`}</span>
            <Checkbox
              aria-label="Select all institutions"
              checked={allSelected}
              indeterminate={activeInstitutions.length > 0 && !allSelected}
              onCheckedChange={toggleAll}
            />
          </div>
          <CommandList role="listbox" aria-multiselectable="true">
            {filteredInstitutions.length === 0 ? (
              <CommandEmpty>No matching institutions found.</CommandEmpty>
            ) : (
              <CommandGroup>
                {filteredInstitutions.map((inst) => {
                  const checked = selectedIds.has(inst.id);
                  return (
                    <CommandItem
                      key={inst.id}
                      selected={checked}
                      onSelect={() => toggleOne(inst.id)}
                    >
                      <span
                        className="mt-0.5 flex shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Checkbox
                          aria-label={inst.name}
                          checked={checked}
                          onCheckedChange={() => toggleOne(inst.id)}
                        />
                      </span>
                      <span className="min-w-0 flex-1 break-words font-medium">{inst.name}</span>
                      <span className="shrink-0 pt-0.5 text-[11.5px] text-[#64748B] tabular-nums">
                        {inst.batches.length} {inst.batches.length === 1 ? "batch" : "batches"}
                      </span>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
