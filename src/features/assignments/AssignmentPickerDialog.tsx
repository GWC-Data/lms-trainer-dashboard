"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, SearchX } from "lucide-react";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";

export interface PickableAssignment {
  id: string;
  title: string;
  batchName: string;
  /** Listed but not selectable (for example "Max marks not set"), with an optional link to fix it. */
  blocked?: { note: string; linkLabel?: string; href?: string };
}

/** "Choose assignment": a searchable list (title + batch). Picking one hands its id to the caller, which continues the flow. */
export function AssignmentPickerDialog({
  open,
  onClose,
  items,
  loading,
  onPick,
  description,
  title = "Choose assignment",
  searchLabel = "Search assignments",
  searchPlaceholder = "Search assignment or batch",
  loadingText = "Loading assignments…",
  emptyTitle = "No assignments available",
  emptyNoResultsTitle = "No matching assignments",
  emptyHint = "Only published assignments on active or planned batches in the current filters can be used.",
}: {
  open: boolean;
  onClose: () => void;
  items: PickableAssignment[];
  loading: boolean;
  onPick: (id: string) => void;
  description: string;
  title?: string;
  searchLabel?: string;
  searchPlaceholder?: string;
  loadingText?: string;
  emptyTitle?: string;
  emptyNoResultsTitle?: string;
  emptyHint?: string;
}) {
  const [query, setQuery] = useState("");
  useEffect(() => {
    if (open) setQuery("");
  }, [open]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? items.filter((a) => a.title.toLowerCase().includes(q) || a.batchName.toLowerCase().includes(q)) : items;
  }, [items, query]);

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="flex max-h-[85dvh] w-[calc(100%-1.5rem)] max-w-[480px] flex-col overflow-hidden rounded-[10px] p-0">
        <DialogHeader className="shrink-0 border-b border-[#E5E7EB] px-5 py-4 pr-12">
          <DialogTitle className="text-[17px] font-semibold text-[#142B49]">{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3">
          <label htmlFor="asg-picker-search" className="sr-only">
            {searchLabel}
          </label>
          <Input id="asg-picker-search" type="search" autoFocus placeholder={searchPlaceholder} className="h-9 rounded-[6px] text-[13px]" value={query} onChange={(e) => setQuery(e.target.value)} />
          {loading && items.length === 0 ? (
            <p className="py-6 text-center text-[13px] text-[#64748B]">{loadingText}</p>
          ) : shown.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-6 text-center">
              <SearchX className="h-5 w-5 text-[#94A3B8]" aria-hidden="true" />
              <p className="text-[13px] font-medium text-[#142B49]">{items.length === 0 ? emptyTitle : emptyNoResultsTitle}</p>
              <p className="max-w-[320px] text-[12px] text-[#64748B]">
                {items.length === 0
                  ? emptyHint
                  : "Try a different search."}
              </p>
            </div>
          ) : (
            <ul className="max-h-[46dvh] divide-y divide-[#F1F5F9] overflow-y-auto rounded-[8px] border border-[#E5E7EB]">
              {shown.map((a) => (
                <li key={a.id}>
                  {a.blocked ? (
                    <div className="flex w-full items-center gap-3 bg-[#F8FAFC] px-3.5 py-2.5">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13.5px] font-medium text-[#94A3B8]">{a.title}</span>
                        <span className="mt-0.5 block truncate text-[12px] text-[#94A3B8]">{a.batchName}</span>
                        <span className="mt-0.5 block text-[12px] text-[#64748B]">
                          {a.blocked.note}
                          {a.blocked.href && (
                            <>
                              {" · "}
                              <Link href={a.blocked.href} className="font-medium text-[#8C4438] hover:underline" onClick={onClose}>
                                {a.blocked.linkLabel ?? "Edit"}
                              </Link>
                            </>
                          )}
                        </span>
                      </span>
                    </div>
                  ) : (
                  <button
                    type="button"
                    onClick={() => onPick(a.id)}
                    className="group flex w-full cursor-pointer items-center gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-[#FDF8F6] focus-visible:bg-[#FDF8F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#DE896A]"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] font-medium text-[#142B49]">{a.title}</span>
                      <span className="mt-0.5 block truncate text-[12px] text-[#64748B]">{a.batchName}</span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#94A3B8] transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
                  </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
