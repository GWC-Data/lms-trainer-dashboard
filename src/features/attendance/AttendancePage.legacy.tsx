"use client";
import { ResponsiveFilters } from "@/components/data/ResponsiveFilters";
import { useCallback, useEffect, useState } from "react";
import {
  CalendarClock,
  ClipboardCheck,
  Ellipsis,
  Pencil,
  Plus,
  RefreshCw,
  SearchX,
  UserCheck,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { DatePicker } from "@/components/ui/date-picker";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/Input";
import { DropdownSelect } from "@/components/ui/Select";
import { Skeleton } from "@/components/ui/Skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { PageHeader } from "@/components/layouts/PageHeader";
import { DataTable, type Column } from "@/components/data/DataTable";
import { StatusBadge } from "@/components/data/StatusBadge";
import { formatTime12 } from "@/components/ui/time-input";
import { useListQuery } from "@/hooks/useListQuery";
import { useAppSelector } from "@/store/hooks";
import { listAll, type Envelope } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { formatDateOnly } from "@/lib/dateOnly";
import { onDataChanged } from "@/lib/dataEvents";
import { deduplicatedGet } from "@/services/api/apiClient";
import AttendanceRegister from "./AttendanceRegister";
import SessionForm from "./SessionForm";

const SESSION_STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "OPEN", label: "Open" },
  { value: "CLOSED", label: "Closed" },
];

const ATTENDANCE_STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "PRESENT", label: "Present" },
  { value: "ABSENT", label: "Absent" },
  { value: "LATE", label: "Late" },
  { value: "EXCUSED", label: "Excused" },
];

interface AttendanceOverviewCounts {
  totalSessions: number;
  markedRecords: number;
  attendanceRate: number | null;
}

const recordColumns: Column[] = [
  {
    key: "traineeName",
    header: "Trainee",
    minWidth: 185,
    flex: 1.5,
    tooltipValue: (row) =>
      [row.firstName, row.lastName].filter(Boolean).join(" ") || String(row.traineeName ?? "—"),
    cell: (row) => {
      const name =
        [row.firstName, row.lastName].filter(Boolean).join(" ") ||
        String(row.traineeName ?? "—");
      return (
        <span className="block w-full truncate text-[13px] font-medium text-[#102747]">
          {name}
        </span>
      );
    },
  },
  {
    key: "registrationNumber",
    header: "Registration no.",
    minWidth: 130,
    maxWidth: 180,
    flex: 1,
    cell: (row) => (
      <span className="truncate text-[13px] font-normal text-[#64748B] tabular-nums">
        {String(row.registrationNumber ?? "—")}
      </span>
    ),
  },
  {
    key: "sessionDate",
    header: "Date",
    minWidth: 110,
    maxWidth: 135,
    cell: (row) => (
      <span className="whitespace-nowrap text-[13px] font-normal text-[#102747] tabular-nums">
        {formatDateOnly(row.sessionDate) || "—"}
      </span>
    ),
  },
  {
    key: "topic",
    header: "Session",
    minWidth: 175,
    flex: 1.3,
    tooltipValue: (row) => {
      const topic = String(row.topic || "Class session");
      const batch = String(row.batchName ?? "").trim();
      return batch ? `${topic} — ${batch}` : topic;
    },
    cell: (row) => {
      const topic = String(row.topic || "Class session");
      const batch = String(row.batchName ?? "").trim();
      return (
        <div className="min-w-0 leading-tight">
          <p className="truncate text-[13px] font-medium text-[#102747]">{topic}</p>
          {batch && <p className="mt-[3px] truncate text-[12px] text-[#64748B]">{batch}</p>}
        </div>
      );
    },
  },
  {
    key: "status",
    header: "Attendance",
    align: "center",
    headerClass: "[&_.ag-header-cell-label]:justify-center",
    minWidth: 110,
    maxWidth: 140,
    cell: (row) => (
      <StatusBadge status={row.status} className="inline-flex h-[22px] items-center self-center text-[12px] leading-[18px]" />
    ),
  },
];

