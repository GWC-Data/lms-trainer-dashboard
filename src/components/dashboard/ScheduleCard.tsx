import React from "react";
import Link from "next/link";
import { Calendar, ArrowRight, Building2 } from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { DashboardScheduleItem } from "@/services/types/trainerDashboard.types";

interface ScheduleCardProps {
  upcomingSchedule: DashboardScheduleItem[];
  showInstitution?: boolean;
  className?: string;
}

export function ScheduleCard({
  upcomingSchedule,
  showInstitution = false,
  className,
}: ScheduleCardProps) {
  function isPastSession(item: DashboardScheduleItem): boolean {
    if (item.isPast) return true;
    if (!item.isToday) return false;
    const match = item.time.match(/(\d+):(\d+)\s*(AM|PM)/i);
    if (!match) return false;
    let sessionHour = parseInt(match[1], 10);
    const minute = parseInt(match[2], 10);
    const ampm = match[3].toUpperCase();

    if (ampm === "PM" && sessionHour < 12) sessionHour += 12;
    if (ampm === "AM" && sessionHour === 12) sessionHour = 0;

    const now = new Date();
    if (now.getHours() > sessionHour) return true;
    if (now.getHours() === sessionHour && now.getMinutes() >= minute) return true;
    return false;
  }

  return (
    <Card
      className={cn(
        "flex h-full w-full min-w-0 max-w-full flex-col overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white shadow-none",
        className
      )}
    >
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 border-b border-[#E5E7EB] bg-[#F8FAFC] px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden="true"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] border border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]"
          >
            <Calendar className="h-4 w-4 stroke-[1.75]" />
          </span>
          <div className="min-w-0">
            <CardTitle className="truncate text-[15px] font-semibold leading-5 text-[#142B49]">
              Upcoming Schedule
            </CardTitle>
            <p className="mt-0.5 truncate text-[12px] font-normal leading-4 text-[#64748B]">
              Timeline of scheduled classes
            </p>
          </div>
        </div>
        {upcomingSchedule.length > 0 && (
          <Badge tone="neutral" className="h-5 shrink-0 px-2 text-[11px] font-medium tabular-nums">
            {upcomingSchedule.length}
          </Badge>
        )}
      </CardHeader>

      <CardContent className="flex flex-1 flex-col gap-3 p-4">
        {upcomingSchedule.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center rounded-[8px] border border-dashed border-[#E2E8F0] bg-[#F8FAFC]/70 px-5 py-7 text-center">
            <span
              aria-hidden="true"
              className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-[10px] border border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]"
            >
              <Calendar className="h-5 w-5 stroke-[1.75]" />
            </span>
            <p className="text-[14px] font-semibold leading-5 text-[#142B49]">
              No upcoming sessions scheduled
            </p>
            <p className="mt-1 max-w-xs text-[12.5px] font-normal leading-[18px] text-[#64748B]">
              Check the calendar or schedule a class session for your batches.
            </p>
            <Button
              asChild
              size="sm"
              className="mt-4 h-9 rounded-[6px] px-4 text-[12.5px] font-medium"
            >
              <Link href="/trainer/calendar">
                <span>Open calendar</span>
                <ArrowRight className="ml-1.5 h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        ) : (
          <>
            <div className="relative space-y-2.5 pl-4 before:absolute before:bottom-2 before:left-[5px] before:top-2 before:w-0.5 before:bg-[#E5E7EB]">
              {upcomingSchedule.map((item, idx) => {
                const isPast = isPastSession(item);
                return (
                  <div key={`${item.id || "session"}-${idx}`} className="relative flex items-start gap-2.5">
                    <div
                      className={cn(
                        "absolute -left-4 mt-2 h-2.5 w-2.5 rounded-full border-2 border-white",
                        isPast
                          ? "bg-emerald-500 ring-2 ring-emerald-100"
                          : item.isToday
                            ? "bg-[#DE896A] ring-2 ring-[#DE896A]/25"
                            : "bg-[#94A3B8]"
                      )}
                    />
                    <div className="min-w-0 flex-1 rounded-[8px] border border-[#E5E7EB] bg-white px-3 py-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="text-[11.5px] font-medium text-[#64748B] tabular-nums">
                          {item.date} · {item.time}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {item.isToday && !isPast && (
                            <span className="rounded-[4px] bg-[#FDF3F0] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#8C4438]">
                              Today
                            </span>
                          )}
                          {isPast && (
                            <Badge tone="green" className="h-[18px] px-1.5 py-0 text-[10px]">
                              Completed
                            </Badge>
                          )}
                        </div>
                      </div>

                      <p
                        className={cn(
                          "mt-1 truncate text-[13.5px] font-semibold leading-5 text-[#142B49]",
                          isPast && "line-through opacity-60"
                        )}
                        title={item.title}
                      >
                        {item.title}
                      </p>

                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-[#64748B]">
                        {(item.batchName || item.batch) && (
                          <span className="font-medium text-[#475569]">{item.batchName || item.batch}</span>
                        )}
                        {showInstitution && item.institutionName && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex min-w-0 items-center gap-1 truncate max-w-[190px]" title={item.institutionName}>
                              <Building2 className="h-3 w-3 shrink-0 text-[#DE896A]" aria-hidden="true" />
                              <span className="truncate">{item.institutionName}</span>
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-auto pt-1">
              <Button
                asChild
                variant="outline"
                size="sm"
                className="h-8 w-full justify-center rounded-[6px] text-[12px] font-medium"
              >
                <Link href="/trainer/calendar">
                  <span>Open calendar</span>
                  <ArrowRight className="ml-1.5 h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
