"use client";
import { useEffect, useState } from "react";
import { CalendarClock, Plus, UserCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DataTable, type Column } from "@/components/data/DataTable";
import { StatusBadge } from "@/components/data/StatusBadge";
import { formatTime12 } from "@/components/ui/time-input";
import { useListQuery } from "@/hooks/useListQuery";
import { useAppSelector } from "@/store/hooks";
import type { Row } from "@/features/workspace/resources";
import { formatDateOnly } from "@/lib/dateOnly";
import AttendanceRegister from "./AttendanceRegister";
import SessionForm from "./SessionForm";

const recordColumns: Column[] = [
  { key: "traineeName", header: "Trainee", cell: (row) => <span className="font-medium">{[row.firstName, row.lastName].filter(Boolean).join(" ") || String(row.traineeName ?? "—")}</span> },
  { key: "registrationNumber", header: "Registration no.", cell: (row) => <span className="tabular-nums text-muted-foreground">{String(row.registrationNumber ?? "—")}</span> },
  { key: "sessionDate", header: "Date", cell: (row) => <span className="whitespace-nowrap tabular-nums">{formatDateOnly(row.sessionDate)}</span> },
  { key: "topic", header: "Session", cell: (row) => <span>{String(row.topic ?? "—")}</span> },
  { key: "status", header: "Attendance", cell: (row) => <StatusBadge status={row.status} /> },
];

export default function AttendancePage() {
  const permissions = useAppSelector((state) => state.auth.user?.permissions ?? []);
  const canRead = permissions.includes("attendance:read");
  const canCreate = permissions.includes("attendance:create");
  const canUpdate = permissions.includes("attendance:update");

  const [tab, setTab] = useState("sessions");
  const [sessionId, setSessionId] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Row | null>(null);

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const sessions = useListQuery("/attendance/sessions", {}, page, pageSize, canRead && tab === "sessions");

  const [rPage, setRPage] = useState(1);
  const [rSize, setRSize] = useState(20);
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  useEffect(() => {
    const id = setTimeout(() => { const next = search.trim(); setTerm(next.length >= 2 ? next : ""); setRPage(1); }, 400);
    return () => clearTimeout(id);
  }, [search]);
  const records = useListQuery("/attendance/records", { search: term || undefined }, rPage, rSize, canRead && tab === "records");

  if (!canRead) return <div role="alert" className="rounded-xl border border-border bg-card p-6 text-sm">Your account does not have access to attendance.</div>;

  const sessionColumns: Column[] = [
    { key: "date", header: "Date & time", cell: (row) => (
      <div className="whitespace-nowrap">
        <p className="font-medium tabular-nums text-foreground">{formatDateOnly(row.sessionDate)}</p>
        <p className="text-xs tabular-nums text-muted-foreground">{formatTime12(String(row.startTime ?? ""))}{row.endTime ? ` – ${formatTime12(String(row.endTime))}` : ""}</p>
      </div>
    ) },
    { key: "topic", header: "Topic", cell: (row) => <span>{String(row.topic || "—")}</span> },
    { key: "batchName", header: "Batch", cell: (row) => <span>{String(row.batchName ?? "—")}</span> },
    { key: "marked", header: "Marked", align: "right", cell: (row) => <span>{Number(row.markedCount ?? 0)}</span> },
    { key: "present", header: "Present", align: "right", cell: (row) => <span>{Number(row.presentCount ?? 0)}</span> },
    { key: "status", header: "Status", cell: (row) => <StatusBadge status={row.status} /> },
  ];

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-page-title">Attendance</h1>
          <p className="mt-1 text-sm text-muted-foreground">Schedule class sessions and take attendance for your batches.</p>
        </div>
        {canCreate && <Button onClick={() => { setEditing(null); setFormOpen(true); }}><Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />Create class session</Button>}
      </header>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList aria-label="Attendance sections">
          <TabsTrigger value="sessions">Class sessions</TabsTrigger>
          <TabsTrigger value="register">Take attendance</TabsTrigger>
          <TabsTrigger value="records">Attendance records</TabsTrigger>
        </TabsList>

        <TabsContent value="sessions">
          <DataTable caption="Class sessions" columns={sessionColumns} rows={sessions.rows} rowKey={(row) => String(row.id)} loading={sessions.loading} error={sessions.error} onRetry={sessions.reload}
            emptyTitle="No class sessions yet" emptyHint="Create a class session for one of your batches, then take attendance for it." emptyIcon={CalendarClock}
            page={page} totalPages={sessions.totalPages} totalRecords={sessions.totalRecords} onPage={setPage} pageSize={pageSize} onPageSize={(size) => { setPageSize(size); setPage(1); }}
            actions={(row) => (
              <>
                {canCreate && <Button variant="outline" size="sm" onClick={() => { setSessionId(String(row.id)); setTab("register"); }}>Take attendance</Button>}
                {canUpdate && <Button variant="ghost" size="sm" onClick={() => { setEditing(row); setFormOpen(true); }}>Edit</Button>}
              </>
            )} />
        </TabsContent>

        <TabsContent value="register">
          <AttendanceRegister canMark={canCreate} sessionId={sessionId} onSessionChange={setSessionId} />
        </TabsContent>

        <TabsContent value="records">
          <div className="mb-3 max-w-sm">
            <label htmlFor="rec-search" className="sr-only">Search attendance records</label>
            <Input id="rec-search" type="search" placeholder="Search by trainee name (2+ characters)" value={search} onChange={(event) => setSearch(event.target.value)} />
          </div>
          <DataTable caption="Attendance records" columns={recordColumns} rows={records.rows} rowKey={(row) => String(row.id)} loading={records.loading} error={records.error} onRetry={records.reload}
            emptyTitle={term ? "No records match your search" : "No attendance recorded yet"} emptyHint="Records appear after attendance is saved for a class session."
            page={rPage} totalPages={records.totalPages} totalRecords={records.totalRecords} onPage={setRPage} pageSize={rSize} onPageSize={(size) => { setRSize(size); setRPage(1); }} />
        </TabsContent>
      </Tabs>

      <SessionForm row={editing} open={formOpen} onClose={() => setFormOpen(false)} />
    </div>
  );
}
