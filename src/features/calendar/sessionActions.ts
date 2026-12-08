"use client";

import { toast } from "sonner";
import { fireThemeAlert } from "@/lib/confirmDiscard";
import { emitDataChanged } from "@/lib/dataEvents";
import { apiErrorMessage } from "@/lib/apiErrors";
import { formatDateOnly } from "@/lib/dateOnly";
import { cancelCalendarSessionApi, deleteCalendarSessionApi } from "@/services/api/trainerCalendarApi";
import type { CalendarSession, EditScope, SessionOutcome } from "@/services/types/trainerCalendar.types";
import { timeRange } from "./calendarUi";

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

const radio = (value: EditScope, checked: boolean, title: string, detail: string) => `
  <label style="display:flex;gap:10px;align-items:flex-start;padding:10px;border:1px solid ${checked ? "#DE896A" : "#E5E7EB"};border-radius:6px;margin-top:8px;cursor:pointer;text-align:left">
    <input type="radio" name="swal-scope" value="${value}" ${checked ? "checked" : ""} style="margin-top:3px;accent-color:#DE896A" />
    <span><span style="display:block;font-weight:500;color:#142B49">${title}</span><span style="display:block;font-size:12px;color:#64748B">${detail}</span></span>
  </label>`;

const summary = (s: CalendarSession) =>
  `<p style="margin:0"><strong style="color:#142B49">${escapeHtml(s.title)}</strong><br/>${escapeHtml(
    formatDateOnly(s.sessionDate)
  )} · ${escapeHtml(timeRange(s))}<br/>${escapeHtml(s.institutionName)} · ${escapeHtml(s.batchName)}</p>`;

interface Choice {
  scope: EditScope;
  reason: string;
}

async function ask(
  s: CalendarSession,
  opts: { title: string; confirm: string; lead: string; withReason: boolean; destructive?: boolean }
): Promise<Choice | null> {
  const grouped = s.groupSize > 1;
  const scopeHtml = grouped
    ? radio("SINGLE", true, "Only this batch", `${escapeHtml(s.institutionName)} · ${escapeHtml(s.batchName)}`) +
      radio("GROUP", false, `All ${s.groupSize} batches in this group`, "Every batch scheduled together with this one")
    : "";
  const reasonHtml = opts.withReason
    ? `<label style="display:block;margin-top:12px;font-size:12px;font-weight:500;color:#142B49;text-align:left">Reason (optional)
         <textarea id="swal-reason" maxlength="500" rows="2" style="display:block;width:100%;margin-top:4px;padding:8px;border:1px solid #CBD5E1;border-radius:6px;font-size:13px;color:#142B49;resize:vertical"></textarea></label>`
    : "";
  const result = await fireThemeAlert({
    title: opts.title,
    html: `<div style="text-align:left"><p style="margin:0 0 8px">${opts.lead}</p>${summary(s)}${scopeHtml}${reasonHtml}</div>`,
    showCancelButton: true,
    confirmButtonText: opts.confirm,
    cancelButtonText: "Keep it",
    reverseButtons: true,
    focusCancel: true,
    width: 460,
    ...(opts.destructive
      ? {
          customClass: {
            popup: "!rounded-[8px] !border !border-[#E5E7EB] !bg-white !p-5 !shadow-lg",
            title: "!p-0 !text-left !text-[16px] !font-semibold !leading-6 !text-[#142B49]",
            htmlContainer: "!m-0 !mt-1.5 !p-0 !text-left !text-[13px] !leading-[19px] !text-[#64748B]",
            actions: "!m-0 !mt-5 !flex !w-full !justify-end !gap-2.5",
            cancelButton:
              "inline-flex h-9 cursor-pointer items-center justify-center rounded-[6px] border border-[#CBD5E1] bg-white px-3.5 text-[13px] font-medium text-[#142B49] transition-colors hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]",
            confirmButton:
              "inline-flex h-9 cursor-pointer items-center justify-center rounded-[6px] bg-[#DC2626] px-3.5 text-[13px] font-medium text-white transition-colors hover:bg-[#B91C1C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626]",
          },
        }
      : {}),
    preConfirm: () => {
      const popup = document.querySelector(".swal2-popup");
      const checked = popup?.querySelector<HTMLInputElement>('input[name="swal-scope"]:checked');
      const reason = popup?.querySelector<HTMLTextAreaElement>("#swal-reason")?.value ?? "";
      return { scope: (checked?.value as EditScope) ?? "SINGLE", reason } satisfies Choice;
    },
  });
  return result.isConfirmed ? (result.value as Choice) : null;
}

const report = (verb: string, outcome: SessionOutcome) => {
  if (outcome.skipped.length > 0) {
    toast.warning(
      `${verb} ${outcome.affected}. ${outcome.skipped.length} left unchanged: ${outcome.skipped
        .map((k) => `${k.batchName} (${k.reason})`)
        .join("; ")}`
    );
  } else {
    toast.success(outcome.affected === 1 ? `Session ${verb.toLowerCase()}.` : `${outcome.affected} sessions ${verb.toLowerCase()}.`);
  }
};

export type SessionActionOutcome = "done" | "dismissed" | "error";

/** Confirm, then cancel. Attendance records are never touched. */
export async function cancelSessionFlow(s: CalendarSession): Promise<SessionActionOutcome> {
  const choice = await ask(s, {
    title: "Cancel this session?",
    confirm: "Cancel session",
    lead: "Trainees will see it as cancelled. Any attendance already recorded is kept.",
    withReason: true,
  });
  if (!choice) return "dismissed";
  try {
    const outcome = await cancelCalendarSessionApi(s.id, choice.scope, choice.reason);
    emitDataChanged("/attendance/calendar");
    report("Cancelled", outcome);
    return "done";
  } catch (cause) {
    toast.error(apiErrorMessage(cause, "Unable to cancel this session."));
    return "error";
  }
}

/** Confirm, then delete. The backend refuses sessions that have attendance; those must be cancelled instead. */
export async function deleteSessionFlow(s: CalendarSession): Promise<SessionActionOutcome> {
  const choice = await ask(s, {
    title: "Delete this session?",
    confirm: "Delete session",
    lead: "This permanently removes the session. It can’t be deleted once attendance is recorded — cancel it instead.",
    withReason: false,
    destructive: true,
  });
  if (!choice) return "dismissed";
  try {
    const outcome = await deleteCalendarSessionApi(s.id, choice.scope);
    emitDataChanged("/attendance/calendar");
    report("Deleted", outcome);
    return "done";
  } catch (cause) {
    toast.error(apiErrorMessage(cause, "Unable to delete this session."));
    return "error";
  }
}
