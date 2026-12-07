"use client";
import { ResponsiveFilters } from "@/components/data/ResponsiveFilters";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { ColDef, ICellRendererParams } from "ag-grid-community";
import { ArrowUpRight, Layers, RefreshCw, SearchX, UserCheck, Users } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { navigateRow } from "@/lib/navigateRow";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { DropdownSelect } from "@/components/ui/Select";
import { Skeleton } from "@/components/ui/Skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { OverflowTooltip } from "@/components/data/OverflowTooltip";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { PageHeader } from "@/components/layouts/PageHeader";
import { SharedDataGrid } from "@/components/data/SharedDataGrid";
import { StatusBadge } from "@/components/data/StatusBadge";
import { useListQuery } from "@/hooks/useListQuery";
import { formatPercent } from "@/features/detail/columns";
import { listAll, type Envelope } from "@/features/workspace/api";
import { parseApiError } from "@/lib/apiErrors";
import { onDataChanged } from "@/lib/dataEvents";
import type { Row } from "@/features/workspace/resources";
import { deduplicatedGet } from "@/services/api/apiClient";
import { useAppSelector } from "@/store/hooks";

interface AssignedBatch {
  batchId?: string;
  batchName: string;
  courseId?: string;
  courseName: string;
  institutionId?: string;
  institutionName?: string;
}

interface TraineeSummaryCounts {
  uniqueTrainees: number;
  assignedBatches: number | null;
  avgAttendance: number | null;
}

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "ACTIVE", label: "Active" },
  { value: "PENDING_ACTIVATION", label: "Pending activation" },
  { value: "INACTIVE", label: "Inactive" },
];

export const traineeName = (row: Row): string =>
  [row.firstName, row.lastName].filter(Boolean).join(" ") || String(row.email ?? "Trainee");

const batchesOf = (row: Row): AssignedBatch[] =>
  Array.isArray(row.assignedBatches) ? (row.assignedBatches as AssignedBatch[]) : [];

const prioritizeBatches = (
  assigned: AssignedBatch[],
  activeBatchId: string,
  activeCourseId: string,
  institutionBatchIds: Set<string> | null
): AssignedBatch[] => {
  if (assigned.length <= 1) return assigned;
  const rank = (item: AssignedBatch): number => {
    if (activeBatchId && String(item.batchId ?? "") === activeBatchId) return 3;
    if (activeCourseId && String(item.courseId ?? "") === activeCourseId) return 2;
    if (institutionBatchIds && item.batchId && institutionBatchIds.has(String(item.batchId))) {
      return 1;
    }
    return 0;
  };
  return [...assigned].sort((a, b) => rank(b) - rank(a));
};

