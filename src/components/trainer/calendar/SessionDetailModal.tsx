"use client";

import React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogBody,
} from "@/components/ui/Dialog";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import {
  Calendar,
  Clock,
  BookOpen,
  Users,
  Video,
  ExternalLink,
  Sparkles,
  Info,
} from "lucide-react";
import type { TrainerScheduleItem } from "@/services/types/trainerCalendar.types";

interface SessionDetailModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  session: TrainerScheduleItem | null;
}

export function SessionDetailModal({
  open,
  onOpenChange,
  session,
}: SessionDetailModalProps) {
  if (!session) return null;

  const isHoliday = String(session.type || "").toUpperCase() === "HOLIDAY";
  const isExam = String(session.type || "").toUpperCase() === "EXAM";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100%-2rem)] max-w-[560px] p-0 flex flex-col">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <Badge
              variant={
                isHoliday
                  ? "warning"
                  : isExam
                  ? "destructive"
                  : "default"
              }
              className="text-[10px] font-bold"
            >
              {session.type || "Session"}
            </Badge>
            {session.status && (
              <Badge variant="outline" className="text-[10px] font-semibold capitalize">
                {session.status}
              </Badge>
            )}
          </div>
          <DialogTitle className="text-modal-title font-semibold text-[#102747] mt-1.5">
            {session.title}
          </DialogTitle>
          <DialogDescription className="text-xs text-[#64748B]">
            Scheduled event information and cohort details
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4">
          {/* Key metadata grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/30 p-3">
              <Calendar className="size-4 text-primary shrink-0 mt-0.5" />
              <div>
                <p className="text-[10px] font-semibold uppercase text-muted-foreground">Date</p>
                <p className="text-xs font-semibold text-foreground mt-0.5">{session.date}</p>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/30 p-3">
              <Clock className="size-4 text-primary shrink-0 mt-0.5" />
              <div>
                <p className="text-[10px] font-semibold uppercase text-muted-foreground">Time</p>
                <p className="text-xs font-semibold text-foreground mt-0.5">
                  {session.startTime || "Flexible"}
                  {session.endTime ? ` - ${session.endTime}` : ""}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/30 p-3">
              <Users className="size-4 text-primary shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase text-muted-foreground">Cohort / Batch</p>
                <p className="text-xs font-semibold text-foreground mt-0.5 truncate">
                  {session.batchName || "Assigned Cohort"}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/30 p-3">
              <BookOpen className="size-4 text-primary shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase text-muted-foreground">Course</p>
                <p className="text-xs font-semibold text-foreground mt-0.5 truncate">
                  {session.courseName || "Curriculum Track"}
                </p>
              </div>
            </div>
          </div>

          {/* Description / Topic */}
          {session.description && (
            <div className="rounded-xl border border-border bg-card p-3.5 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <Info className="size-3.5 text-primary" />
                <span>Description &amp; Agenda</span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed whitespace-pre-wrap">
                {session.description}
              </p>
            </div>
          )}

          {/* Holiday or leave notes */}
          {session.leaveType && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 flex items-start gap-2 text-xs text-amber-800">
              <Sparkles className="size-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Holiday Notice</p>
                <p className="mt-0.5 text-amber-700">{session.leaveType}</p>
              </div>
            </div>
          )}

          {/* Meeting link action */}
          {session.meetingLink && (
            <div className="pt-1">
              <Button
                asChild
                className="w-full h-10 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-xs gap-2 shadow-xs"
              >
                <a
                  href={session.meetingLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2"
                >
                  <Video className="size-4" />
                  <span>Join Live Session</span>
                  <ExternalLink className="size-3.5 opacity-80" />
                </a>
              </Button>
            </div>
          )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