export default function AttendancePage() {
  const permissions = useAppSelector((state) => state.auth.user?.permissions ?? []);
  const canRead = permissions.includes("attendance:read");
  const canReadBatches = permissions.includes("batch:read");
  const canCreate = permissions.includes("attendance:create");
  const canUpdate = permissions.includes("attendance:update");

  const [tab, setTab] = useState("sessions");
  const [sessionId, setSessionId] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Row | null>(null);

  const [batches, setBatches] = useState<Row[]>([]);
  const [counts, setCounts] = useState<AttendanceOverviewCounts | null>(null);
  const [countsLoading, setCountsLoading] = useState(true);
  const [countsFailed, setCountsFailed] = useState(false);
  const [countsTick, setCountsTick] = useState(0);

  // Class sessions tab state
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [sessionSearch, setSessionSearch] = useState("");
  const [sessionTerm, setSessionTerm] = useState("");
  const [sessionBatchFilter, setSessionBatchFilter] = useState("");
  const [sessionStatusFilter, setSessionStatusFilter] = useState("");

  // Attendance records tab state
  const [rPage, setRPage] = useState(1);
  const [rSize, setRSize] = useState(10);
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [recordBatchFilter, setRecordBatchFilter] = useState("");
  const [recordStatusFilter, setRecordStatusFilter] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  useEffect(() => {
    if (!canRead || !canReadBatches) return;
    let cancelled = false;
    listAll("/batches")
      .then((rows) => {
        if (!cancelled) setBatches(rows);
      })
      .catch(() => {
        if (!cancelled) setBatches([]);
      });
    return () => {
      cancelled = true;
    };
  }, [canRead, canReadBatches]);

  useEffect(() => {
    const offSessions = onDataChanged(() => setCountsTick((n) => n + 1), "/attendance/sessions");
    const offRecords = onDataChanged(() => setCountsTick((n) => n + 1), "/attendance/records");
    return () => {
      offSessions();
      offRecords();
    };
  }, []);

  const loadCounts = useCallback(async () => {
    if (!canRead) {
      setCountsLoading(false);
      return;
    }
    setCountsLoading(true);
    setCountsFailed(false);
    try {
      const [sessionsRes, recordsRes, presentRes, lateRes, excusedRes] = await Promise.all([
        deduplicatedGet<Envelope<Row[]>>("/attendance/sessions", { params: { page: 1, limit: 1 } }),
        deduplicatedGet<Envelope<Row[]>>("/attendance/records", { params: { page: 1, limit: 1 } }),
        deduplicatedGet<Envelope<Row[]>>("/attendance/records", {
          params: { page: 1, limit: 1, attendanceStatus: "PRESENT" },
        }),
        deduplicatedGet<Envelope<Row[]>>("/attendance/records", {
          params: { page: 1, limit: 1, attendanceStatus: "LATE" },
        }),
        deduplicatedGet<Envelope<Row[]>>("/attendance/records", {
          params: { page: 1, limit: 1, attendanceStatus: "EXCUSED" },
        }),
      ]);

      const totalSessions = sessionsRes?.pagination?.totalRecords;
      const markedRecords = recordsRes?.pagination?.totalRecords;
      const presentCount = presentRes?.pagination?.totalRecords;
      const lateCount = lateRes?.pagination?.totalRecords;
      const excusedCount = excusedRes?.pagination?.totalRecords;

      if (
        typeof totalSessions !== "number" ||
        typeof markedRecords !== "number" ||
        typeof presentCount !== "number" ||
        typeof lateCount !== "number" ||
        typeof excusedCount !== "number"
      ) {
        setCountsFailed(true);
        setCounts(null);
        return;
      }

      // Matches trainerDashboard calculation: (PRESENT + LATE) / non-EXCUSED marked records.
      const denominator = markedRecords - excusedCount;
      const attendanceRate =
        denominator > 0 ? Math.round(((presentCount + lateCount) / denominator) * 100) : null;

      setCounts({ totalSessions, markedRecords, attendanceRate });
    } catch {
      setCountsFailed(true);
      setCounts(null);
    } finally {
      setCountsLoading(false);
    }
  }, [canRead]);

  useEffect(() => {
    void loadCounts();
  }, [loadCounts, countsTick]);

  useEffect(() => {
    const next = sessionSearch.trim();
    const resolved = next.length >= 2 ? next : "";
    if (resolved === sessionTerm) return;
    const id = setTimeout(() => {
      setSessionTerm(resolved);
      setPage(1);
    }, 400);
    return () => clearTimeout(id);
  }, [sessionSearch, sessionTerm]);

  useEffect(() => {
    const next = search.trim();
    const resolved = next.length >= 2 ? next : "";
    if (resolved === term) return;
    const id = setTimeout(() => {
      setTerm(resolved);
      setRPage(1);
    }, 400);
    return () => clearTimeout(id);
  }, [search, term]);

  const sessions = useListQuery(
    "/attendance/sessions",
    {
      search: sessionTerm || undefined,
      batchId: sessionBatchFilter || undefined,
      sessionStatus: sessionStatusFilter || undefined,
    },
    page,
    pageSize,
    canRead && tab === "sessions"
  );

  const records = useListQuery(
    "/attendance/records",
    {
      search: term || undefined,
      batchId: recordBatchFilter || undefined,
      attendanceStatus: recordStatusFilter || undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
    },
    rPage,
    rSize,
    canRead && tab === "records"
  );

  if (!canRead) {
    return (
      <div role="alert" className="rounded-[8px] border border-[#E5E7EB] bg-white p-6 text-sm text-[#102747]">
        Your account does not have access to attendance.
      </div>
    );
  }

  const hasSessionFilters = Boolean(sessionTerm || sessionBatchFilter || sessionStatusFilter);
  const clearSessionFilters = () => {
    setSessionSearch("");
    setSessionTerm("");
    setSessionBatchFilter("");
    setSessionStatusFilter("");
    setPage(1);
  };

  const hasRecordFilters = Boolean(
    term || recordBatchFilter || recordStatusFilter || startDate || endDate
  );
  const clearRecordFilters = () => {
    setSearch("");
    setTerm("");
    setRecordBatchFilter("");
    setRecordStatusFilter("");
    setStartDate("");
    setEndDate("");
    setRPage(1);
  };

  const sessionColumns: Column[] = [
    {
      key: "topic",
      header: "Topic",
      minWidth: 140,
      flex: 1.9,
      tooltipValue: (row) => String(row.topic || "Class session"),
      cell: (row) => {
        const topic = String(row.topic || "Class session");
        return (
          <span className="block w-full truncate text-[13px] font-medium text-[#142B49]">
            {topic}
          </span>
        );
      },
    },
    {
      key: "date",
      header: "Date & time",
      minWidth: 150,
      flex: 1.9,
      cell: (row) => (
        <div className="min-w-0 leading-tight whitespace-nowrap">
          <p className="text-[13px] font-medium tabular-nums text-[#142B49]">
            {formatDateOnly(row.sessionDate) || "—"}
          </p>
          <p className="mt-[3px] text-[11.5px] font-normal tabular-nums text-[#64748B]">
            {formatTime12(String(row.startTime ?? ""))}
            {row.endTime ? ` – ${formatTime12(String(row.endTime))}` : ""}
          </p>
        </div>
      ),
    },
    {
      key: "batchName",
      header: "Batch",
      minWidth: 200,
      flex: 2.7,
      tooltipValue: (row) => {
        const name = String(row.batchName ?? "—");
        const code = String(row.batchCode ?? "").trim();
        return code ? `${name} (${code})` : name;
      },
      cell: (row) => {
        const name = String(row.batchName ?? "—");
        const code = String(row.batchCode ?? "").trim();
        return (
          <span
            className="block w-full truncate text-[13px] font-normal text-[#102747]"
          >
            {name}
          </span>
        );
      },
    },
    {
      key: "attendance",
      header: "Attendance",
      align: "center",
      headerClass: "[&_.ag-header-cell-label]:justify-center",
      minWidth: 112,
      maxWidth: 160,
      flex: 1.3,
      tooltipValue: (row) =>
        `${Number(row.presentCount ?? 0)} present · ${Number(row.markedCount ?? 0)} marked`,
      cell: (row) => {
        const marked = Number(row.markedCount ?? 0);
        const present = Number(row.presentCount ?? 0);
        return (
          <div
            className="leading-tight text-center tabular-nums"
          >
            <p className="text-[13px] font-medium text-[#102747]">
              {present} / {marked}
            </p>
            <p className="mt-[3px] text-[11px] font-normal text-[#64748B]">present / marked</p>
          </div>
        );
      },
    },
    {
      key: "status",
      header: "Status",
      align: "center",
      headerClass: "[&_.ag-header-cell-label]:justify-center",
      minWidth: 92,
      maxWidth: 120,
      flex: 0.9,
      cell: (row) => (
        <StatusBadge status={row.status} className="inline-flex h-[22px] items-center self-center text-[12px] leading-[18px]" />
      ),
    },
  ];

  const sessionsToolbar = (
    <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
      <div className="min-w-0 flex-1">
        <label htmlFor="sessions-search" className="sr-only">
          Search class sessions
        </label>
        <Input
          id="sessions-search"
          type="search"
          placeholder="Search topic or batch..."
          value={sessionSearch}
          onChange={(e) => setSessionSearch(e.target.value)}
          className="h-[34px]"
        />
      </div>

      <ResponsiveFilters activeCount={[sessionBatchFilter, sessionStatusFilter].filter(Boolean).length} trailing={
<Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-[34px] w-[34px] shrink-0"
              onClick={() => {
                sessions.reload();
                setCountsTick((n) => n + 1);
              }}
              disabled={sessions.loading}
              aria-label="Refresh class sessions"
            >
              <RefreshCw
                className={`h-4 w-4 ${sessions.loading ? "animate-spin motion-reduce:animate-none text-[#DE896A]" : ""}`}
                aria-hidden="true"
              />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Refresh sessions</TooltipContent>
        </Tooltip>
}>
        {batches.length > 0 && (
          <div className="w-full sm:w-[200px]">
            <DropdownSelect
              className="h-[34px]"
              aria-label="Filter sessions by batch"
              value={sessionBatchFilter}
              onValueChange={(val) => {
                setSessionBatchFilter(val);
                setPage(1);
              }}
              placeholder="All batches"
              options={[
                { value: "", label: "All batches" },
                ...batches.map((b) => ({ value: String(b.id), label: String(b.name) })),
              ]}
            />
          </div>
        )}

        <div className="w-full sm:w-[150px]">
          <DropdownSelect
            className="h-[34px]"
            aria-label="Filter sessions by status"
            value={sessionStatusFilter}
            onValueChange={(val) => {
              setSessionStatusFilter(val);
              setPage(1);
            }}
            placeholder="All statuses"
            options={SESSION_STATUS_OPTIONS}
          />
        </div>

        </ResponsiveFilters>
    </div>
  );

  const recordsToolbar = (
    <div className="flex flex-col gap-2.5 xl:flex-row xl:items-center">
      <div className="min-w-0 flex-1">
        <label htmlFor="rec-search" className="sr-only">
          Search attendance records
        </label>
        <Input
          id="rec-search"
          type="search"
          placeholder="Search trainee or registration no..."
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="h-[34px]"
        />
      </div>

      <ResponsiveFilters activeCount={[recordBatchFilter, recordStatusFilter, startDate, endDate].filter(Boolean).length} trailing={
<Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-[34px] w-[34px] shrink-0"
              onClick={() => {
                records.reload();
                setCountsTick((n) => n + 1);
              }}
              disabled={records.loading}
              aria-label="Refresh attendance records"
            >
              <RefreshCw
                className={`h-4 w-4 ${records.loading ? "animate-spin motion-reduce:animate-none text-[#DE896A]" : ""}`}
                aria-hidden="true"
              />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Refresh records</TooltipContent>
        </Tooltip>
}>
        {batches.length > 0 && (
          <div className="w-full sm:w-[190px]">
            <DropdownSelect
              className="h-[34px]"
              aria-label="Filter records by batch"
              value={recordBatchFilter}
              onValueChange={(val) => {
                setRecordBatchFilter(val);
                setRPage(1);
              }}
              placeholder="All batches"
              options={[
                { value: "", label: "All batches" },
                ...batches.map((b) => ({ value: String(b.id), label: String(b.name) })),
              ]}
            />
          </div>
        )}

        <div className="w-full sm:w-[140px]">
          <DropdownSelect
            className="h-[34px]"
            aria-label="Filter records by status"
            value={recordStatusFilter}
            onValueChange={(val) => {
              setRecordStatusFilter(val);
              setRPage(1);
            }}
            placeholder="All statuses"
            options={ATTENDANCE_STATUS_OPTIONS}
          />
        </div>

        <div className="w-full sm:w-[148px]">
          <label htmlFor="rec-from" className="sr-only">
            From date
          </label>
          <DatePicker
            id="rec-from"
            value={startDate}
            max={endDate || undefined}
            clearable
            placeholder="From date"
            onChange={(val) => {
              setStartDate(val);
              setRPage(1);
            }}
          />
        </div>

        <div className="w-full sm:w-[148px]">
          <label htmlFor="rec-to" className="sr-only">
            To date
          </label>
          <DatePicker
            id="rec-to"
            value={endDate}
            min={startDate || undefined}
            clearable
            placeholder="To date"
            onChange={(val) => {
              setEndDate(val);
              setRPage(1);
            }}
          />
        </div>

        </ResponsiveFilters>
    </div>
  );

  const isRegisterTab = tab === "register";

  return (
    <div
      className={
        isRegisterTab
          ? "flex flex-col gap-3.5 lg:h-[calc(100dvh-80px)] lg:min-h-[480px]"
          : "space-y-3.5"
      }
    >
      <PageHeader
        title="Attendance"
        action={
          canCreate && (
            <Button
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
              className="h-[34px] px-3.5 text-[13px] font-medium"
            >
              <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Create session
            </Button>
          )
        }
      />

      <Tabs
        value={tab}
        onValueChange={setTab}
        className={isRegisterTab ? "flex flex-col lg:min-h-0 lg:flex-1" : undefined}
      >
        <TabsList aria-label="Attendance sections" className="shrink-0 [&::-webkit-scrollbar]:hidden [scrollbar-width:none]">
          <TabsTrigger
            value="sessions"
            className="h-10 px-4 py-0 text-[13px] font-medium duration-150 data-[state=active]:border-[#DE896A] data-[state=active]:text-[#8C4438]"
          >
            Class sessions
          </TabsTrigger>
          <TabsTrigger
            value="register"
            className="h-10 px-4 py-0 text-[13px] font-medium duration-150 data-[state=active]:border-[#DE896A] data-[state=active]:text-[#8C4438]"
          >
            Take attendance
          </TabsTrigger>
          <TabsTrigger
            value="records"
            className="h-10 px-4 py-0 text-[13px] font-medium duration-150 data-[state=active]:border-[#DE896A] data-[state=active]:text-[#8C4438]"
          >
            Attendance records
          </TabsTrigger>
        </TabsList>

        <TabsContent value="sessions" className="mt-3.5 space-y-3.5">
          {!countsFailed && (countsLoading || counts) && (
            <div className="grid grid-cols-1 gap-3.5 min-[480px]:grid-cols-2 lg:grid-cols-3 [&>:last-child:nth-child(odd)]:min-[480px]:max-lg:col-span-2">
              <div className="flex min-h-[78px] items-center justify-between gap-4 rounded-[8px] border border-[#E5E7EB] bg-white p-4">
                <div className="min-w-0">
                  <p className="text-[12px] font-medium leading-[16px] text-[#64748B]">
                    Total class sessions
                  </p>
                  {countsLoading && !counts ? (
                    <Skeleton className="mt-1 h-[30px] w-14" />
                  ) : (
                    <p className="mt-1 text-[26px] font-semibold leading-[30px] text-[#102747] tabular-nums">
                      {counts?.totalSessions ?? 0}
                    </p>
                  )}
                </div>
                <CalendarClock
                  className="h-5 w-5 shrink-0 text-[#DE896A] stroke-[1.75]"
                  aria-hidden="true"
                />
              </div>

              <div className="flex min-h-[78px] items-center justify-between gap-4 rounded-[8px] border border-[#E5E7EB] bg-white p-4">
                <div className="min-w-0">
                  <p className="text-[12px] font-medium leading-[16px] text-[#64748B]">
                    Marked attendance
                  </p>
                  {countsLoading && !counts ? (
                    <Skeleton className="mt-1 h-[30px] w-14" />
                  ) : (
                    <p className="mt-1 text-[26px] font-semibold leading-[30px] text-[#102747] tabular-nums">
                      {counts?.markedRecords ?? 0}
                    </p>
                  )}
                </div>
                <ClipboardCheck
                  className="h-5 w-5 shrink-0 text-[#6366F1] stroke-[1.75]"
                  aria-hidden="true"
                />
              </div>

              <div className="flex min-h-[78px] items-center justify-between gap-4 rounded-[8px] border border-[#E5E7EB] bg-white p-4">
                <div className="min-w-0">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <p className="w-fit text-[12px] font-medium leading-[16px] text-[#64748B]">
                        Attendance rate
                      </p>
                    </TooltipTrigger>
                    <TooltipContent>Present and late records divided by non-excused marked records</TooltipContent>
                  </Tooltip>
                  {countsLoading && !counts ? (
                    <Skeleton className="mt-1 h-[30px] w-14" />
                  ) : (
                    <p className="mt-1 text-[26px] font-semibold leading-[30px] text-[#102747] tabular-nums">
                      {counts?.attendanceRate == null ? "—" : `${counts.attendanceRate}%`}
                    </p>
                  )}
                </div>
                <UserCheck
                  className="h-5 w-5 shrink-0 text-[#10B981] stroke-[1.75]"
                  aria-hidden="true"
                />
              </div>
            </div>
          )}

          <DataTable
            caption="Class sessions"
            columns={sessionColumns}
            rows={sessions.rows}
            rowKey={(row) => String(row.id)}
            rowHeight={52}
            actionsWidth={canUpdate ? 176 : 140}
            actionsMinWidth={canUpdate ? 168 : 132}
            actionsHeaderClass="[&_.ag-header-cell-label]:justify-end"
            footerClassName="min-h-[44px] px-3 py-2"
            toolbar={sessionsToolbar}
            loading={sessions.loading}
            error={sessions.error}
            onRetry={sessions.reload}
            emptyTitle={hasSessionFilters ? "No matching class sessions" : "No class sessions yet"}
            emptyHint={
              hasSessionFilters
                ? "Try adjusting your search or clearing the active filters."
                : "Create a class session for one of your batches, then take attendance for it."
            }
            emptyIcon={hasSessionFilters ? SearchX : CalendarClock}
            emptyAction={
              hasSessionFilters ? (
                <Button variant="outline" size="sm" onClick={clearSessionFilters}>
                  Clear filters
                </Button>
              ) : canCreate ? (
                <Button
                  size="sm"
                  onClick={() => {
                    setEditing(null);
                    setFormOpen(true);
                  }}
                >
                  <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
                  Create session
                </Button>
              ) : undefined
            }
            page={page}
            totalPages={sessions.totalPages}
            totalRecords={sessions.totalRecords}
            onPage={setPage}
            pageSize={pageSize}
            onPageSize={(size) => {
              setPageSize(size);
              setPage(1);
            }}
            actions={(row) => (
              <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                {canCreate && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSessionId(String(row.id));
                      setTab("register");
                    }}
                    className="h-[30px] rounded-[6px] px-2.5 text-[12px] font-medium"
                  >
                    Take attendance
                  </Button>
                )}
                {canUpdate && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`More actions for ${String(row.topic || "class session")}`}
                        className="h-[30px] w-[30px] rounded-[6px] text-[#64748B] hover:bg-[#FDF3F0] hover:text-[#DE896A]"
                      >
                        <Ellipsis className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-40">
                      <DropdownMenuItem
                        onSelect={() => {
                          setEditing(row);
                          setFormOpen(true);
                        }}
                      >
                        <Pencil className="h-4 w-4 text-[#64748B]" aria-hidden="true" />
                        <span>Edit</span>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </div>
            )}
          />
        </TabsContent>

        <TabsContent
          value="register"
          className="mt-3.5 lg:min-h-0 lg:flex-1 lg:data-[state=active]:flex lg:data-[state=active]:flex-col"
        >
          <AttendanceRegister
            canMark={canCreate}
            sessionId={sessionId}
            onSessionChange={setSessionId}
          />
        </TabsContent>

        <TabsContent value="records" className="mt-3.5">
          <DataTable
            caption="Attendance records"
            columns={recordColumns}
            rows={records.rows}
            rowKey={(row) => String(row.id)}
            rowHeight={48}
            footerClassName="min-h-[44px] px-3 py-2"
            toolbar={recordsToolbar}
            loading={records.loading}
            error={records.error}
            onRetry={records.reload}
            emptyTitle={hasRecordFilters ? "No matching records" : "No attendance recorded yet"}
            emptyHint={
              hasRecordFilters
                ? "Try adjusting your search or clearing the active filters."
                : "Records appear after attendance is saved for a class session."
            }
            emptyIcon={hasRecordFilters ? SearchX : UserCheck}
            emptyAction={
              hasRecordFilters ? (
                <Button variant="outline" size="sm" onClick={clearRecordFilters}>
                  Clear filters
                </Button>
              ) : undefined
            }
            page={rPage}
            totalPages={records.totalPages}
            totalRecords={records.totalRecords}
            onPage={setRPage}
            pageSize={rSize}
            onPageSize={(size) => {
              setRSize(size);
              setRPage(1);
            }}
          />
        </TabsContent>
      </Tabs>

      <SessionForm row={editing} open={formOpen} onClose={() => setFormOpen(false)} />
    </div>
  );
}
