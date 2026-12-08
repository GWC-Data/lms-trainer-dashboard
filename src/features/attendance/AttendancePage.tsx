"use client";

import { useState } from "react";
import { History, ClipboardCheck } from "lucide-react";
import { PageHeader } from "@/components/layouts/PageHeader";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAppSelector } from "@/store/hooks";
import AttendanceHistory from "./AttendanceHistory";
import TakeAttendance, { type HistoryFilter } from "./TakeAttendance";
import { EditAttendance } from "./EditAttendance";
import type { Row } from "@/features/workspace/resources";

/**
 * Trainer attendance.
 *
 * Take attendance: institution -> batch -> date/time -> Excel template -> upload -> preview -> submit
 * (the session and every record are saved only on the final submit, in one transaction).
 * Attendance history: submitted registers by session, with View attendance and corrections.
 *
 * The previous "Class sessions" tab and Create session flow were removed from this page only.
 * SessionForm.tsx, AttendanceRegister.tsx and the backend session endpoints are unchanged, and the previous page is
 * kept in AttendancePage.legacy.tsx for reference / reactivation.
 */
export default function AttendancePage() {
  const permissions = useAppSelector((state) => state.auth.user?.permissions ?? []);
  const canRead = permissions.includes("attendance:read");
  const canCreate = permissions.includes("attendance:create");
  const [tab, setTab] = useState(canCreate ? "take" : "history");
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter | undefined>(undefined);
  // A session opened from history for editing; while set, the Take attendance tab shows the edit screen.
  const [editing, setEditing] = useState<Row | null>(null);

  if (!canRead) {
    return (
      <div role="alert" className="rounded-[8px] border border-[#E5E7EB] bg-white p-6 text-sm text-[#102747]">
        Your account does not have access to attendance.
      </div>
    );
  }

  const triggerClass =
    "h-10 gap-1.5 px-4 py-0 text-[13px] font-medium duration-150 data-[state=active]:border-[#DE896A] data-[state=active]:text-[#8C4438]";

  return (
    <div className="space-y-3.5">
      <PageHeader title="Attendance" />

      <Tabs
        value={tab}
        onValueChange={(next) => {
          if (next === "history") setHistoryFilter(undefined);
          setTab(next);
        }}
      >
        <TabsList aria-label="Attendance sections" className="shrink-0 [&::-webkit-scrollbar]:hidden [scrollbar-width:none]">
          {canCreate && (
            <TabsTrigger value="take" className={triggerClass}>
              <ClipboardCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              Take attendance
            </TabsTrigger>
          )}
          <TabsTrigger value="history" className={triggerClass}>
            <History className="h-4 w-4 shrink-0" aria-hidden="true" />
            Attendance history
          </TabsTrigger>
        </TabsList>

        {canCreate && (
          <TabsContent value="take" className="mt-3.5">
            {editing ? (
              <EditAttendance
                key={String(editing.id)}
                session={editing}
                onCancel={() => setEditing(null)}
                onSaved={() => {
                  // Back to the plain history list: no filters are applied on the user's behalf.
                  setHistoryFilter(undefined);
                  setEditing(null);
                  setTab("history");
                }}
              />
            ) : (
              <TakeAttendance
                onViewHistory={(filter) => {
                  setHistoryFilter(filter);
                  setTab("history");
                }}
              />
            )}
          </TabsContent>
        )}

        <TabsContent value="history" className="mt-3.5">
          <AttendanceHistory
            key={historyFilter ? JSON.stringify(historyFilter) : "plain"}
            initialFilter={historyFilter}
            onEdit={
              canCreate
                ? (session) => {
                    setEditing(session);
                    setTab("take");
                  }
                : undefined
            }
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
