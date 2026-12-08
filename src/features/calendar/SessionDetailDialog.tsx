"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, Building2, CalendarDays, Clock, MapPin, Pencil, Trash2, UserRound, Users, Video, XCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/Dialog";
import { formatDateOnly } from "@/lib/dateOnly";
import { cn } from "@/lib/utils";
import { getCalendarSessionApi } from "@/services/api/trainerCalendarApi";
import type { CalendarSession } from "@/services/types/trainerCalendar.types";
import { PHASE_STYLES, editPath, isPastSession, sourceLabel, timeRange } from "./calendarUi";

function Row({ icon: Icon, label, children }: { icon: typeof Clock; label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2.5 text-[13px]">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
      <div className="min-w-0">
        <p className="text-[12px] text-[#64748B]">{label}</p>
        <div className="break-words font-medium text-[#142B49]">{children}</div>
      </div>
    </div>
  );
}

export function SessionDetailDialog({
  session,
  onOpenChange,
  onCancel,
  onDelete,
}: {
  session: CalendarSession | null;
  onOpenChange: (open: boolean) => void;
  onCancel: (s: CalendarSession) => void;
  onDelete: (s: CalendarSession) => void;
}) {
  const [siblings, setSiblings] = useState<CalendarSession[]>([]);
  const [siblingsState, setSiblingsState] = useState<"idle" | "loading" | "error">("idle");

  // Batches that share this session are fetched only when the dialog is opened for a grouped session.
  useEffect(() => {
    setSiblings([]);
    if (!session || session.groupSize <= 1) {
      setSiblingsState("idle");
      return;
    }
    const controller = new AbortController();
    setSiblingsState("loading");
    getCalendarSessionApi(session.id, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        setSiblings(res.group);
        setSiblingsState("idle");
      })
      .catch(() => !controller.signal.aborted && setSiblingsState("error"));
    return () => controller.abort();
  }, [session]);

  if (!session) return null;
  const phase = PHASE_STYLES[session.phase];

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[540px]">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2 pr-6">
            <DialogTitle className="min-w-0 break-words text-[16px] font-semibold leading-6 text-[#142B49]">{session.title}</DialogTitle>
            <span className={cn("inline-flex h-5 items-center rounded-[6px] border px-1.5 text-[11px] font-medium", phase.badge)}>{phase.label}</span>
          </div>
          <DialogDescription className="text-[12.5px] text-[#64748B]">
            {sourceLabel(session)}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <Row icon={CalendarDays} label="Date">
              {formatDateOnly(session.sessionDate)}
            </Row>
            <Row icon={Clock} label="Time (IST)">
              {timeRange(session)}
            </Row>
            <Row icon={Building2} label="Institution">
              {session.institutionName}
            </Row>
            <Row icon={BookOpen} label="Course">
              {session.courseName}
            </Row>
            <Row icon={Users} label="Batch">
              {session.batchName}
            </Row>
            <Row icon={UserRound} label="Scheduled by">
              {session.createdByName || (session.source === "ADMIN" ? "Administrator" : "—")}
            </Row>
            {session.venue && (
              <Row icon={MapPin} label="Venue">
                {session.venue}
              </Row>
            )}
            {session.meetingLink && (
              <Row icon={Video} label="Meeting link">
                <a href={session.meetingLink} target="_blank" rel="noopener noreferrer" className="text-[#8C4438] underline-offset-2 hover:underline">
                  Open link
                </a>
              </Row>
            )}
          </div>

          {session.description && <p className="whitespace-pre-line break-words rounded-[6px] bg-[#F8FAFC] px-3 py-2 text-[13px] text-[#142B49]">{session.description}</p>}

          {session.status === "CANCELLED" && (
            <p className="rounded-[6px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[13px] text-[#991B1B]">
              Cancelled{session.cancelReason ? `: ${session.cancelReason}` : "."}
            </p>
          )}

          {session.markedCount > 0 && <p className="text-[12.5px] text-[#64748B]">Attendance recorded for {session.markedCount} trainee{session.markedCount === 1 ? "" : "s"}.</p>}

          {session.groupSize > 1 && (
            <div>
              <p className="text-[12.5px] font-medium text-[#142B49]">Shared with {session.groupSize - 1} other batch{session.groupSize === 2 ? "" : "es"}</p>
              {siblingsState === "loading" && <p className="mt-1 text-[12px] text-[#64748B]">Loading batches…</p>}
              {siblingsState === "error" && <p className="mt-1 text-[12px] text-destructive">Couldn’t load the other batches.</p>}
              {siblings.length > 0 && (
                <ul className="mt-1.5 max-h-32 space-y-1 overflow-y-auto rounded-[6px] bg-[#F8FAFC] p-2.5 text-[12px] text-[#64748B]">
                  {siblings.map((g) => (
                    <li key={g.id} className="break-words">
                      <span className="font-medium text-[#142B49]">{g.institutionName}</span> · {g.batchName}
                      {g.id === session.id && " (this one)"}
                      {g.status === "CANCELLED" && " — cancelled"}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {!session.canEdit && session.status !== "CANCELLED" && (
            <p className="text-[12.5px] text-[#64748B]">
              {isPastSession(session)
                ? "This session is in the past, so it’s view-only. Only today’s and upcoming sessions can be edited."
                : "This session was scheduled by someone else, so it’s view-only for you."}
            </p>
          )}
        </DialogBody>

        <DialogFooter>
          {session.canDelete && (
            <Button type="button" variant="ghost" className="mr-auto gap-1.5 text-[#B91C1C] hover:bg-red-50 hover:text-[#B91C1C]" onClick={() => onDelete(session)}>
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Delete
            </Button>
          )}
          {session.canCancel && (
            <Button type="button" variant="outline" className="gap-1.5" onClick={() => onCancel(session)}>
              <XCircle className="h-3.5 w-3.5" aria-hidden="true" /> Cancel session
            </Button>
          )}
          {session.canEdit && (
            <Button asChild className="gap-1.5">
              <Link href={editPath(session.id)}>
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Edit
              </Link>
            </Button>
          )}
          {!session.canEdit && !session.canCancel && !session.canDelete && (
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Close
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
