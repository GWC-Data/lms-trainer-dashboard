"use client";

import { useId, useMemo, useState, type ReactNode } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/Input";
import type { PanelInstitution } from "@/features/materials/BatchAssignmentPanel";
import { cn } from "@/lib/utils";

/** Lists longer than this get a search box and a bounded, independently scrolling body. */
const LARGE_LIST = 8;

const norm = (value: string) => value.trim().toLowerCase();

const rowBase =
  "flex items-start gap-2.5 px-3 py-2.5 transition-colors duration-150 motion-reduce:transition-none max-sm:min-h-11";
/** Selected rows get a quiet neutral tint and a thin brand edge instead of a filled peach background. */
const rowOn = "bg-[#FDF6F3]";
const rowOff = "hover:bg-[#F8FAFC]/80";
const rowText = "min-w-0 flex-1 break-words text-[14px] font-normal leading-5 text-[#141413]";
const rowMeta = "shrink-0 rounded-[4px] bg-[#F1F5F9] px-1.5 py-0.5 text-[12px] font-medium leading-4 tabular-nums text-[#64748B]";

/** Heading row (label + live count) with an optional search input, followed by the bordered list. */
function SelectionBlock({
  title,
  count,
  searchLabel,
  search,
  onSearch,
  invalid,
  bounded,
  children,
}: {
  title: string;
  count: string;
  /** Present only when the list is large enough to justify searching. */
  searchLabel?: string;
  search: string;
  onSearch: (value: string) => void;
  invalid?: boolean;
  bounded: boolean;
  children: ReactNode;
}) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="min-w-0 space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <h3 id={headingId} className="text-[13px] font-medium leading-[18px] text-[#142B49]">
          {title} <span className="text-[#DE896A]">*</span>
        </h3>
        <span className="text-[12px] font-medium tabular-nums text-[#64748B] transition-opacity duration-150" aria-live="polite">
          {count}
        </span>
      </div>
      {searchLabel && (
        <Input
          type="search"
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          aria-label={searchLabel}
          placeholder={searchLabel}
          className="text-[14px]"
        />
      )}
      <div
        className={cn(
          "overflow-hidden rounded-[6px] border bg-white transition-colors duration-150",
          invalid ? "border-destructive" : "border-[#E5E7EB]"
        )}
      >
        <div className={cn(bounded && "max-h-[260px] overflow-y-auto overscroll-contain")}>{children}</div>
      </div>
    </section>
  );
}

const Note = ({ children }: { children: ReactNode }) => (
  <p className="px-3 py-3 text-[13px] leading-5 text-[#64748B]">{children}</p>
);

function SelectAllRow({
  label,
  checked,
  indeterminate,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  indeterminate: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <label
      className={cn(
        rowBase,
        "items-center border-b border-[#E5E7EB] bg-[#F8FAFC] text-[13px] font-semibold text-[#142B49]",
        disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"
      )}
    >
      <Checkbox checked={checked} indeterminate={indeterminate} disabled={disabled} onCheckedChange={onChange} aria-label={label} />
      <span>{label}</span>
    </label>
  );
}

/* ------------------------------------------------------------------ Institutions */

