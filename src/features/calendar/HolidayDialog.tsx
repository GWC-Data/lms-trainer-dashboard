"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertCircle, CalendarOff } from "lucide-react";
import { toast } from "sonner";
import { FormField } from "@/components/forms/FormField";
import { Button } from "@/components/ui/Button";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import { BatchPanel, InstitutionPanel } from "@/features/academic/ModuleScopePanels";
import type { PanelInstitution } from "@/features/materials/BatchAssignmentPanel";
import { apiErrorMessage } from "@/lib/apiErrors";
import { isBatchEligibleForNewContent } from "@/lib/batchStatus";
import { intersectBatchWindows, latestDate } from "@/lib/batchWindow";
import { dateOnly, formatDateOnly } from "@/lib/dateOnly";
import { emitDataChanged } from "@/lib/dataEvents";
import { cleanDisplayString } from "@/lib/utils";
import { createHolidaysApi, errorDetails } from "@/services/api/trainerCalendarApi";
import type { BatchFilterItem } from "@/services/types/trainerCourses.types";
import { todayYmd } from "./calendarUi";

const NONE: ReadonlySet<string> = new Set();
const NO_FAILURES: Readonly<Record<string, string>> = {};

/**
 * Mark a day as a holiday (leave) for one or many batches: a title, a date, then the institutions and batches it
 * applies to. While a holiday exists, no session can be scheduled and no attendance taken for those batches that day.
 */
