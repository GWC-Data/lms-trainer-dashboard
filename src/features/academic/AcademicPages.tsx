"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Layers,
  RefreshCw,
  SearchX,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { DropdownSelect } from "@/components/ui/Select";
import { Skeleton } from "@/components/ui/Skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { PageHeader } from "@/components/layouts/PageHeader";
import { DataTable, type Column } from "@/components/data/DataTable";
import { ResponsiveFilters } from "@/components/data/ResponsiveFilters";
import { humanize } from "@/components/data/StatusBadge";
import { useListQuery } from "@/hooks/useListQuery";
import { listAll, type Envelope } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { formatDateOnly } from "@/lib/dateOnly";
import { onDataChanged } from "@/lib/dataEvents";
import { parseApiError } from "@/lib/apiErrors";
import { deduplicatedGet } from "@/services/api/apiClient";
import { useAppSelector } from "@/store/hooks";

export { CoursesPage } from "./CoursesView";
export { ModulesPage } from "./ModulesView";

const BATCH_STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "ACTIVE", label: "Active" },
  { value: "PLANNED", label: "Planned" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELLED", label: "Cancelled" },
];

const BATCH_STATUS_TONE = {
  ACTIVE: "green",
  PLANNED: "amber",
  COMPLETED: "blue",
  CANCELLED: "red",
} as const;

const BATCH_STATUS_DOT: Record<string, string> = {
  ACTIVE: "bg-emerald-600",
  PLANNED: "bg-amber-600",
  COMPLETED: "bg-sky-600",
  CANCELLED: "bg-red-600",
};

interface BatchSummaryCounts {
  assigned: number;
  active: number;
  enrolments: number | null;
}