const progressSummary = (value: unknown): { pctText: string } | null => {
  if (value == null || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  const rounded = Number.isInteger(n) ? n : Number(n.toFixed(1));
  return { pctText: `${Math.max(0, rounded)}%` };
};

function TraineeCellRenderer({ data }: ICellRendererParams<Row>) {
  if (!data) return null;
  const fullName = traineeName(data);
  const email = data.email ? String(data.email) : "";
  const tooltip = email ? `${fullName} · ${email}` : fullName;

  return (
    <OverflowTooltip text={tooltip} className="min-w-0 w-full leading-tight">
      <p className="truncate text-[13.5px] font-medium leading-[18px] text-[#142B49]">{fullName}</p>
      {email && (
        <p className="mt-0.5 truncate text-[12px] font-normal leading-4 text-[#64748B]">{email}</p>
      )}
    </OverflowTooltip>
  );
}

function BatchCellRenderer({
  data,
  activeBatchId,
  activeCourseId,
  institutionBatchIds,
  showInstitution,
}: ICellRendererParams<Row> & {
  activeBatchId: string;
  activeCourseId: string;
  institutionBatchIds: Set<string> | null;
  /** "All institutions" is selected: say which institution each batch belongs to. */
  showInstitution: boolean;
}) {
  if (!data) return null;
  const raw = batchesOf(data);
  if (raw.length === 0) {
    return <span className="text-[13px] font-normal text-[#64748B]">Not enrolled</span>;
  }

  const ordered = prioritizeBatches(raw, activeBatchId, activeCourseId, institutionBatchIds);
  const primary = ordered[0];
  const remaining = ordered.slice(1);
  const subtitleOf = (item: AssignedBatch) =>
    [item.courseName, showInstitution ? item.institutionName : ""].filter(Boolean).join(" · ");
  const primarySubtitle = subtitleOf(primary);
  const primaryTooltip = primarySubtitle ? `${primary.batchName} · ${primarySubtitle}` : primary.batchName;

  return (
    <div className="flex w-full min-w-0 items-center justify-between gap-2">
      <OverflowTooltip text={primaryTooltip} className="min-w-0 flex-1 leading-tight">
        <p className="truncate text-[13.5px] font-medium leading-[18px] text-[#142B49]">
          {primary.batchName}
        </p>
        {primarySubtitle && (
          <p className="mt-0.5 truncate text-[12px] font-normal leading-4 text-[#64748B]">
            {primarySubtitle}
          </p>
        )}
      </OverflowTooltip>

      {remaining.length > 0 && (
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              onClick={(event) => event.stopPropagation()}
              aria-label={`Show ${remaining.length} more assigned ${
                remaining.length === 1 ? "batch" : "batches"
              }`}
              className="inline-flex h-5 w-fit shrink-0 cursor-pointer items-center self-center rounded-[5px] border border-[#E5E7EB] bg-[#F8FAFC] px-1.5 text-[11px] font-medium leading-4 text-[#475569] transition-colors duration-150 hover:border-[#DE896A]/60 hover:bg-[#FDF3F0] hover:text-[#8C4438] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] motion-reduce:transition-none"
            >
              +{remaining.length} more
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-72 rounded-[8px] border-[#E5E7EB] p-3">
            <p className="mb-2 text-[12px] font-semibold text-[#142B49]">
              Additional batches ({remaining.length})
            </p>
            <ul className="max-h-48 space-y-1.5 overflow-y-auto">
              {remaining.map((item, idx) => (
                <li
                  key={`${item.batchId ?? item.batchName}-${idx}`}
                  className="rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-2.5 py-1.5"
                >
                  <p className="break-words text-[13px] font-medium leading-[18px] text-[#142B49]">
                    {item.batchName}
                  </p>
                  {subtitleOf(item) && (
                    <p className="mt-0.5 break-words text-[12px] font-normal leading-4 text-[#64748B]">
                      {subtitleOf(item)}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}

export default function TraineesPage() {
  const router = useRouter();
  const permissions = useAppSelector((state) => state.auth.user?.permissions ?? []);
  const canRead = permissions.includes("trainee:read");
  const canReadBatches = permissions.includes("batch:read");
  const canReadDashboard = permissions.includes("dashboard:read");
  const initialBatch = useSearchParams().get("batchId") ?? "";

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [institutionPick, setInstitutionPick] = useState("");
  const [coursePick, setCoursePick] = useState("");
  const [batchPick, setBatchPick] = useState(initialBatch);
  const [status, setStatus] = useState("");
  const [batches, setBatches] = useState<Row[]>([]);
  const [batchesSettled, setBatchesSettled] = useState(!canReadBatches);
  const [batchesError, setBatchesError] = useState("");
  const [batchesTick, setBatchesTick] = useState(0);

  const [counts, setCounts] = useState<TraineeSummaryCounts | null>(null);
  const [countsLoading, setCountsLoading] = useState(true);
  const [countsFailed, setCountsFailed] = useState(false);
  const [countsTick, setCountsTick] = useState(0);

  const reloadBatches = useCallback(() => setBatchesTick((n) => n + 1), []);

  useEffect(() => {
    const next = search.trim();
    const resolved = next.length >= 2 ? next : "";
    if (resolved === term) return;
    const id = setTimeout(() => {
      setTerm(resolved);
      setPage(1);
    }, 400);
    return () => clearTimeout(id);
  }, [search, term]);

  useEffect(() => {
    const offTrainees = onDataChanged(() => setCountsTick((n) => n + 1), "/trainees");
    const offBatches = onDataChanged(() => setCountsTick((n) => n + 1), "/batches");
    const offAttendance = onDataChanged(() => setCountsTick((n) => n + 1), "/attendance/records");
    return () => {
      offTrainees();
      offBatches();
      offAttendance();
    };
  }, []);

  useEffect(() => {
    if (!canReadBatches) return;
    let cancelled = false;
    setBatchesError("");
    listAll("/batches")
      .then((rows) => {
        if (!cancelled) setBatches(rows);
      })
      .catch((cause) => {
        if (!cancelled)
          setBatchesError(parseApiError(cause, "Unable to load batch filter options.").message);
      })
      .finally(() => {
        if (!cancelled) setBatchesSettled(true);
      });
    return () => {
      cancelled = true;
    };
  }, [canReadBatches, batchesTick]);


  // Institution -> Course -> Batch, derived strictly by ID from the trainer's authorised batches.
  const institutions = useMemo(() => {
    const map = new Map<string, string>();
    for (const batch of batches) {
      const id = batch.institutionId ? String(batch.institutionId) : "";
      if (id && !map.has(id)) {
        map.set(id, String(batch.institutionName ?? "Institution"));
      }
    }
    return Array.from(map, ([id, name]) => ({ id, name })).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
  }, [batches]);

  const institutionFilter = institutions.some((i) => i.id === institutionPick)
    ? institutionPick
    : institutions.length === 1
      ? institutions[0].id
      : "";

  // The KPI cards follow the institution filter (the table already does).
  const loadCounts = useCallback(async () => {
    if (!canRead) {
      setCountsLoading(false);
      return;
    }
    setCountsLoading(true);
    setCountsFailed(false);
    try {
      const [traineesRes, allBatchesRes, overviewRes] = await Promise.all([
        deduplicatedGet<Envelope<Row[]>>("/trainees", { params: { page: 1, limit: 1, institutionId: institutionFilter || undefined } }),
        canReadBatches
          ? listAll("/batches").catch(() => null)
          : Promise.resolve(null),
        canReadDashboard
          ? deduplicatedGet<{ data?: { averageAttendancePct?: unknown; attendanceRecordedCount?: unknown } }>("/dashboard/overview").catch(
              () => null
            )
          : Promise.resolve(null),
      ]);

      const uniqueTrainees = traineesRes?.pagination?.totalRecords;
      if (typeof uniqueTrainees !== "number") {
        setCountsFailed(true);
        setCounts(null);
        return;
      }

      const assignedBatches = Array.isArray(allBatchesRes)
        ? allBatchesRes.filter((b) => !institutionFilter || String(b.institutionId ?? "") === institutionFilter).length
        : null;

      const rawAttendance = overviewRes?.data?.averageAttendancePct;
      // Nothing recorded yet is "no data", not a 0% average (the API reports 0 for both).
      const recordedCount = overviewRes?.data?.attendanceRecordedCount;
      const noAttendanceData = recordedCount != null && Number(recordedCount) === 0;
      // /dashboard/overview has no institution filter, so a per-institution average is not available here when
      // a trainer spans multiple institutions: show "—" with a helper rather than mixing in another institution.
      const attendanceScopedAway = Boolean(institutionFilter) && institutions.length > 1;
      const parsedAttendance =
        !attendanceScopedAway &&
        !noAttendanceData && rawAttendance != null && rawAttendance !== "" && Number.isFinite(Number(rawAttendance))
          ? Math.round(Number(rawAttendance))
          : null;

      setCounts({
        uniqueTrainees,
        assignedBatches,
        avgAttendance: parsedAttendance,
      });
    } catch {
      setCountsFailed(true);
      setCounts(null);
    } finally {
      setCountsLoading(false);
    }
  }, [canRead, canReadBatches, canReadDashboard, institutionFilter, institutions.length]);

  useEffect(() => {
    if (canReadBatches && !batchesSettled) return; // wait for the institution list so the first request is already scoped
    void loadCounts();
  }, [loadCounts, countsTick, canReadBatches, batchesSettled]);

  const institutionBatches = useMemo(
    () =>
      institutionFilter
        ? batches.filter((b) => String(b.institutionId ?? "") === institutionFilter)
        : batches,
    [batches, institutionFilter]
  );

  const institutionBatchIds = useMemo(
    () =>
      institutionFilter
        ? new Set(institutionBatches.map((b) => String(b.id)))
        : null,
    [institutionFilter, institutionBatches]
  );

  const courses = useMemo(() => {
    const map = new Map<string, { id: string; name: string; code?: string }>();
    for (const batch of institutionBatches) {
      const cid = batch.courseId ? String(batch.courseId) : "";
      const cname = batch.courseName ? String(batch.courseName) : "";
      if (!cid || !cname || map.has(cid)) continue;
      map.set(cid, {
        id: cid,
        name: cname,
        code: batch.courseCode ? String(batch.courseCode) : undefined,
      });
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [institutionBatches]);

  const courseId = courses.some((c) => c.id === coursePick) ? coursePick : "";

  const visibleBatches = useMemo(
    () =>
      (courseId
        ? institutionBatches.filter((b) => String(b.courseId ?? "") === courseId)
        : institutionBatches
      )
        .slice()
        .sort((a, b) => String(a.name ?? "").localeCompare(String(b.name ?? ""))),
    [institutionBatches, courseId]
  );

  const batchId =
    batches.length === 0
      ? batchPick
      : visibleBatches.some((b) => String(b.id) === batchPick)
        ? batchPick
        : "";

  const list = useListQuery(
    "/trainees",
    {
      search: term || undefined,
      institutionId: institutionFilter || undefined,
      courseId: courseId || undefined,
      batchId: batchId || undefined,
      accountStatus: status || undefined,
    },
    page,
    pageSize,
    canRead && (!canReadBatches || batchesSettled)
  );

  // Under 1280px the long "Pending activation" label is shortened (full text in the tooltip) to save width.
  const [compactStatus, setCompactStatus] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 1279px)");
    const apply = () => setCompactStatus(query.matches);
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, []);

  const columnDefs = useMemo<ColDef<Row>[]>(
    () => [
      {
        colId: "name",
        headerName: "Trainee",
        minWidth: 220,
        flex: 1.25,
        cellRenderer: TraineeCellRenderer,
      },
      {
        colId: "registrationNumber",
        headerName: "Reg. / Roll no.",
        width: 180,
        minWidth: 170,
        maxWidth: 190,
        cellRenderer: ({ data }: ICellRendererParams<Row>) => {
          const reg = data?.registrationNumber ? String(data.registrationNumber) : "";
          const roll = data?.rollNumber ? String(data.rollNumber) : "";
          const tip = [reg && `Reg: ${reg}`, roll && `Roll: ${roll}`].filter(Boolean).join(" · ");
          if (!reg && !roll) {
            return <span className="text-[13px] font-normal text-[#64748B]">—</span>;
          }
          return (
            <OverflowTooltip text={tip} className="min-w-0 w-full leading-tight">
              <p className="truncate text-[13px] font-medium leading-[18px] text-[#142B49] tabular-nums">
                {reg || "—"}
              </p>
              {roll && (
                <p className="mt-0.5 truncate text-[12px] font-normal leading-4 text-[#64748B] tabular-nums">
                  Roll {roll}
                </p>
              )}
            </OverflowTooltip>
          );
        },
      },
      {
        colId: "batch",
        headerName: "Batches",
        minWidth: 190,
        flex: 1,
        cellRenderer: (params: ICellRendererParams<Row>) => (
          <BatchCellRenderer
            {...params}
            activeBatchId={batchId}
            activeCourseId={courseId}
            institutionBatchIds={institutionBatchIds}
            showInstitution={!institutionFilter && institutions.length > 1}
          />
        ),
      },
      {
        colId: "attendancePct",
        headerName: "Attendance",
        width: 110,
        minWidth: 110,
        maxWidth: 110,
        headerClass: "ag-center-aligned-header",
        cellStyle: {
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          lineHeight: "1.4",
        },
        cellRenderer: ({ data }: ICellRendererParams<Row>) => {
          // No attendance records (or only excused ones) is "No data" - different from a real 0%.
          const noData =
            data?.attendanceRecordedCount != null && Number(data.attendanceRecordedCount) === 0;
          const formatted = noData ? "" : formatPercent(data?.attendancePct);
          if (noData) {
            return <span className="whitespace-nowrap text-[12.5px] text-[#64748B]">No data</span>;
          }
          return (
            <span
              className={`whitespace-nowrap tabular-nums text-[13.5px] font-medium ${
                formatted ? "text-[#142B49]" : "text-[#64748B]"
              }`}
            >
              {formatted || "—"}
            </span>
          );
        },
      },
      {
        colId: "overallProgressPct",
        headerName: "Progress",
        headerTooltip: "Based on learning material completion",
        width: 110,
        minWidth: 110,
        maxWidth: 110,
        headerClass: "ag-center-aligned-header",
        cellStyle: {
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          lineHeight: "1.4",
        },
        cellRenderer: ({ data }: ICellRendererParams<Row>) => {
          const info = progressSummary(data?.overallProgressPct);
          if (!info) {
            return <span className="text-[13.5px] font-normal text-[#64748B]">—</span>;
          }
          return (
            <span className="whitespace-nowrap text-[13.5px] font-medium tabular-nums text-[#142B49]">
              {info.pctText}
            </span>
          );
        },
      },
      {
        colId: "status",
        headerName: "Status",
        // Wide enough for "Pending activation" (the longest label) so the badge is never clipped; the compact
        // "Pending" label under 1280px needs less.
        width: compactStatus ? 120 : 170,
        minWidth: compactStatus ? 120 : 170,
        maxWidth: compactStatus ? 130 : 190,
        cellStyle: {
          display: "flex",
          alignItems: "center",
          justifyContent: "flex-start",
          lineHeight: "1.4",
        },
        cellRenderer: ({ data }: ICellRendererParams<Row>) => (
          <StatusBadge
            status={data?.status}
            label={compactStatus && String(data?.status).toUpperCase() === "PENDING_ACTIVATION" ? "Pending" : undefined}
          />
        ),
      },
    ],
    [batchId, courseId, institutionBatchIds, institutionFilter, institutions.length, compactStatus]
  );

  if (!canRead) {
    return (
      <div
        role="alert"
        className="rounded-[8px] border border-[#E5E7EB] bg-white p-6 text-sm text-[#102747]"
      >
        Your account does not have access to trainees.
      </div>
    );
  }

  const filtered = Boolean(term || institutionPick || courseId || batchId || status);

  const clearFilters = () => {
    setSearch("");
    setTerm("");
    setInstitutionPick("");
    setCoursePick("");
    setBatchPick("");
    setStatus("");
    setPage(1);
  };

  const handleRefresh = () => {
    list.reload();
    setCountsTick((n) => n + 1);
  };

  const toolbar = (
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center xl:flex-nowrap">
      <div className="w-full min-w-0 sm:w-auto sm:min-w-[220px] sm:flex-1">
        <label htmlFor="t-search" className="sr-only">
          Search trainees by name, email or registration number
        </label>
        <Input
          id="t-search"
          type="search"
          placeholder="Search name, email or registration no."
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="h-11 text-[13px]"
        />
      </div>

      <ResponsiveFilters
        activeCount={[institutions.length > 1 ? institutionPick : "", courseId, batchId, status].filter(Boolean).length}
        trailing={
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-11 w-11 shrink-0"
                onClick={handleRefresh}
                disabled={list.loading}
                aria-label="Refresh trainees"
              >
                <RefreshCw
                  className={`h-4 w-4 ${list.loading ? "animate-spin motion-reduce:animate-none text-[#DE896A]" : ""}`}
                  aria-hidden="true"
                />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Refresh trainees</TooltipContent>
          </Tooltip>
        }
      >
        {institutions.length > 0 && (
          <div
            className="w-full sm:w-[220px] sm:shrink-0 xl:shrink xl:min-w-[150px]"
            title={institutions.find((i) => i.id === institutionFilter)?.name}
          >
            <DropdownSelect
              className="h-11 text-[13px]"
              aria-label="Filter by institution"
              value={institutionFilter}
              onValueChange={(val) => {
                setInstitutionPick(val);
                setCoursePick("");
                setBatchPick("");
                setPage(1);
              }}
              placeholder="All institutions"
              options={[
                ...(institutions.length > 1 ? [{ value: "", label: "All institutions" }] : []),
                ...institutions.map((i) => ({ value: i.id, label: i.name })),
              ]}
            />
          </div>
        )}

        {courses.length > 0 && (
          <div
            className="w-full sm:w-[170px] sm:shrink-0 xl:shrink xl:min-w-[130px]"
            title={courses.find((c) => c.id === courseId)?.name}
          >
            <DropdownSelect
              className="h-11 text-[13px]"
              aria-label="Filter by course"
              value={courseId}
              onValueChange={(val) => {
                setCoursePick(val);
                if (val && batchId) {
                  const selectedBatch = institutionBatches.find((b) => String(b.id) === batchId);
                  if (!selectedBatch || String(selectedBatch.courseId ?? "") !== val) {
                    setBatchPick("");
                  }
                }
                setPage(1);
              }}
              placeholder="All courses"
              options={[
                { value: "", label: "All courses" },
                ...courses.map((course) => ({
                  value: course.id,
                  label: course.name,
                  description: course.code,
                })),
              ]}
            />
          </div>
        )}

        {visibleBatches.length > 0 && (
          <div
            className="w-full sm:w-[170px] sm:shrink-0 xl:shrink xl:min-w-[130px]"
            title={String(visibleBatches.find((b) => String(b.id) === batchId)?.name ?? "") || undefined}
          >
            <DropdownSelect
              className="h-11 text-[13px]"
              aria-label="Filter by batch"
              value={batchId}
              onValueChange={(val) => {
                setBatchPick(val);
                setPage(1);
              }}
              placeholder="All batches"
              options={[
                { value: "", label: "All batches" },
                ...visibleBatches.map((batch) => ({
                  value: String(batch.id),
                  label: String(batch.name),
                  description: batch.code ? String(batch.code) : undefined,
                })),
              ]}
            />
          </div>
        )}

        <div className="w-full sm:w-[160px] sm:shrink-0">
          <DropdownSelect
            className="h-11 text-[13px]"
            aria-label="Filter by account status"
            value={status}
            onValueChange={(val) => {
              setStatus(val);
              setPage(1);
            }}
            placeholder="All statuses"
            options={STATUS_OPTIONS}
          />
        </div>
      </ResponsiveFilters>
    </div>
  );

  const attendanceScopedAway = Boolean(institutionFilter) && institutions.length > 1;
  const showAttendanceCard = countsLoading || counts?.avgAttendance !== null || attendanceScopedAway;

  const visibleCardCount =
    1 +
    (countsLoading || counts?.assignedBatches !== null ? 1 : 0) +
    (showAttendanceCard ? 1 : 0);

  return (
    <div className="space-y-3.5">
      <PageHeader title="Trainees" />

      {!countsFailed && (countsLoading || counts) && (
        <div
          className={`grid grid-cols-1 gap-3.5 ${
            visibleCardCount === 3
              ? "min-[480px]:grid-cols-2 lg:grid-cols-3 [&>:last-child:nth-child(odd)]:min-[480px]:max-lg:col-span-2"
              : visibleCardCount === 2
              ? "sm:grid-cols-2"
              : "sm:grid-cols-1"
          }`}
        >
          <div className="flex min-h-[78px] items-center justify-between gap-4 rounded-[8px] border border-[#E5E7EB] bg-white p-4">
            <div className="min-w-0">
              <p className="text-[12px] font-medium leading-[16px] text-[#64748B]">
                Total unique trainees
              </p>
              {countsLoading && !counts ? (
                <Skeleton className="mt-1 h-[30px] w-14" />
              ) : (
                <p className="mt-1 text-[26px] font-semibold leading-[30px] text-[#142B49] tabular-nums">
                  {counts?.uniqueTrainees ?? 0}
                </p>
              )}
            </div>
            <Users className="h-5 w-5 shrink-0 text-[#DE896A] stroke-[1.75]" aria-hidden="true" />
          </div>

          {(countsLoading || counts?.assignedBatches !== null) && (
            <div className="flex min-h-[78px] items-center justify-between gap-4 rounded-[8px] border border-[#E5E7EB] bg-white p-4">
              <div className="min-w-0">
                <p className="text-[12px] font-medium leading-[16px] text-[#64748B]">
                  Assigned batches
                </p>
                {countsLoading && !counts ? (
                  <Skeleton className="mt-1 h-[30px] w-14" />
                ) : (
                  <p className="mt-1 text-[26px] font-semibold leading-[30px] text-[#142B49] tabular-nums">
                    {counts?.assignedBatches ?? 0}
                  </p>
                )}
              </div>
              <Layers className="h-5 w-5 shrink-0 text-[#6366F1] stroke-[1.75]" aria-hidden="true" />
            </div>
          )}

          {showAttendanceCard && (
            <div className="flex min-h-[78px] items-center justify-between gap-4 rounded-[8px] border border-[#E5E7EB] bg-white p-4">
              <div className="min-w-0">
                <p className="text-[12px] font-medium leading-[16px] text-[#64748B]">
                  Average attendance
                </p>
                {countsLoading && !counts ? (
                  <Skeleton className="mt-1 h-[30px] w-14" />
                ) : (
                  <>
                    <p className="mt-1 text-[26px] font-semibold leading-[30px] text-[#142B49] tabular-nums">
                      {counts?.avgAttendance == null ? "—" : `${counts.avgAttendance}%`}
                    </p>
                    {attendanceScopedAway && counts?.avgAttendance == null && (
                      <p className="mt-0.5 text-[11.5px] leading-4 text-[#64748B]">
                        Available when All institutions is selected
                      </p>
                    )}
                  </>
                )}
              </div>
              <UserCheck className="h-5 w-5 shrink-0 text-[#10B981] stroke-[1.75]" aria-hidden="true" />
            </div>
          )}
        </div>
      )}

      {!countsFailed && counts && (
        <p className="-mt-1.5 text-[12px] leading-4 text-[#64748B]">
          Summary figures cover all your assigned batches (enrolled trainees, counted once each); the table below follows your filters.
        </p>
      )}

      {batchesError && (
        <p
          role="alert"
          className="flex items-center gap-2 rounded-[8px] border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-destructive"
        >
          <span>{batchesError}</span>
          <button type="button" onClick={reloadBatches} className="font-medium underline">
            Retry
          </button>
        </p>
      )}

      <SharedDataGrid<Row>
        caption="Trainees"
        columnDefs={columnDefs}
        rows={list.rows}
        rowKey={(row) => String(row.id)}
        onRowClick={(row, event) => navigateRow(router, `/trainer/trainees/${encodeURIComponent(String(row.id))}`, event)}
        rowHeight={54}
        headerHeight={40}
        containerClassName="[&_.ag-header-cell-text]:text-[13px] [&_.ag-header-cell-text]:font-medium [&_.ag-header-cell-text]:text-[#64748B] [&_.ag-center-aligned-header_.ag-header-cell-label]:justify-center [&_.ag-center-aligned-header_.ag-header-cell-label]:text-center"
        footerClassName="min-h-[44px] px-4 py-2.5"
        toolbar={toolbar}
        loading={list.loading}
        error={list.error}
        onRetry={list.reload}
        emptyTitle={filtered ? "No trainees match these filters" : "No trainees found"}
        emptyHint={
          filtered
            ? "Change or clear the filters."
            : "Trainees appear here once they are enrolled in one of your batches."
        }
        emptyIcon={filtered ? SearchX : Users}
        emptyAction={
          filtered ? (
            <Button variant="outline" size="sm" onClick={clearFilters}>
              Clear filters
            </Button>
          ) : undefined
        }
        page={page}
        totalPages={list.totalPages}
        totalRecords={list.totalRecords}
        onPage={setPage}
        pageSize={pageSize}
        onPageSize={(size) => {
          setPageSize(size);
          setPage(1);
        }}
        actionsWidth={132}
        actionsMinWidth={132}
        actionsMaxWidth={140}
        actionsPinned
        actionsHeaderClass="ag-right-aligned-header"
        actions={(row) => (
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="-mr-1.5 h-[30px] rounded-[6px] px-2 text-[12.5px] font-medium text-[#8C4438] transition-colors duration-150 hover:bg-[#FDF3F0] hover:text-[#3F1C16] focus-visible:ring-2 focus-visible:ring-[#DE896A] motion-reduce:transition-none"
          >
            <Link
              href={`/trainer/trainees/${encodeURIComponent(String(row.id))}`}
              aria-label={`View profile of ${traineeName(row)}`}
            >
              <span>View profile</span>
              <ArrowUpRight className="ml-1 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </Link>
          </Button>
        )}
      />
    </div>
  );
}
