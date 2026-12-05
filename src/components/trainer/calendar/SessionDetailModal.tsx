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
              className="text-[11px] font-medium"
            >
              {session.type || "Session"}
            </Badge>
            {session.status && (
              <Badge variant="outline" className="text-[11px] font-medium capitalize">
                {session.status}
              </Badge>
            )}
          </div>
          <DialogTitle className="mt-1.5">
            {session.title}
          </DialogTitle>
          <DialogDescription className="text-xs text-[#64748B]">
            Scheduled event information and cohort details
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4">
          {/* Key metadata grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex items-start gap-2.5 rounded-[8px] border border-[#E5E7EB] bg-[#FDF3F0] p-3">
              <Calendar className="size-4 text-primary shrink-0 mt-0.5" />
              <div>
                <p className="text-[11px] font-medium uppercase text-[#64748B]">Date</p>
                <p className="text-[13px] font-medium text-[#102747] mt-0.5">{session.date}</p>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-[8px] border border-[#E5E7EB] bg-[#FDF3F0] p-3">
              <Clock className="size-4 text-primary shrink-0 mt-0.5" />
              <div>
                <p className="text-[11px] font-medium uppercase text-[#64748B]">Time</p>
                <p className="text-[13px] font-medium text-[#102747] mt-0.5">
                  {session.startTime || "Flexible"}
                  {session.endTime ? ` - ${session.endTime}` : ""}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-[8px] border border-[#E5E7EB] bg-[#FDF3F0] p-3">
              <Users className="size-4 text-primary shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase text-[#64748B]">Cohort / Batch</p>
                <p className="text-[13px] font-medium text-[#102747] mt-0.5 truncate">
                  {session.batchName || "Assigned Cohort"}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-[8px] border border-[#E5E7EB] bg-[#FDF3F0] p-3">
              <BookOpen className="size-4 text-primary shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase text-[#64748B]">Course</p>
                <p className="text-[13px] font-medium text-[#102747] mt-0.5 truncate">
                  {session.courseName || "Curriculum Track"}
                </p>
              </div>
            </div>
          </div>

          {/* Description / Topic */}
          {session.description && (
            <div className="rounded-[8px] border border-[#E5E7EB] bg-white p-3.5 space-y-1">
              <div className="flex items-center gap-1.5 text-[13px] font-medium text-[#102747]">
                <Info className="size-3.5 text-primary" />
                <span>Description &amp; Agenda</span>
              </div>
              <p className="text-[13px] text-[#64748B] leading-relaxed whitespace-pre-wrap">
                {session.description}
              </p>
            </div>
          )}

          {/* Holiday or leave notes */}
          {session.leaveType && (
            <div className="rounded-[8px] border border-amber-200 bg-amber-50/70 p-3 flex items-start gap-2 text-xs text-amber-800">
              <Sparkles className="size-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium">Holiday Notice</p>
                <p className="mt-0.5 text-amber-700">{session.leaveType}</p>
              </div>
            </div>
          )}

          {/* Meeting link action */}
          {session.meetingLink && (
            <div className="pt-1">
              <Button
                asChild
                className="w-full gap-2"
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