export function BatchesPage() {
  const permissions = useAppSelector((state) => state.auth.user?.permissions ?? []);
  const canRead = permissions.includes("batch:read");

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [institutionPick, setInstitutionPick] = useState("");
  const [coursePick, setCoursePick] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  // The trainer's own authorised batches (GET /batches is scoped to their assignments); filter options come from here.
  const [allBatches, setAllBatches] = useState<Row[]>([]);
  const [coursesError, setCoursesError] = useState("");
  const [counts, setCounts] = useState<BatchSummaryCounts | null>(null);
  const [countsLoading, setCountsLoading] = useState(true);
  const [countsFailed, setCountsFailed] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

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

  useEffect(() => onDataChanged(() => setReloadNonce((n) => n + 1), "/batches"), []);

  useEffect(() => {
    if (!canRead) return;
    let cancelled = false;
    setCoursesError("");
    listAll("/batches")
      .then((rows) => {
        if (!cancelled) setAllBatches(rows);
      })
      .catch((cause) => {
        if (!cancelled) {
          setCoursesError(parseApiError(cause, "Unable to load filter options.").message);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [canRead, reloadNonce]);

  // Institution -> Course, derived from those batches so only authorised values are offered. A single institution
  // is selected automatically; a stale course pick (after the institution changes) falls away.
  const institutions = useMemo(
    () =>
      Array.from(
        allBatches.reduce((map, b) => {
          const id = String(b.institutionId ?? "");
          if (id) map.set(id, String(b.institutionName ?? "Institution"));
          return map;
        }, new Map<string, string>())
      )
        .map(([id, name]) => ({ id, name }))
        .sort((x, y) => x.name.localeCompare(y.name)),
    [allBatches]
  );
  const institutionFilter = institutions.some((i) => i.id === institutionPick)
    ? institutionPick
    : institutions.length === 1
    ? institutions[0].id
    : "";
  const courseOptions = useMemo(
    () =>
      Array.from(
        allBatches
          .filter((b) => !institutionFilter || String(b.institutionId ?? "") === institutionFilter)
          .reduce((map, b) => {
            const id = String(b.courseId ?? "");
            if (id) map.set(id, { name: String(b.courseName ?? "Course"), code: b.courseCode ? String(b.courseCode) : undefined });
            return map;
          }, new Map<string, { name: string; code?: string }>())
      )
        .map(([id, c]) => ({ id, ...c }))
        .sort((x, y) => x.name.localeCompare(y.name)),
    [allBatches, institutionFilter]
  );
  const courseFilter = courseOptions.some((c) => c.id === coursePick) ? coursePick : "";

  const loadCounts = useCallback(async () => {
    if (!canRead) {
      setCountsLoading(false);
      return;
    }
    setCountsLoading(true);
    setCountsFailed(false);
    try {
      const [allRes, activeRes, allBatchRows] = await Promise.all([
        deduplicatedGet<Envelope<Row[]>>("/batches", { params: { page: 1, limit: 1 } }),
        deduplicatedGet<Envelope<Row[]>>("/batches", {
          params: { batchStatus: "ACTIVE", page: 1, limit: 1 },
        }),
        listAll("/batches").catch(() => null),
      ]);

      const assigned = allRes?.pagination?.totalRecords;
      const active = activeRes?.pagination?.totalRecords;
      if (typeof assigned !== "number" || typeof active !== "number") {
        setCountsFailed(true);
        setCounts(null);
        return;
      }

      let enrolments: number | null = null;
      if (assigned === 0) {
        enrolments = 0;
      } else if (
        allBatchRows &&
        allBatchRows.length === assigned &&
        allBatchRows.every((row) => row.enrolledCount != null && Number.isFinite(Number(row.enrolledCount)))
      ) {
        enrolments = allBatchRows.reduce((sum, row) => sum + Number(row.enrolledCount), 0);
      }

      setCounts({ assigned, active, enrolments });
    } catch {
      setCountsFailed(true);
      setCounts(null);
    } finally {
      setCountsLoading(false);
    }
  }, [canRead]);

  useEffect(() => {
    void loadCounts();
  }, [loadCounts, reloadNonce]);

  const list = useListQuery(
    "/batches",
    {
      search: term || undefined,
      institutionId: institutionFilter || undefined,
      courseId: courseFilter || undefined,
      batchStatus: statusFilter || undefined,
    },
    page,
    pageSize,
    canRead
  );

  const hasFilters = Boolean(term || institutionPick || courseFilter || statusFilter);

  // Filters are applied by the server before pagination; any change returns to the first page.
  const filterKey = `${institutionFilter}|${courseFilter}|${statusFilter}`;
  useEffect(() => {
    setPage(1);
  }, [filterKey]);

  const clearFilters = () => {
    setSearch("");
    setTerm("");
    setInstitutionPick("");
    setCoursePick("");
    setStatusFilter("");
    setPage(1);
  };

  const handleRefresh = () => {
    list.reload();
    setReloadNonce((n) => n + 1);
  };

  if (!canRead) {
    return (
      <div role="alert" className="rounded-[8px] border border-[#E5E7EB] bg-white p-6 text-sm text-[#102747]">
        Your account does not have access to batches.
      </div>
    );
  }

  const columns: Column[] = [
    {
      key: "name",
      header: "Batch details",
      minWidth: 270,
      flex: 3.0,
      tooltipValue: (row) => {
        const name = String(row.name ?? "");
        const course = String(row.courseName ?? "").trim();
        const code = String(row.code ?? "").trim();
        const details = [course, code].filter(Boolean).join(" · ");
        return details ? `${name} — ${details}` : name;
      },
      cell: (row) => {
        const name = String(row.name ?? "");
        const course = String(row.courseName ?? "").trim();
        const code = String(row.code ?? "").trim();
        const secondary = [course, code].filter(Boolean);

        return (
          <div className="flex w-full min-w-0 items-center gap-2.5">
            <span
              aria-hidden="true"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[7px] bg-[#FDF3F0] text-[#DE896A] ring-1 ring-[#DE896A]/15"
            >
              <Layers className="h-4 w-4 stroke-[1.75]" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium leading-[18px] text-[#142B49]">{name}</p>
              {secondary.length > 0 && (
                <p className="mt-0.5 truncate text-[12px] font-normal leading-4 text-[#64748B] tabular-nums">
                  {secondary.map((part, idx) => (
                    <span key={idx}>
                      {idx > 0 && (
                        <span aria-hidden="true" className="px-1.5 text-[#CBD5E1]">
                          ·
                        </span>
                      )}
                      {part}
                    </span>
                  ))}
                </p>
              )}
            </div>
          </div>
        );
      },
    },
    {
      key: "schedule",
      header: "Schedule",
      minWidth: 145,
      flex: 1.3,
      tooltipValue: (row) => {
        const start = formatDateOnly(row.startDate) || "—";
        const end = formatDateOnly(row.endDate) || "—";
        return `Starts ${start} · Ends ${end}`;
      },
      cell: (row) => {
        const start = formatDateOnly(row.startDate);
        const end = formatDateOnly(row.endDate);
        const tip = `Starts ${start || "—"} · Ends ${end || "—"}`;
        if (!start && !end) {
          return <span className="text-[13px] font-normal text-[#64748B]">—</span>;
        }
        return (
          <div className="min-w-0" title={tip}>
            <p className="truncate text-[13px] font-normal leading-[18px] text-[#142B49] tabular-nums">
              {start || "—"}
            </p>
            <p className="mt-0.5 truncate text-[12px] font-normal leading-4 text-[#64748B] tabular-nums">
              {end ? `to ${end}` : "No end date"}
            </p>
          </div>
        );
      },
    },
    {
      key: "enrolledCount",
      header: "Trainees",
      align: "right",
      minWidth: 96,
      maxWidth: 120,
      flex: 0.75,
      cell: (row) => {
        const raw = row.enrolledCount;
        if (raw == null || raw === "") {
          return <span className="text-[13px] text-[#64748B]">—</span>;
        }
        return (
          <span className="inline-flex items-center justify-end gap-1.5 text-[13px] font-medium text-[#142B49] tabular-nums">
            <Users className="h-3.5 w-3.5 shrink-0 text-[#64748B]" aria-hidden="true" />
            <span>{Number(raw)}</span>
          </span>
        );
      },
    },
    {
      key: "status",
      header: "Status",
      align: "left",
      minWidth: 108,
      maxWidth: 132,
      flex: 0.85,
      cell: (row) => {
        const key = String(row.status ?? "").toUpperCase();
        if (!key) return <span className="text-[#64748B]">—</span>;
        const tone = BATCH_STATUS_TONE[key as keyof typeof BATCH_STATUS_TONE] ?? "neutral";
        return (
          <Badge
            tone={tone}
            className="inline-flex h-[22px] w-fit shrink-0 items-center justify-center gap-1.5 rounded-[6px] px-2 text-[11.5px] font-medium leading-4"
          >
            <span
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${BATCH_STATUS_DOT[key] ?? "bg-[#64748B]"}`}
              aria-hidden="true"
            />
            {humanize(key)}
          </Badge>
        );
      },
    },
  ];

  const toolbar = (
    <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
      <div className="w-full min-w-0 lg:w-[230px] lg:shrink-0">
        <label htmlFor="batches-search" className="sr-only">
          Search batches
        </label>
        <Input
          id="batches-search"
          type="search"
          placeholder="Search batches"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="h-9 rounded-[6px] text-[13px]"
        />
      </div>

      <ResponsiveFilters
        className="lg:flex-1 lg:justify-end"
        activeCount={[institutionPick, courseFilter, statusFilter].filter(Boolean).length}
        trailing={
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={handleRefresh}
                disabled={list.loading}
                aria-label="Refresh batches"
                className="h-9 w-9 shrink-0 rounded-[6px]"
              >
                <RefreshCw
                  className={`h-4 w-4 ${list.loading ? "animate-spin motion-reduce:animate-none text-[#DE896A]" : ""}`}
                  aria-hidden="true"
                />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Refresh batches</TooltipContent>
          </Tooltip>
        }
      >
        {institutions.length > 0 && (
          <div className="w-full sm:w-[230px]" title={institutions.find((i) => i.id === institutionFilter)?.name}>
            <DropdownSelect
              aria-label="Institution filter"
              value={institutionFilter}
              onValueChange={(val) => {
                setInstitutionPick(val);
                setCoursePick("");
              }}
              placeholder="All institutions"
              className="h-9 rounded-[6px] text-[13px]"
              options={[
                ...(institutions.length > 1 ? [{ value: "", label: "All institutions" }] : []),
                ...institutions.map((i) => ({ value: i.id, label: i.name })),
              ]}
            />
          </div>
        )}

        {courseOptions.length > 0 && (
          <div className="w-full sm:w-[210px]" title={courseOptions.find((c) => c.id === courseFilter)?.name}>
            <DropdownSelect
              aria-label="Course filter"
              value={courseFilter}
              onValueChange={setCoursePick}
              placeholder="All courses"
              className="h-9 rounded-[6px] text-[13px]"
              options={[
                { value: "", label: "All courses" },
                ...courseOptions.map((c) => ({ value: c.id, label: c.name, description: c.code })),
              ]}
            />
          </div>
        )}

        <div className="w-full sm:w-[138px]">
          <DropdownSelect
            aria-label="Status filter"
            value={statusFilter}
            onValueChange={setStatusFilter}
            placeholder="All statuses"
            className="h-9 rounded-[6px] text-[13px]"
            options={BATCH_STATUS_OPTIONS}
          />
        </div>
      </ResponsiveFilters>
    </div>
  );

  const emptyState = (
    <div className="flex min-h-[176px] flex-col items-center justify-center px-6 py-6 text-center">
      {hasFilters ? (
        <>
          <span className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-[8px] bg-[#F4F5F7] text-[#64748B]">
            <SearchX className="h-5 w-5 stroke-[1.75]" aria-hidden="true" />
          </span>
          <p className="text-[14px] font-semibold text-[#142B49]">No matching batches</p>
          <p className="mt-1 max-w-md text-[12.5px] font-normal text-[#64748B]">
            Try adjusting your search or clearing the active filters.
          </p>
          <div className="mt-3.5">
            <Button variant="outline" size="sm" onClick={clearFilters}>
              Clear filters
            </Button>
          </div>
        </>
      ) : (
        <>
          <span className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-[8px] bg-[#FDF3F0] text-[#DE896A]">
            <Layers className="h-5 w-5 stroke-[1.75]" aria-hidden="true" />
          </span>
          <p className="text-[14px] font-semibold text-[#142B49]">No batches assigned</p>
          <p className="mt-1 max-w-md text-[12.5px] font-normal text-[#64748B]">
            You will see a batch once an administrator assigns you to it.
          </p>
        </>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      <PageHeader title="Batches" />

      {!countsFailed && (countsLoading || counts) && (
        <section
          aria-label="Batch summary metrics"
          className={`grid grid-cols-1 divide-y divide-[#F1F5F9] rounded-[8px] border border-[#E5E7EB] bg-white sm:divide-x sm:divide-y-0 ${countsLoading || counts?.enrolments !== null ? "sm:grid-cols-3" : "sm:grid-cols-2"
            }`}
        >
          <div className="flex min-h-[68px] items-center justify-between gap-3 px-4 py-3.5">
            <div className="min-w-0">
              <p className="text-[12px] font-medium leading-4 text-[#64748B]">
                Assigned batches
              </p>
              {countsLoading && !counts ? (
                <Skeleton className="mt-1 h-[28px] w-14" />
              ) : (
                <p className="mt-0.5 text-[24px] font-semibold leading-[28px] text-[#142B49] tabular-nums">
                  {counts?.assigned ?? 0}
                </p>
              )}
            </div>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-[#FDF3F0] text-[#DE896A]">
              <Layers className="h-[18px] w-[18px] stroke-[1.75]" aria-hidden="true" />
            </span>
          </div>

          <div className="flex min-h-[68px] items-center justify-between gap-3 px-4 py-3.5">
            <div className="min-w-0">
              <p className="text-[12px] font-medium leading-4 text-[#64748B]">
                Active batches
              </p>
              {countsLoading && !counts ? (
                <Skeleton className="mt-1 h-[28px] w-14" />
              ) : (
                <p className="mt-0.5 text-[24px] font-semibold leading-[28px] text-[#142B49] tabular-nums">
                  {counts?.active ?? 0}
                </p>
              )}
            </div>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-[18px] w-[18px] stroke-[1.75]" aria-hidden="true" />
            </span>
          </div>

          {(countsLoading || counts?.enrolments !== null) && (
            <div className="flex min-h-[68px] items-center justify-between gap-3 px-4 py-3.5">
              <div className="min-w-0">
                <p className="text-[12px] font-medium leading-4 text-[#64748B]">
                  Batch enrolments
                </p>
                {countsLoading && !counts ? (
                  <Skeleton className="mt-1 h-[28px] w-14" />
                ) : (
                  <p className="mt-0.5 text-[24px] font-semibold leading-[28px] text-[#142B49] tabular-nums">
                    {counts?.enrolments ?? 0}
                  </p>
                )}
              </div>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-indigo-50 text-indigo-600">
                <Users className="h-[18px] w-[18px] stroke-[1.75]" aria-hidden="true" />
              </span>
            </div>
          )}
        </section>
      )}

      {coursesError && (
        <p role="alert" className="flex items-center gap-2 rounded-[8px] border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-destructive">
          <span>{coursesError}</span>
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="font-semibold underline"
          >
            Retry
          </button>
        </p>
      )}

      <DataTable
        caption="Batches"
        columns={columns}
        rows={list.rows}
        rowKey={(row) => String(row.id)}
        rowHeight={54}
        actionsWidth={124}
        actionsMinWidth={118}
        footerClassName="py-1.5 min-h-[44px]"
        toolbar={toolbar}
        loading={list.loading}
        error={list.error}
        onRetry={list.reload}
        emptyTitle={hasFilters ? "No matching batches" : "No batches assigned"}
        emptyHint={
          hasFilters
            ? "Try adjusting your search or clearing the active filters."
            : "You will see a batch once an administrator assigns you to it."
        }
        emptyIcon={Layers}
        emptyState={emptyState}
        page={page}
        totalPages={list.totalPages}
        totalRecords={list.totalRecords}
        onPage={setPage}
        pageSize={pageSize}
        onPageSize={(size) => {
          setPageSize(size);
          setPage(1);
        }}
        actions={(row) => (
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="h-[30px] rounded-[6px] px-2.5 text-[13px] font-medium text-[#8C4438] transition-colors duration-150 hover:bg-[#FDF3F0] hover:text-[#3F1C16] focus-visible:ring-2 focus-visible:ring-[#DE896A]"
          >
            <Link
              href={`/trainer/batches/${encodeURIComponent(String(row.id))}`}
              aria-label={`View batch ${String(row.name ?? "")}`}
            >
              <span>View batch</span>
              <ArrowRight className="ml-1.5 h-4 w-4 shrink-0" aria-hidden="true" />
            </Link>
          </Button>
        )}
      />
    </div>
  );
}
