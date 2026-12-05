import React from "react";
import Link from "next/link";
import { Calendar, ArrowRight } from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { DashboardScheduleItem } from "@/services/types/trainerDashboard.types";

interface ScheduleCardProps {
  upcomingSchedule: DashboardScheduleItem[];
  className?: string;
}

export function ScheduleCard({
  upcomingSchedule,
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
        "h-full w-full min-w-0 max-w-full rounded-[8px] border border-[#E5E7EB] bg-white shadow-none overflow-hidden flex flex-col",
        className
      )}
    >
      <CardHeader className="flex min-h-[44px] flex-wrap sm:flex-nowrap flex-row items-center justify-between gap-2 space-y-0 border-b border-[#E5E7EB] bg-[#FDF3F0] px-3.5 py-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] bg-[#FDF3F0] text-[#DE896A]">
            <Calendar className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <CardTitle className="truncate text-[14.5px] font-semibold leading-5 text-[#142B49]">
              Upcoming Schedule
            </CardTitle>
            <p className="truncate text-[11.5px] font-normal leading-4 text-[#64748B]">
              Timeline of scheduled classes
            </p>
          </div>
        </div>
        {upcomingSchedule.length > 0 && upcomingSchedule[0].batchName && (
          <Badge tone="neutral" className="h-[20px] px-2 py-0 text-[10.5px] font-medium shrink-0">
            {upcomingSchedule[0].batchName}
          </Badge>
        )}
      </CardHeader>

      <CardContent className="p-3 space-y-2 flex-1 flex flex-col">
        {upcomingSchedule.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center px-3 py-4 text-center">
            <Calendar className="mx-auto h-6 w-6 text-[#64748B] mb-1.5" aria-hidden="true" />
            <p className="text-[13px] font-medium text-[#142B49]">No upcoming sessions scheduled</p>
            <p className="text-[12px] font-normal text-[#64748B] mt-0.5">Check calendar for future classes</p>
          </div>
        ) : (
          <div className="relative pl-3.5 space-y-2 before:absolute before:left-[6px] before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
            {upcomingSchedule.map((item, idx) => {
              const isPast = isPastSession(item);
              return (
                <div key={`${item.id || "session"}-${idx}`} className="relative group flex items-start gap-2.5">
                  <div
                    className={`absolute -left-3.5 mt-1.5 h-2 w-2 rounded-full ${isPast
                        ? "bg-emerald-500 ring-3 ring-emerald-50"
                        : item.isToday
                          ? "bg-[#DE896A] ring-3 ring-[#DE896A]/20 animate-pulse"
                          : "bg-slate-400"
                      }`}
                  />
                  <div className="min-w-0 flex-1 rounded-[8px] border border-[#E5E7EB] bg-white p-2.5">
                    <div className="flex items-center justify-between gap-1.5 flex-wrap">
                      <span className="text-[11.5px] font-medium text-[#64748B] tabular-nums">
                        {item.date} · {item.time}
                      </span>
                      {isPast && (
                        <Badge tone="green" className="h-[20px] px-1.5 py-0 text-[10px]">
                          Completed
                        </Badge>
                      )}
                      {(item.batchName || item.batch) && (
                        <span className="text-[11px] font-medium text-[#64748B]">
                          {item.batchName || item.batch}
                        </span>
                      )}
                    </div>

                    <p
                      className={`mt-0.5 text-[13px] font-medium text-[#142B49] truncate ${isPast ? "opacity-60 line-through" : ""
                        }`}
                      title={item.title}
                    >
                      {item.title}
                    </p>

                    {item.description && (
                      <p
                        className={`text-[11.5px] text-[#64748B] line-clamp-2 mt-0.5 leading-snug ${isPast ? "opacity-60" : ""
                          }`}
                      >
                        {item.description}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <Link href="/trainer/calendar" className="block pt-0.5 mt-auto">
          <Button
            variant="outline"
            size="sm"
            className="w-full justify-center text-[12px] font-medium h-8 rounded-[6px] cursor-pointer"
          >
            Open calendar <ArrowRight className="ml-1.5 h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </Link>
      </CardContent>
    </Card>
  );
}