export function InstitutionPanel({
  institutions,
  selectedIds,
  locked,
  disabled,
  invalid,
  onChange,
  infoWhenLocked = false,
}: {
  institutions: PanelInstitution[];
  selectedIds: string[];
  /** Only one institution exists for the course, so it is always selected. */
  locked: boolean;
  disabled?: boolean;
  invalid?: boolean;
  onChange: (ids: string[]) => void;
  /** When the institution is fixed, show it as a plain info row instead of a disabled checkbox row. */
  infoWhenLocked?: boolean;
}) {
  const [search, setSearch] = useState("");
  const selected = useMemo(() => new Set(selectedIds), [selectedIds]);
  const large = institutions.length > LARGE_LIST;
  const term = large ? norm(search) : "";
  const visible = useMemo(
    () => (term ? institutions.filter((i) => norm(i.name).includes(term)) : institutions),
    [institutions, term]
  );

  const allSelected = institutions.length > 0 && institutions.every((i) => selected.has(i.id));
  const someSelected = institutions.some((i) => selected.has(i.id));

  const toggle = (id: string, next: boolean) => {
    const set = new Set(selected);
    if (next) set.add(id);
    else set.delete(id);
    onChange(institutions.filter((i) => set.has(i.id)).map((i) => i.id));
  };

  if (locked && infoWhenLocked && institutions.length === 1) {
    const only = institutions[0];
    return (
      <div className="min-w-0 space-y-1.5">
        <p className="text-[13px] font-medium leading-[18px] text-[#142B49]">Institution</p>
        <div className="flex min-w-0 items-start justify-between gap-3 rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-2.5">
          <p className="min-w-0 break-words text-[14px] font-medium leading-5 text-[#142B49]">{only.name}</p>
          <span className={rowMeta}>
            {only.batches.length} eligible {only.batches.length === 1 ? "batch" : "batches"}
          </span>
        </div>
      </div>
    );
  }

  return (
    <SelectionBlock
      title={institutions.length === 1 ? "Institution" : "Institutions"}
      count={institutions.length === 1 ? "" : `${selectedIds.length} of ${institutions.length} selected`}
      searchLabel={large ? "Search institutions" : undefined}
      search={search}
      onSearch={setSearch}
      invalid={invalid}
      bounded={large}
    >
      {institutions.length > 1 && (
        <SelectAllRow
          label="Select all institutions"
          checked={allSelected}
          indeterminate={!allSelected && someSelected}
          disabled={disabled}
          // Bulk selection always covers every eligible institution, not only those matching the search.
          onChange={(next) => onChange(next ? institutions.map((i) => i.id) : [])}
        />
      )}
      {visible.length === 0 ? (
        <Note>No institutions match “{search.trim()}”.</Note>
      ) : (
        <ul role="list" className="divide-y divide-[#F1F5F9]">
          {visible.map((inst) => {
            const checked = selected.has(inst.id);
            const fixed = disabled || locked;
            return (
              <li key={inst.id}>
                <label
                  className={cn(
                    rowBase,
                    checked ? rowOn : rowOff,
                    fixed ? "cursor-default" : "cursor-pointer"
                  )}
                >
                  <Checkbox
                    className="mt-0.5"
                    checked={checked}
                    disabled={fixed}
                    onCheckedChange={(next) => toggle(inst.id, next)}
                    aria-label={inst.name}
                  />
                  <span className={cn(rowText, checked && "font-medium")}>{inst.name}</span>
                  <span className={rowMeta}>
                    {inst.batches.length} {inst.batches.length === 1 ? "batch" : "batches"}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      )}
    </SelectionBlock>
  );
}

/* ----------------------------------------------------------------------- Batches */

export function BatchPanel({
  institutions,
  selected,
  added,
  lockedIds,
  lockedLabel = "Has submissions",
  failures,
  single,
  disabled,
  invalid,
  onToggleBatch,
  onToggleInstitution,
  onToggleAll,
}: {
  /** Only the selected institutions (with the applicable course's batches). */
  institutions: PanelInstitution[];
  selected: ReadonlySet<string>;
  /** Batches that already received the module in an earlier, partly failed attempt. */
  added: ReadonlySet<string>;
  /** Batches that already have activity/submissions and cannot be deselected. */
  lockedIds?: ReadonlySet<string>;
  lockedLabel?: string;
  failures: Readonly<Record<string, string>>;
  /** Exactly one batch may be chosen: no "select all" and no institution-level selection. */
  single?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  onToggleBatch: (batchId: string, next: boolean) => void;
  onToggleInstitution: (institutionId: string, next: boolean) => void;
  onToggleAll: (next: boolean) => void;
}) {
  const [search, setSearch] = useState("");
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());

  const totalBatches = useMemo(() => institutions.reduce((n, i) => n + i.batches.length, 0), [institutions]);
  const large = totalBatches > LARGE_LIST;
  const grouped = institutions.length > 1;
  const term = large ? norm(search) : "";

  const selectable = useMemo(
    () => institutions.flatMap((i) => i.batches.map((b) => b.id)).filter((id) => !added.has(id) && !lockedIds?.has(id)),
    [institutions, added, lockedIds]
  );
  const lockedCount = useMemo(
    () => institutions.flatMap((i) => i.batches.map((b) => b.id)).filter((id) => lockedIds?.has(id)).length,
    [institutions, lockedIds]
  );
  const selectedCount = selectable.filter((id) => selected.has(id)).length;
  const allSelected = selectable.length > 0 && selectedCount === selectable.length;

  const groups = useMemo(() => {
    if (!term) return institutions.map((inst) => ({ inst, batches: inst.batches }));
    return institutions
      .map((inst) => {
        const instMatches = norm(inst.name).includes(term);
        return {
          inst,
          batches: instMatches ? inst.batches : inst.batches.filter((b) => norm(b.name).includes(term)),
        };
      })
      .filter((g) => g.batches.length > 0);
  }, [institutions, term]);

  const toggleCollapsed = (id: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const batchRow = (b: PanelInstitution["batches"][number], indent: boolean) => {
    const isAdded = added.has(b.id);
    const isLocked = lockedIds?.has(b.id) ?? false;
    const checked = isAdded || isLocked || selected.has(b.id);
    const failure = failures[b.id];
    return (
      <li key={b.id}>
        <label
          className={cn(
            rowBase,
            indent && "pl-10",
            checked ? rowOn : rowOff,
            disabled || isAdded || isLocked ? "cursor-default" : "cursor-pointer"
          )}
        >
          <Checkbox
            className="mt-0.5"
            checked={checked}
            disabled={disabled || isAdded || isLocked}
            onCheckedChange={(next) => {
              if (!isLocked) onToggleBatch(b.id, next);
            }}
            aria-label={b.name}
          />
          <span className="min-w-0 flex-1">
            <span className={cn(rowText, "block", checked && "font-medium")}>{b.name}</span>
            {failure && (
              <span role="alert" className="mt-0.5 block break-words text-[12px] leading-4 text-destructive">
                {failure}
              </span>
            )}
          </span>
          {isLocked ? (
            <span className="shrink-0 rounded-[4px] bg-[#F1F5F9] px-1.5 py-0.5 text-[11.5px] font-medium text-[#64748B]">
              {lockedLabel}
            </span>
          ) : (
            isAdded && <span className="shrink-0 pt-0.5 text-[12px] font-medium text-emerald-600">Added</span>
          )}
        </label>
      </li>
    );
  };

  return (
    <SelectionBlock
      title="Batches"
      count={`${selectedCount + lockedCount} of ${selectable.length + lockedCount} selected`}
      searchLabel={large ? "Search batches" : undefined}
      search={search}
      onSearch={setSearch}
      invalid={invalid}
      bounded={large}
    >
      {institutions.length === 0 ? (
        <Note>Select an institution to see its batches.</Note>
      ) : totalBatches === 0 ? (
        <Note>No eligible batches available for this institution.</Note>
      ) : (
        <>
          {!single && selectable.length > 1 && (
            <SelectAllRow
              label="Select all batches"
              checked={allSelected}
              indeterminate={!allSelected && selectedCount > 0}
              disabled={disabled}
              // Bulk selection always covers every eligible batch of the selected institutions, not only filtered ones.
              onChange={onToggleAll}
            />
          )}
          {groups.length === 0 ? (
            <Note>No batches match “{search.trim()}”.</Note>
          ) : !grouped ? (
            <ul role="list" className="divide-y divide-[#F1F5F9]">
              {groups[0].batches.map((b) => batchRow(b, false))}
            </ul>
          ) : (
            <ul role="list" className="divide-y divide-[#E5E7EB]">
              {groups.map(({ inst, batches }) => {
                const ids = inst.batches.map((b) => b.id).filter((id) => !added.has(id) && !lockedIds?.has(id));
                const lockedInInst = inst.batches.filter((b) => lockedIds?.has(b.id)).length;
                const count = ids.filter((id) => selected.has(id)).length;
                const instAll = ids.length > 0 && count === ids.length;
                const open = term ? true : !collapsed.has(inst.id);
                return (
                  <li key={inst.id}>
                    <div className="flex items-start gap-1.5 bg-[#F8FAFC] px-2 py-2.5 max-sm:min-h-11">
                      <button
                        type="button"
                        onClick={() => toggleCollapsed(inst.id)}
                        aria-expanded={open}
                        aria-label={`${open ? "Collapse" : "Expand"} ${inst.name}`}
                        className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[4px] text-[#64748B] hover:bg-[#E5E7EB]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
                      >
                        {open ? (
                          <ChevronDown className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <ChevronRight className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                      {!single && (
                      <Checkbox
                        className="mt-0.5"
                        checked={instAll || (ids.length === 0 && lockedInInst > 0)}
                        indeterminate={!instAll && (count > 0 || (lockedInInst > 0 && ids.length > 0))}
                        disabled={disabled || ids.length === 0}
                        onCheckedChange={(next) => onToggleInstitution(inst.id, next)}
                        aria-label={`Select all batches in ${inst.name}`}
                      />
                      )}
                      <span className="min-w-0 flex-1 break-words text-[13px] font-semibold leading-5 text-[#142B49]">
                        {inst.name}
                      </span>
                      {!single && (
                        <span className={rowMeta}>
                          {count + lockedInInst}/{ids.length + lockedInInst}
                        </span>
                      )}
                    </div>
                    {open && (
                      <ul role="list" className="form-reveal divide-y divide-[#F1F5F9]">
                        {batches.map((b) => batchRow(b, true))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </SelectionBlock>
  );
}
