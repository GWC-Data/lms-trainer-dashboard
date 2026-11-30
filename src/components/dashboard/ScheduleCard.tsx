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
        "h-full w-full min-w-0 max-w-full rounded-2xl border border-slate-300 bg-white shadow-md hover:shadow-lg hover:border-orange-400 transition-all overflow-hidden flex flex-col",
        className
      )}
    >
      <CardHeader className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5 bg-slate-50">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-orange-100 text-[#FF6500]">
            <Calendar className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <CardTitle className="text-[17px] font-bold text-slate-900 truncate">
              Upcoming Schedule
            </CardTitle>
            <p className="text-xs text-slate-600 truncate">Timeline of scheduled classes</p>
          </div>
        </div>
        {upcomingSchedule.length > 0 && upcomingSchedule[0].batchName && (
          <Badge tone="neutral" className="text-[9.5px] font-semibold shrink-0 self-start sm:self-center">
            {upcomingSchedule[0].batchName}
          </Badge>
        )}
      </CardHeader>

      <CardContent className="p-3 sm:p-4 pt-3.5 space-y-3 flex-1 flex flex-col">
        {upcomingSchedule.length === 0 ? (
          <div className="py-6 text-center">
            <Calendar className="mx-auto h-7 w-7 text-slate-400 mb-1.5" />
            <p className="text-xs font-bold text-slate-900">No upcoming sessions scheduled</p>
            <p className="text-[10.5px] text-slate-600 mt-0.5">Check calendar for future classes</p>
          </div>
        ) : (
          <div className="relative pl-3.5 space-y-3 before:absolute before:left-[6px] before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
            {upcomingSchedule.map((item, idx) => {
              const isPast = isPastSession(item);
              return (
                <div key={`${item.id || "session"}-${idx}`} className="relative group flex items-start gap-2.5">
                  {/* Timeline Node */}
                  <div
                    className={`absolute -left-3.5 mt-1.5 h-2 w-2 rounded-full ${
                      isPast
                        ? "bg-emerald-500 ring-3 ring-emerald-50"
                        : item.isToday
                        ? "bg-[#FF6500] ring-3 ring-[#FF6500]/20 animate-pulse"
                        : "bg-slate-400"
                    }`}
                  />
                  <div className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white p-2.5 sm:p-3 shadow-sm hover:shadow-md hover:border-orange-400 transition-all">
                    <div className="flex items-center justify-between gap-1.5 flex-wrap">
                      <span className="text-[9.5px] font-bold text-slate-600">
                        {item.date} · {item.time}
                      </span>
                      {isPast && (
                        <Badge tone="green" className="text-[8.5px] px-1.5 py-0">
                          Completed
                        </Badge>
                      )}
                      {(item.batchName || item.batch) && (
                        <span className="text-[10.5px] font-semibold text-slate-600">
                          {item.batchName || item.batch}
                        </span>
                      )}
                    </div>

                    <p
                      className={`mt-0.5 text-xs sm:text-[13px] font-bold text-slate-900 truncate ${
                        isPast ? "opacity-60 line-through" : ""
                      }`}
                      title={item.title}
                    >
                      {item.title}
                    </p>

                    {item.description && (
                      <p
                        className={`text-[11px] text-slate-600 line-clamp-2 mt-0.5 leading-relaxed ${
                          isPast ? "opacity-60" : ""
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
            className="w-full justify-center text-xs font-semibold py-1.5 rounded-xl border border-slate-300 bg-white text-slate-900 hover:bg-[#FFF0E6] hover:text-[#FF6500] hover:border-orange-400 transition-all shadow-xs h-8 cursor-pointer"
          >
            Open Full Calendar View <ArrowRight className="ml-1 h-3 w-3" />
          </Button>
        </Link>
      </CardContent>
    </Card>
  );
}
