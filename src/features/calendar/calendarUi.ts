import { formatTime12 } from "@/components/ui/time-input";
import { isBatchEligibleForNewContent, nowMinutesInBatchZone, resolveBatchStatus, todayInBatchZone } from "@/lib/batchStatus";
import { dateOnly, formatDateOnly } from "@/lib/dateOnly";
import type { BatchOption } from "@/hooks/useLookups";
import type { CalendarHoliday, CalendarSession, SessionPhase } from "@/services/pages/calendar";

export const CALENDAR_PATH = "/trainer/calendar";
export const createPath = (date?: string, time?: string) => {
  const params = new URLSearchParams();
  if (date) params.set("date", date);
  if (date && time) params.set("time", time);
  const qs = params.toString();
  return qs ? `${CALENDAR_PATH}/create?${qs}` : `${CALENDAR_PATH}/create`;
};
export const editPath = (id: string) => `${CALENDAR_PATH}/${encodeURIComponent(id)}/edit`;

export const PHASE_STYLES: Record<
  SessionPhase,
  { label: string; chip: string; event: string; bar: string; badge: string }
> = {
  UPCOMING: {
    label: "Upcoming",
    chip: "border-[#BFDBFE] bg-[#EFF6FF] text-[#1E3A8A] hover:bg-[#DBEAFE]",
    event: "border-l-[#3B82F6] bg-[#EFF6FF] text-[#1E3A8A] hover:bg-[#DBEAFE]",
    bar: "bg-[#3B82F6]",
    badge: "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]",
  },
  ONGOING: {
    label: "Ongoing",
    chip: "border-[#BBF7D0] bg-[#F0FDF4] text-[#166534] hover:bg-[#DCFCE7]",
    event: "border-l-[#22C55E] bg-[#F0FDF4] text-[#14532D] hover:bg-[#DCFCE7]",
    bar: "bg-[#22C55E]",
    badge: "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]",
  },
  ENDED: {
    label: "Ended",
    chip: "border-[#CBD5E1] bg-[#F1F5F9] text-[#334155] hover:bg-[#E2E8F0]",
    event: "border-l-[#94A3B8] bg-[#F1F5F9] text-[#334155] hover:bg-[#E2E8F0]",
    bar: "bg-[#94A3B8]",
    badge: "border-[#E2E8F0] bg-[#F1F5F9] text-[#475569]",
  },
  CANCELLED: {
    label: "Cancelled",
    chip: "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B] hover:bg-[#FEE2E2]",
    event: "border-l-[#EF4444] bg-[#FEF2F2] text-[#991B1B] hover:bg-[#FEE2E2]",
    bar: "bg-[#EF4444]",
    badge: "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]",
  },
};

export const hasSessionTime = (s: Pick<CalendarSession, "startTime">): boolean => Boolean(s.startTime);

export const timeRange = (s: Pick<CalendarSession, "startTime" | "endTime">): string => {
  if (!s.startTime) return "No time set";
  return s.endTime ? `${formatTime12(s.startTime)} – ${formatTime12(s.endTime)}` : formatTime12(s.startTime);
};

export const startLabel = (s: Pick<CalendarSession, "startTime">): string => (s.startTime ? formatTime12(s.startTime) : "No time");

export const ADMIN_STYLES = {
  event: "border-l-[#7C3AED] bg-[#F5F3FF] text-[#4C1D95] hover:bg-[#EDE9FE]",
  bar: "bg-[#7C3AED]",
  badge: "border-[#DDD6FE] bg-[#F5F3FF] text-[#6D28D9]",
  card: "border-[#DDD6FE] bg-[#FBFAFF]",
};
export const isAdminSession = (s: Pick<CalendarSession, "source" | "phase">): boolean => s.source === "ADMIN" && s.phase !== "CANCELLED";
export const eventClass = (s: Pick<CalendarSession, "source" | "phase">): string =>
  isAdminSession(s) ? ADMIN_STYLES.event : PHASE_STYLES[s.phase].event;
export const barClass = (s: Pick<CalendarSession, "source" | "phase">): string =>
  isAdminSession(s) ? ADMIN_STYLES.bar : PHASE_STYLES[s.phase].bar;

export interface HolidayGroup {
  key: string;
  date: string;
  title: string;
  items: CalendarHoliday[];
  byOthers: boolean;
  canDelete: boolean;
}

export const groupHolidays = (items: CalendarHoliday[]): Map<string, HolidayGroup[]> => {
  const groups = new Map<string, HolidayGroup>();
  for (const h of items) {
    const key = `${h.holidayDate}|${h.groupId}`;
    const existing = groups.get(key);
    if (existing) {
      existing.items.push(h);
      existing.canDelete = existing.canDelete || h.canDelete;
    } else {
      groups.set(key, { key, date: h.holidayDate, title: h.title, items: [h], byOthers: !h.mine, canDelete: h.canDelete });
    }
  }
  const byDate = new Map<string, HolidayGroup[]>();
  for (const g of groups.values()) byDate.set(g.date, [...(byDate.get(g.date) ?? []), g]);
  return byDate;
};

export const sourceLabel = (s: Pick<CalendarSession, "source" | "createdByName">): string => {
  if (s.source === "SELF") return "Created by you";
  if (s.source === "ADMIN") return "Scheduled by administrator";
  return s.createdByName ? `Scheduled by ${s.createdByName}` : "Scheduled by another trainer";
};

export const todayYmd = todayInBatchZone;
export const nowMinutes = nowMinutesInBatchZone;

export const isPastSession = (s: Pick<CalendarSession, "sessionDate">): boolean => dateOnly(s.sessionDate) < todayYmd();

export interface Eligibility {
  ok: boolean;
  reason?: string;
}

export const batchEligibility = (batch: BatchOption, date?: string, today = todayYmd()): Eligibility => {
  const status = resolveBatchStatus(batch);
  const start = dateOnly(batch.startDate);
  const end = dateOnly(batch.endDate);
  if (status === "CANCELLED") return { ok: false, reason: "This batch was cancelled." };
  if (status === "COMPLETED") return { ok: false, reason: "This batch is completed." };
  if (!isBatchEligibleForNewContent(batch) || (end && end < today)) {
    return { ok: false, reason: end ? `Its schedule ended on ${formatDateOnly(end)}.` : "Its schedule has ended." };
  }
  const day = date || today;
  if (day < today) return { ok: false, reason: "Sessions can't be scheduled in the past." };
  if (start && day < start) return { ok: false, reason: `The batch starts on ${formatDateOnly(start)}.` };
  if (end && day > end) return { ok: false, reason: `The batch ends on ${formatDateOnly(end)}.` };
  return { ok: true };
};

export const toMinutes = (hhmm: string): number | null => {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