export function HolidayDialog({
  open,
  onOpenChange,
  batches,
  defaultDate,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Every batch the trainer can see; only active or upcoming ones are offered. */
  batches: BatchFilterItem[];
  defaultDate?: string;
  onCreated: () => void;
}) {
  const today = todayYmd();
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [institutionIds, setInstitutionIds] = useState<string[]>([]);
  const [batchIds, setBatchIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [tried, setTried] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);

  const institutions = useMemo<PanelInstitution[]>(() => {
    const map = new Map<string, PanelInstitution>();
    for (const b of batches) {
      if (!b.institutionId || !isBatchEligibleForNewContent(b)) continue;
      const entry = map.get(b.institutionId) ?? {
        id: b.institutionId,
        name: cleanDisplayString(b.institutionName || "Institution"),
        batches: [],
      };
      entry.batches.push({ id: b.id, name: cleanDisplayString(b.batchName || b.name || "Batch") });
      map.set(b.institutionId, entry);
    }
    return [...map.values()]
      .map((i) => ({ ...i, batches: i.batches.sort((a, b) => a.name.localeCompare(b.name)) }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [batches]);

  // Start clean every time the dialog opens; a single institution is selected for the trainer.
  useEffect(() => {
    if (!open) return;
    setTitle("");
    setDate(defaultDate && defaultDate >= today ? defaultDate : "");
    setInstitutionIds(institutions.length === 1 ? [institutions[0].id] : []);
    setBatchIds([]);
    setSaving(false);
    setTried(false);
    setProblems([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const selectedInstitutions = useMemo(() => new Set(institutionIds), [institutionIds]);
  const visibleInstitutions = useMemo(() => institutions.filter((i) => selectedInstitutions.has(i.id)), [institutions, selectedInstitutions]);
  const eligibleIds = useMemo(() => visibleInstitutions.flatMap((i) => i.batches.map((b) => b.id)), [visibleInstitutions]);
  const selectedSet = useMemo(() => new Set(batchIds), [batchIds]);

  const onInstitutions = (next: string[]) => {
    setInstitutionIds(next);
    const allowed = new Set(institutions.filter((i) => next.includes(i.id)).flatMap((i) => i.batches.map((b) => b.id)));
    setBatchIds((prev) => prev.filter((id) => allowed.has(id)));
    setProblems([]);
  };
  const toggleBatch = (id: string, on: boolean) => {
    setBatchIds((prev) => (on ? (prev.includes(id) ? prev : [...prev, id]) : prev.filter((x) => x !== id)));
    setProblems([]);
  };
  const toggleInstitutionBatches = (institutionId: string, on: boolean) => {
    const ids = institutions.find((i) => i.id === institutionId)?.batches.map((b) => b.id) ?? [];
    setBatchIds((prev) => (on ? Array.from(new Set([...prev, ...ids])) : prev.filter((id) => !ids.includes(id))));
    setProblems([]);
  };
  const toggleAll = (on: boolean) => {
    setBatchIds((prev) => (on ? Array.from(new Set([...prev, ...eligibleIds])) : prev.filter((id) => !eligibleIds.includes(id))));
    setProblems([]);
  };

  // The date must fall inside every selected batch's run.
  const window = useMemo(() => {
    const rows = batches.filter((b) => selectedSet.has(b.id));
    return intersectBatchWindows(rows.map((b) => ({ start: dateOnly(b.startDate), end: dateOnly(b.endDate) })));
  }, [batches, selectedSet]);
  const minDate = latestDate(today, window.start);
  const dateError = !date
    ? tried
      ? "Choose the holiday date."
      : undefined
    : date < today
      ? "A holiday cannot be set for a past date."
      : window.start && date < window.start
        ? `The selected batches start on ${formatDateOnly(window.start)}.`
        : window.end && date > window.end
          ? `The selected batches end on ${formatDateOnly(window.end)}.`
          : undefined;
  const titleError = tried && title.trim().length < 2 ? "Enter a title (at least 2 characters)." : undefined;
  const batchError = tried && batchIds.length === 0 ? "Select at least one batch." : undefined;

  const submit = async () => {
    setTried(true);
    setProblems([]);
    if (saving || title.trim().length < 2 || !date || dateError || batchIds.length === 0) return;
    setSaving(true);
    try {
      const res = await createHolidaysApi({ title: title.trim(), holidayDate: date, batchIds });
      emitDataChanged("/attendance/calendar");
      toast.success(`Holiday set for ${res.created} ${res.created === 1 ? "batch" : "batches"}`);
      onCreated();
      onOpenChange(false);
    } catch (cause) {
      const details = errorDetails(cause);
      setProblems(details.length > 0 ? details : [apiErrorMessage(cause, "The holiday could not be saved.")]);
    } finally {
      setSaving(false);
    }
  };

  const institutionCount = visibleInstitutions.filter((i) => i.batches.some((b) => selectedSet.has(b.id))).length;

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent className="max-w-[680px]">
        <DialogHeader className="border-b border-[#E5E7EB] px-5 py-4 pr-14 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-[#FEF3C7] text-[#B45309]">
              <CalendarOff className="h-[18px] w-[18px]" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <DialogTitle className="text-[17px] font-semibold leading-6 text-[#142B49]">Set a holiday</DialogTitle>
              <DialogDescription>No sessions or attendance for the selected batches on that day.</DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <DialogBody>
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <FormField id="hol-title" label="Holiday title" required error={titleError}>
              {(p) => (
                <Input
                  id={p.id}
                  value={title}
                  maxLength={200}
                  placeholder="e.g. Pongal holiday"
                  disabled={saving}
                  onChange={(e) => setTitle(e.target.value)}
                />
              )}
            </FormField>
            <FormField id="hol-date" label="Date" required error={dateError}>
              {(p) => (
                <DatePicker
                  id={p.id}
                  value={date}
                  onChange={setDate}
                  min={minDate}
                  max={window.end || undefined}
                  placeholder="Select a date"
                  invalid={Boolean(dateError)}
                  disabled={saving}
                />
              )}
            </FormField>
          </div>

          {institutions.length === 0 ? (
            <p className="rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-3 text-[13px] text-[#64748B]">
              You have no active or upcoming batches to set a holiday for.
            </p>
          ) : (
            <>
              <InstitutionPanel
                institutions={institutions}
                selectedIds={institutionIds}
                locked={institutions.length === 1}
                disabled={saving}
                onChange={onInstitutions}
              />
              {visibleInstitutions.length > 0 && (
                <BatchPanel
                  institutions={visibleInstitutions}
                  selected={selectedSet}
                  added={NONE}
                  failures={NO_FAILURES}
                  invalid={Boolean(batchError)}
                  disabled={saving}
                  onToggleBatch={toggleBatch}
                  onToggleInstitution={toggleInstitutionBatches}
                  onToggleAll={toggleAll}
                />
              )}
              {batchError && (
                <p role="alert" className="text-[12px] font-medium text-destructive">
                  {batchError}
                </p>
              )}
              <p className="text-[13px] font-medium tabular-nums text-[#475569]" aria-live="polite">
                {batchIds.length === 0
                  ? "No batches selected"
                  : `${institutionCount} ${institutionCount === 1 ? "institution" : "institutions"} · ${batchIds.length} ${batchIds.length === 1 ? "batch" : "batches"} selected`}
              </p>
            </>
          )}

          {problems.length > 0 && (
            <div role="alert" className="form-reveal space-y-1 rounded-[8px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-700">
              {problems.map((m) => (
                <p key={m} className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 break-words">{m}</span>
                </p>
              ))}
            </div>
          )}
        </DialogBody>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button type="button" onClick={() => void submit()} isLoading={saving} disabled={saving || institutions.length === 0}>
            Set holiday
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
