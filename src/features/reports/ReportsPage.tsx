"use client";
import { ResponsiveFilters } from "@/components/data/ResponsiveFilters";
import { useCallback, useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  Award,
  CheckCircle2,
  CalendarClock,
  ClipboardList,
  Clock,
  Download,
  Eye,
  FileCheck2,
  RefreshCw,
  SearchX,
  UserCheck,
  Users,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { DropdownSelect } from "@/components/ui/Select";
import { Skeleton } from "@/components/ui/Skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { PageHeader } from "@/components/layouts/PageHeader";
import { DataTable, type Column } from "@/components/data/DataTable";
import { StatusBadge } from "@/components/data/StatusBadge";
import { formatPercent } from "@/features/detail/columns";
import { useListQuery } from "@/hooks/useListQuery";
import { useAppSelector } from "@/store/hooks";
import { dateOnly, formatDateOnly } from "@/lib/dateOnly";
import { DatePicker } from "@/components/ui/date-picker";
import { onDataChanged } from "@/lib/dataEvents";
import { downloadAuthenticatedFile, listAll, type Envelope } from "@/features/workspace/api";
import { toast } from "sonner";
import { apiErrorMessage } from "@/lib/apiErrors";
import { getAttendanceMatrix, type AttendanceMatrix } from "@/services/api/attendanceMatrixApi";
import { AttendanceMatrixTable } from "./AttendanceMatrixTable";
import { ReportKpiStrip, type ReportKpiItem } from "./ReportKpiStrip";
import { CertificatesReportPanel, ProgressReportPanel } from "./BatchReports";
import type { Row } from "@/features/workspace/resources";
import { deduplicatedGet } from "@/services/api/apiClient";
import {
  REPORTS_QUIZ_TABLE_KEY,
  REPORTS_RESTORE_FLAG,
  REPORTS_STATE_KEY,
  readJson,
  scheduleRestoreFlagClear,
  shouldRestoreReports,
  writeJson,
} from "./reportsState";

/** Calendar-date arithmetic on YYYY-MM-DD strings (UTC, so no time-zone shifting). */
const addDaysYmd = (ymd: string, days: number): string => {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

const personName = (row: Row) =>
  [row.firstName, row.lastName].filter(Boolean).join(" ") ||
  String(row.traineeName ?? row.email ?? "Trainee");

const SUBMISSION_STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "SUBMITTED", label: "Submitted" },
  { value: "EVALUATED", label: "Evaluated" },
  { value: "IN_PROGRESS", label: "In progress" },
];

const TRAINEE_STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "ACTIVE", label: "Active" },
  { value: "INACTIVE", label: "Inactive" },
];

function useSearch() {
  const [value, setValue] = useState("");
  const [term, setTerm] = useState("");
  useEffect(() => {
    const id = setTimeout(() => {
      const next = value.trim();
      setTerm(next.length >= 2 ? next : "");
    }, 400);
    return () => clearTimeout(id);
  }, [value]);
  return { value, setValue, term };
}

/** Paged report table integrated with toolbar inside the shared container. */
function ReportTable({
  caption,
  path,
  params,
  columns,
  rowHeight = 50,
  actionsWidth,
  emptyTitle,
  emptyHint,
  emptyIcon,
  searchPlaceholder,
  searchClassName,
  extraFilters,
  hasExtraFilters = false,
  activeFilterCount,
  onClearExtraFilters,
  onSearchTermChange,
  actions,
  enabled = true,
  onRefreshExtra,
  filtersDisabled = false,
  persistKey,
}: {
  /** sessionStorage key under which this table remembers its page and search. */
  persistKey?: string;
  caption: string;
  path: string;
  params?: Record<string, string | undefined>;
  columns: Column[];
  rowHeight?: number;
  actionsWidth?: number;
  emptyTitle: string;
  emptyHint: string;
  emptyIcon?: ComponentType<{ className?: string }>;
  searchPlaceholder?: string;
  searchClassName?: string;
  extraFilters?: ReactNode;
  hasExtraFilters?: boolean;
  activeFilterCount?: number;
  onClearExtraFilters?: () => void;
  onSearchTermChange?: (term: string) => void;
  actions?: (row: Row) => React.ReactNode;
  enabled?: boolean;
  onRefreshExtra?: () => void;
  /** Disables search and refresh (e.g. no batch selected) and keeps the plain empty state. */
  filtersDisabled?: boolean;
}) {
  const paramsKey = JSON.stringify(params ?? {});
  const [pageState, setPageState] = useState({ page: 1, paramsKey });
  const page = pageState.paramsKey === paramsKey ? pageState.page : 1;
  const setPage = useCallback(
    (nextPage: number) => setPageState({ page: nextPage, paramsKey }),
    [paramsKey]
  );
  const [size, setSize] = useState(10);
  const search = useSearch();

  // The Quiz table remembers its page and search across a visit to the review page (see reportsState).
  const tableReady = useRef(false);
  useEffect(() => {
    if (!persistKey) return;
    if (shouldRestoreReports()) {
      const saved = readJson<{ page?: number; search?: string; paramsKey?: string }>(persistKey);
      if (saved?.search) search.setValue(saved.search);
      if (saved?.page && saved.page > 1 && saved.paramsKey) setPageState({ page: saved.page, paramsKey: saved.paramsKey });
    }
    const id = window.setTimeout(() => {
      tableReady.current = true;
    }, 50);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!persistKey || !tableReady.current) return;
    writeJson(persistKey, { page, search: search.value, paramsKey });
  }, [persistKey, page, search.value, paramsKey]);

  useEffect(() => {
    onSearchTermChange?.(search.term);
  }, [search.term, onSearchTermChange]);

  const list = useListQuery(
    path,
    { ...(params ?? {}), search: searchPlaceholder ? search.term || undefined : undefined },
    page,
    size,
    enabled
  );

  const hasFilters = !filtersDisabled && Boolean(search.term || hasExtraFilters);

  const clearAll = () => {
    search.setValue("");
    onClearExtraFilters?.();
    setPage(1);
  };

  const toolbar =
    searchPlaceholder || extraFilters ? (
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        {searchPlaceholder && (
          <div className={searchClassName ?? "min-w-0 flex-1 lg:min-w-[240px]"}>
            <label htmlFor={`${path}-search`} className="sr-only">
              {searchPlaceholder}
            </label>
            <Input
              id={`${path}-search`}
              type="search"
              placeholder={searchPlaceholder}
              className="h-9 text-[13px]"
              disabled={filtersDisabled}
              value={search.value}
              onChange={(event) => {
                search.setValue(event.target.value);
                setPage(1);
              }}
            />
          </div>
        )}
        <ResponsiveFilters
          active={hasExtraFilters}
          activeCount={activeFilterCount}
          trailing={
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-9 w-9 shrink-0"
                  onClick={() => {
                    list.reload();
                    onRefreshExtra?.();
                  }}
                  disabled={list.loading || filtersDisabled}
                  aria-label={`Refresh ${caption.toLowerCase()}`}
                >
                  <RefreshCw
                    className={`h-4 w-4 ${
                      list.loading ? "animate-spin motion-reduce:animate-none text-[#DE896A]" : ""
                    }`}
                    aria-hidden="true"
                  />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Refresh {caption.toLowerCase()}</TooltipContent>
            </Tooltip>
          }
        >
          {extraFilters}
        </ResponsiveFilters>
      </div>
    ) : undefined;

  return (
    <DataTable
      caption={caption}
      columns={columns}
      rows={list.rows}
      rowKey={(row) => String(row.id)}
      rowHeight={rowHeight}
      actionsWidth={actionsWidth}
      actionsHeaderClass="[&_.ag-header-cell-label]:justify-end"
      containerClassName="rounded-none border-0 [&_.ag-header-cell-text]:text-[12px] [&_.ag-header-cell-text]:font-medium"
      footerClassName="min-h-[44px] px-3 py-2"
      toolbar={toolbar}
      loading={list.loading}
      error={list.error}
      onRetry={list.reload}
      emptyTitle={hasFilters ? "Nothing matches your filters" : emptyTitle}
      emptyHint={hasFilters ? "Try adjusting your search or clearing the active filters." : emptyHint}
      emptyIcon={hasFilters ? SearchX : emptyIcon}
      emptyAction={
        hasFilters ? (
          <Button variant="outline" size="sm" onClick={clearAll}>
            Clear filters
          </Button>
        ) : undefined
      }
      page={page}
      totalPages={list.totalPages}
      totalRecords={list.totalRecords}
      onPage={setPage}
      pageSize={size}
      onPageSize={(next) => {
        setSize(next);
        setPage(1);
      }}
      actions={actions}
    />
  );
}

export default function ReportsPage() {
  const permissions = useAppSelector((state) => state.auth.user?.permissions ?? []);
  const has = (code: string) => permissions.includes(code);
  const canRead = has("assessment:read") || has("trainee:read") || has("attendance:read") || has("certificate:read");

  const router = useRouter();
  const [tab, setTab] = useState("");
  const [countsTick, setCountsTick] = useState(0);

  // Filter lookup data (loaded only when user holds corresponding read permissions)
  const [courses, setCourses] = useState<Row[]>([]);
  const [batches, setBatches] = useState<Row[]>([]);
  const [assessments, setAssessments] = useState<Row[]>([]);

  // Per-tab filter states (server-supported query parameters only)
  const [subCourseId, setSubCourseId] = useState("");
  const [subBatchId, setSubBatchId] = useState("");
  const [subAssessmentId, setSubAssessmentId] = useState("");
  const [subStatus, setSubStatus] = useState("");

  // Tab and Quiz filters survive a visit to the dedicated review page: restored only when the user comes back from it.
  const persistReady = useRef(false);
  useEffect(() => {
    if (shouldRestoreReports()) {
      const saved = readJson<{ tab?: string; subCourseId?: string; subBatchId?: string; subAssessmentId?: string; subStatus?: string }>(
        REPORTS_STATE_KEY
      );
      if (saved) {
        if (saved.tab) setTab(saved.tab);
        setSubCourseId(saved.subCourseId ?? "");
        setSubBatchId(saved.subBatchId ?? "");
        setSubAssessmentId(saved.subAssessmentId ?? "");
        setSubStatus(saved.subStatus ?? "");
      }
      scheduleRestoreFlagClear();
    }
    const id = window.setTimeout(() => {
      persistReady.current = true;
    }, 50);
    return () => window.clearTimeout(id);
  }, []);
  useEffect(() => {
    if (!persistReady.current) return;
    writeJson(REPORTS_STATE_KEY, { tab, subCourseId, subBatchId, subAssessmentId, subStatus });
  }, [tab, subCourseId, subBatchId, subAssessmentId, subStatus]);

  const openReview = (row: Row) => {
    // Remember where we were; the flag also covers the browser Back button.
    writeJson(REPORTS_STATE_KEY, { tab: "submissions", subCourseId, subBatchId, subAssessmentId, subStatus });
    try {
      sessionStorage.setItem(REPORTS_RESTORE_FLAG, "1");
    } catch {
      /* ignore */
    }
    router.push(`/trainer/reports/quiz/${encodeURIComponent(String(row.id))}`);
  };

  const [attInstitutionId, setAttInstitutionId] = useState("");
  const [attBatchId, setAttBatchId] = useState("");
  // Chosen range (YYYY-MM-DD, inclusive); "" means "use the default valid value for the batch".
  const [attFrom, setAttFrom] = useState("");
  const [attTo, setAttTo] = useState("");
  const [downloading, setDownloading] = useState(false);
  const downloadLock = useRef(false);
  const [batchesLoaded, setBatchesLoaded] = useState(!has("batch:read"));
  const [batchesError, setBatchesError] = useState("");
  const [batchesTick, setBatchesTick] = useState(0);
  const retryBatches = () => {
    setBatchesLoaded(false);
    setBatchesError("");
    setBatchesTick((n) => n + 1);
  };
  // Trainee-wise attendance register (same builder as the Excel export).
  const [matrix, setMatrix] = useState<AttendanceMatrix | null>(null);
  const [matrixLoading, setMatrixLoading] = useState(false);
  const [matrixError, setMatrixError] = useState("");
  const [matrixTick, setMatrixTick] = useState(0);

  // Contextual KPI state for the active tab
  const [kpiLoading, setKpiLoading] = useState(true);
  const [kpis, setKpis] = useState<ReportKpiItem[]>([]);

  const tabs = [
    has("assessment:read") && { id: "submissions", label: "Quiz" },
    has("trainee:read") && { id: "progress", label: "Progress" },
    has("attendance:read") && { id: "attendance", label: "Attendance" },
    has("certificate:read") && { id: "certificates", label: "Certificates" },
  ].filter(Boolean) as { id: string; label: string }[];
  // Falls back to the first tab (Quiz) if the stored tab no longer exists.
  const active = tabs.some((t) => t.id === tab) ? tab : tabs[0]?.id || "";

  useEffect(() => {
    if (!canRead) return;
    if (has("course:read")) {
      listAll("/courses").then(setCourses).catch(() => setCourses([]));
    }
    if (has("batch:read")) {
      listAll("/batches")
        .then((list) => {
          setBatches(list);
          setBatchesError("");
        })
        .catch((cause) => {
          setBatches([]);
          setBatchesError(apiErrorMessage(cause, "Your batches could not be loaded."));
        })
        .finally(() => setBatchesLoaded(true));
    }
    if (has("assessment:read")) {
      // Quizzes only: assignments are disabled, and this tab lists quiz results.
      listAll("/assessments", { assessmentType: "QUIZ" }).then(setAssessments).catch(() => setAssessments([]));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canRead, batchesTick]);

  useEffect(() => {
    const offs = [
      onDataChanged(() => setCountsTick((n) => n + 1), "/assessment-submissions"),
      onDataChanged(() => setCountsTick((n) => n + 1), "/attendance/records"),
      onDataChanged(() => setCountsTick((n) => n + 1), "/trainees"),
      onDataChanged(() => setCountsTick((n) => n + 1), "/certificates"),
    ];
    return () => offs.forEach((off) => off());
  }, []);

  // Attendance is always one authorised batch over one inclusive date range. Everything is derived (not synced
  // through effects) so a stale institution / batch / range combination is never queried or downloaded.
  const attBatches = batches.filter((b) => String(b.status ?? "").toUpperCase() !== "CANCELLED");
  const attInstitutions = Array.from(
    attBatches.reduce((map, b) => {
      const id = String(b.institutionId ?? "");
      if (id) map.set(id, String(b.institutionName ?? "Institution"));
      return map;
    }, new Map<string, string>())
  )
    .map(([id, name]) => ({ id, name }))
    .sort((x, y) => x.name.localeCompare(y.name));
  const attInstitutionEff = attInstitutions.some((i) => i.id === attInstitutionId)
    ? attInstitutionId
    : attInstitutions.length === 1
    ? attInstitutions[0].id
    : "";
  const attInstitutionBatches = attBatches
    .filter((b) => String(b.institutionId ?? "") === attInstitutionEff)
    .sort((x, y) => String(x.name).localeCompare(String(y.name)));
  const attBatch =
    attInstitutionBatches.find((b) => String(b.id) === attBatchId) ??
    (attInstitutionBatches.length === 1 ? attInstitutionBatches[0] : undefined);
  const attBatchEff = attBatch ? String(attBatch.id) : "";
  const todayYmd = dateOnly(new Date());
  const attMin = attBatch ? dateOnly(attBatch.startDate) : "";
  const attEnd = attBatch ? dateOnly(attBatch.endDate) : "";
  const attNotStarted = Boolean(attMin && attMin > todayYmd);
  // Latest selectable day: the earlier of the batch end date and today (no future dates).
  const attMax = attEnd && attEnd < todayYmd ? attEnd : todayYmd;
  const attDefaultFrom = attMin && addDaysYmd(attMax, -6) < attMin ? attMin : addDaysYmd(attMax, -6);
  const attRangeReady = Boolean(attBatch) && !attNotStarted;
  const attFromEff = !attRangeReady
    ? ""
    : attFrom && attFrom >= attMin && attFrom <= attMax
    ? attFrom
    : attDefaultFrom;
  const attToEff = !attRangeReady
    ? ""
    : attTo && attTo >= attFromEff && attTo <= attMax
    ? attTo
    : attMax;
  const attEnabled = Boolean(attBatchEff && attFromEff && attToEff);

  const downloadAttendanceReport = async () => {
    if (!attEnabled || downloadLock.current) return;
    downloadLock.current = true;
    setDownloading(true);
    const code = String(attBatch?.code ?? "batch").replace(/[^A-Za-z0-9_-]/g, "");
    try {
      await downloadAuthenticatedFile(
        `/attendance/reports/batch/${encodeURIComponent(attBatchEff)}/export?startDate=${attFromEff}&endDate=${attToEff}`,
        `Attendance_${code}_${attFromEff}_to_${attToEff}.xlsx`
      );
      toast.success("Attendance report downloaded");
    } catch (cause) {
      toast.error("The attendance report could not be generated", { description: apiErrorMessage(cause) });
    } finally {
      downloadLock.current = false;
      setDownloading(false);
    }
  };

  useEffect(() => {
    if (active !== "attendance" || !attEnabled) {
      setMatrix(null);
      setMatrixError("");
      setMatrixLoading(false);
      return;
    }
    const controller = new AbortController();
    setMatrixLoading(true);
    setMatrixError("");
    getAttendanceMatrix(attBatchEff, attFromEff, attToEff, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setMatrix(data);
      })
      .catch((cause) => {
        if (controller.signal.aborted) return;
        setMatrix(null);
        setMatrixError(apiErrorMessage(cause, "The attendance report could not be loaded."));
      })
      .finally(() => {
        if (!controller.signal.aborted) setMatrixLoading(false);
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, attEnabled, attBatchEff, attFromEff, attToEff, matrixTick, countsTick]);

  const loadContextualKpis = useCallback(async () => {
    if (!active) {
      setKpiLoading(false);
      setKpis([]);
      return;
    }

    setKpiLoading(true);
    try {
      if (active === "submissions" && has("assessment:read")) {
        const [allRes, evalRes, pendingRes] = await Promise.all([
          deduplicatedGet<Envelope<Row[]>>("/assessment-submissions", {
            params: { page: 1, limit: 1, assessmentType: "QUIZ" },
          }),
          deduplicatedGet<Envelope<Row[]>>("/assessment-submissions", {
            params: { page: 1, limit: 1, assessmentType: "QUIZ", submissionStatus: "EVALUATED" },
          }),
          deduplicatedGet<Envelope<Row[]>>("/assessment-submissions", {
            params: { page: 1, limit: 1, assessmentType: "QUIZ", submissionStatus: "SUBMITTED" },
          }),
        ]);
        const next: ReportKpiItem[] = [];
        if (typeof allRes?.pagination?.totalRecords === "number") {
          next.push({
            label: "Total quiz submissions",
            value: allRes.pagination.totalRecords,
            icon: FileCheck2,
            iconClass: "text-[#DE896A]",
          });
        }
        if (typeof evalRes?.pagination?.totalRecords === "number") {
          next.push({
            label: "Evaluated quizzes",
            value: evalRes.pagination.totalRecords,
            icon: CheckCircle2,
            iconClass: "text-[#10B981]",
          });
        }
        if (typeof pendingRes?.pagination?.totalRecords === "number") {
          next.push({
            label: "Pending evaluation",
            value: pendingRes.pagination.totalRecords,
            icon: Clock,
            iconClass: "text-[#F59E0B]",
          });
        }
        setKpis(next);
      } else if (active === "attendance") {
        // Attendance KPIs come from the matrix response, so they always describe the same batch, range and roster.
        setKpis([]);
      } else {
        setKpis([]);
      }
    } catch {
      setKpis([]);
    } finally {
      setKpiLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    active,
    countsTick,
  ]);

  useEffect(() => {
    void loadContextualKpis();
  }, [loadContextualKpis]);

  if (tabs.length === 0) {
    return (
      <div
        role="alert"
        className="rounded-[8px] border border-[#E5E7EB] bg-white p-6 text-sm text-[#102747]"
      >
        Your account does not have access to reports.
      </div>
    );
  }

  const subVisibleBatches = subCourseId
    ? batches.filter((b) => String(b.courseId ?? "") === subCourseId)
    : batches;
  const subVisibleAssessments = subCourseId
    ? assessments.filter((a) => String(a.courseId ?? "") === subCourseId)
    : assessments;

  return (
    <div className="space-y-3.5">
      <PageHeader title="Reports" />

      <section className="overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white">
        <Tabs value={active} onValueChange={setTab}>
          <TabsList
            aria-label="Report sections"
            className="px-4 [&::-webkit-scrollbar]:hidden [scrollbar-width:none]"
          >
            {tabs.map((t) => (
              <TabsTrigger
                key={t.id}
                value={t.id}
                className="h-10 px-4 py-0 text-[13px] font-medium duration-150 data-[state=active]:border-[#DE896A] data-[state=active]:text-[#8C4438]"
              >
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>

          {has("assessment:read") && (
            <TabsContent value="submissions" className="mt-0">
              <ReportKpiStrip
                loading={kpiLoading}
                items={
                  kpiLoading
                    ? [
                        { label: "Total quiz submissions", value: 0, icon: FileCheck2, iconClass: "text-[#DE896A]" },
                        { label: "Evaluated quizzes", value: 0, icon: CheckCircle2, iconClass: "text-[#10B981]" },
                        { label: "Pending evaluation", value: 0, icon: Clock, iconClass: "text-[#F59E0B]" },
                      ]
                    : kpis
                }
              />
              <ReportTable
                persistKey={REPORTS_QUIZ_TABLE_KEY}
                caption="Quiz submissions"
                path="/assessment-submissions"
                params={{
                  assessmentType: "QUIZ",
                  courseId: subCourseId || undefined,
                  batchId: subBatchId || undefined,
                  assessmentId: subAssessmentId || undefined,
                  submissionStatus: subStatus || undefined,
                }}
                rowHeight={52}
                actionsWidth={108}
                searchPlaceholder="Search trainee or registration no."
                hasExtraFilters={Boolean(subCourseId || subBatchId || subAssessmentId || subStatus)}
                onClearExtraFilters={() => {
                  setSubCourseId("");
                  setSubBatchId("");
                  setSubAssessmentId("");
                  setSubStatus("");
                }}
                onRefreshExtra={() => setCountsTick((n) => n + 1)}
                extraFilters={
                  <>
                    {courses.length > 0 && (
                      <div className="w-full sm:w-[165px]">
                        <DropdownSelect
                          className="h-[34px]"
                          aria-label="Course filter"
                          value={subCourseId}
                          onValueChange={(val) => {
                            setSubCourseId(val);
                            setSubBatchId("");
                            setSubAssessmentId("");
                          }}
                          placeholder="All courses"
                          options={[
                            { value: "", label: "All courses" },
                            ...courses.map((c) => ({ value: String(c.id), label: String(c.name) })),
                          ]}
                        />
                      </div>
                    )}
                    {subVisibleBatches.length > 0 && (
                      <div className="w-full sm:w-[165px]">
                        <DropdownSelect
                          className="h-[34px]"
                          aria-label="Batch filter"
                          value={subBatchId}
                          onValueChange={setSubBatchId}
                          placeholder="All batches"
                          options={[
                            { value: "", label: "All batches" },
                            ...subVisibleBatches.map((b) => ({
                              value: String(b.id),
                              label: String(b.name),
                            })),
                          ]}
                        />
                      </div>
                    )}
                    {subVisibleAssessments.length > 0 && (
                      <div className="w-full sm:w-[175px]">
                        <DropdownSelect
                          className="h-[34px]"
                          aria-label="Quiz filter"
                          value={subAssessmentId}
                          onValueChange={setSubAssessmentId}
                          placeholder="All quizzes"
                          options={[
                            { value: "", label: "All quizzes" },
                            ...subVisibleAssessments.map((a) => ({
                              value: String(a.id),
                              label: String(a.title),
                            })),
                          ]}
                        />
                      </div>
                    )}
                    <div className="w-full sm:w-[140px]">
                      <DropdownSelect
                        className="h-[34px]"
                        aria-label="Submission status filter"
                        value={subStatus}
                        onValueChange={setSubStatus}
                        placeholder="All statuses"
                        options={SUBMISSION_STATUS_OPTIONS}
                      />
                    </div>
                  </>
                }
                columns={[
                  {
                    key: "trainee",
                    header: "Trainee",
                    minWidth: 190,
                    flex: 2.2,
                    tooltipValue: (row) => personName(row),
                    cell: (row) => (
                      <div className="min-w-0 leading-tight">
                        <p className="truncate text-[13px] font-medium text-[#142B49]">
                          {personName(row)}
                        </p>
                        <p className="mt-[3px] truncate text-[12px] font-normal text-[#64748B] tabular-nums">
                          {String(row.registrationNumber ?? "—")}
                        </p>
                      </div>
                    ),
                  },
                  {
                    key: "assessmentTitle",
                    header: "Quiz",
                    minWidth: 165,
                    flex: 1.8,
                    tooltipValue: (row) => String(row.assessmentTitle ?? "—"),
                    cell: (row) => {
                      const title = String(row.assessmentTitle ?? "—");
                      return (
                        <span
                          className="block w-full truncate text-[13px] font-normal text-[#102747]"
                        >
                          {title}
                        </span>
                      );
                    },
                  },
                  {
                    key: "attemptNumber",
                    header: "Attempt",
                    align: "center",
                    headerClass: "[&_.ag-header-cell-label]:justify-center",
                    minWidth: 78,
                    maxWidth: 94,
                    flex: 0.45,
                    cell: (row) => (
                      <span className="text-[13px] font-normal text-[#102747] tabular-nums">
                        {row.attemptNumber == null ? "—" : Number(row.attemptNumber)}
                      </span>
                    ),
                  },
                  {
                    key: "marks",
                    header: "Marks",
                    align: "center",
                    headerClass: "[&_.ag-header-cell-label]:justify-center",
                    minWidth: 92,
                    maxWidth: 112,
                    flex: 0.55,
                    cell: (row) => (
                      <span className="text-[13px] font-normal text-[#102747] tabular-nums">
                        {row.obtainedMarks == null
                          ? "—"
                          : `${Number(row.obtainedMarks)} / ${Number(row.totalMarks ?? 0)}`}
                      </span>
                    ),
                  },
                  {
                    key: "percentage",
                    header: "Score",
                    align: "center",
                    headerClass: "[&_.ag-header-cell-label]:justify-center",
                    minWidth: 80,
                    maxWidth: 96,
                    flex: 0.5,
                    cell: (row) => (
                      <span className="text-[13px] font-normal text-[#102747] tabular-nums">
                        {formatPercent(row.percentage) || "—"}
                      </span>
                    ),
                  },
                  {
                    key: "submittedAt",
                    header: "Submitted",
                    minWidth: 102,
                    maxWidth: 122,
                    flex: 0.6,
                    cell: (row) => (
                      <span className="whitespace-nowrap text-[13px] font-normal text-[#64748B] tabular-nums">
                        {row.submittedAt ? formatDateOnly(row.submittedAt) : "—"}
                      </span>
                    ),
                  },
                  {
                    key: "status",
                    header: "Status",
                    align: "center",
                    headerClass: "[&_.ag-header-cell-label]:justify-center",
                    minWidth: 96,
                    maxWidth: 116,
                    flex: 0.55,
                    cell: (row) => (
                      <StatusBadge
                        status={row.status}
                        className="inline-flex h-[22px] w-fit items-center self-center rounded-[6px] px-2 text-[11.5px] font-medium leading-4"
                      />
                    ),
                  },
                ]}
                emptyTitle="No quiz submissions yet"
                emptyHint="Quiz submissions appear here once trainees attempt a published quiz."
                emptyIcon={FileCheck2}
                actions={(row) =>
                  row.status === "IN_PROGRESS" ? null : (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-[30px] rounded-[6px] px-2.5 text-[12px] font-medium"
                      onClick={() => openReview(row)}
                    >
                      <Eye className="mr-1 h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
                      <span>
                        {has("assessment:evaluate") && row.status === "SUBMITTED"
                          ? "Evaluate"
                          : "Review"}
                      </span>
                    </Button>
                  )
                }
              />
            </TabsContent>
          )}

          {has("trainee:read") && (
            <TabsContent value="progress" className="mt-0">
              <ProgressReportPanel batches={batches} batchesLoaded={batchesLoaded} batchesError={batchesError} onRetryBatches={retryBatches} refreshKey={countsTick} />
            </TabsContent>
          )}

          {has("attendance:read") && (
            <TabsContent value="attendance" className="mt-0">
              <div className="border-b border-[#E5E7EB] bg-white px-4 py-3" role="group" aria-label="Attendance report selection">
                <div className="flex flex-wrap items-end gap-x-3 gap-y-2.5">
                  <div className="w-full sm:w-[260px]">
                    <label htmlFor="att-institution" className="mb-1 block text-[12px] font-medium text-[#142B49]">
                      Institution
                    </label>
                    <DropdownSelect
                      id="att-institution"
                      className="h-9 text-[13px]"
                      disabled={attInstitutions.length === 0}
                      value={attInstitutionEff}
                      onValueChange={(val) => {
                        if (!val) return;
                        setAttInstitutionId(val);
                        setAttBatchId("");
                        setAttFrom("");
                        setAttTo("");
                      }}
                      placeholder={batchesLoaded ? (attInstitutions.length === 0 ? "No batches assigned" : "Select institution") : "Loading..."}
                      options={attInstitutions.map((i) => ({ value: i.id, label: i.name }))}
                    />
                  </div>
                  <div className="w-full sm:w-[300px]">
                    <label htmlFor="att-batch" className="mb-1 block text-[12px] font-medium text-[#142B49]">
                      Batch
                    </label>
                    <DropdownSelect
                      id="att-batch"
                      className="h-9 text-[13px]"
                      disabled={!attInstitutionEff}
                      value={attBatchEff}
                      onValueChange={(val) => {
                        if (!val) return;
                        setAttBatchId(val);
                        setAttFrom("");
                        setAttTo("");
                      }}
                      placeholder="Select batch"
                      options={attInstitutionBatches.map((b) => ({
                        value: String(b.id),
                        label: String(b.name),
                        description: String(b.status ?? "").toUpperCase() === "COMPLETED" ? "Completed" : undefined,
                      }))}
                    />
                  </div>
                  <div className="w-full sm:w-[150px]">
                    <label htmlFor="att-from" className="mb-1 block text-[12px] font-medium text-[#142B49]">
                      From date
                    </label>
                    <DatePicker
                      id="att-from"
                      value={attFromEff}
                      onChange={setAttFrom}
                      min={attMin || undefined}
                      max={attToEff || attMax || undefined}
                      disabled={!attRangeReady}
                      placeholder="From date"
                    />
                  </div>
                  <div className="w-full sm:w-[150px]">
                    <label htmlFor="att-to" className="mb-1 block text-[12px] font-medium text-[#142B49]">
                      To date
                    </label>
                    <DatePicker
                      id="att-to"
                      value={attToEff}
                      onChange={setAttTo}
                      min={attFromEff || attMin || undefined}
                      max={attMax || undefined}
                      disabled={!attRangeReady}
                      placeholder="To date"
                    />
                  </div>
                  <Button
                    type="button"
                    onClick={downloadAttendanceReport}
                    disabled={!attEnabled || downloading}
                    isLoading={downloading}
                    className="h-9 w-full px-3.5 text-[13px] font-medium sm:w-auto lg:ml-auto"
                  >
                    <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />
                    {downloading ? "Preparing report..." : "Download attendance report"}
                  </Button>
                </div>
                <p className="mt-2 text-[12px] text-[#64748B]">
                  {attNotStarted
                    ? `This batch has not started yet (starts ${formatDateOnly(attMin)}).`
                    : "The table and the Excel report use the same data for the whole selected range."}
                </p>
              </div>
              <ReportKpiStrip
                compact
                loading={attEnabled && matrixLoading && !matrix}
                items={
                  attEnabled && (matrix || matrixLoading)
                    ? [
                        { label: "Total trainees", value: matrix?.summary.trainees ?? 0, icon: Users, iconClass: "text-[#DE896A]" },
                        { label: "Total sessions", value: matrix?.summary.sessions ?? 0, icon: CalendarClock, iconClass: "text-[#6366F1]" },
                        { label: "Total attendance records", value: matrix?.summary.attendanceRecords ?? 0, icon: ClipboardList, iconClass: "text-[#10B981]" },
                      ]
                    : []
                }
              />
              <AttendanceMatrixTable
                matrix={attEnabled ? matrix : null}
                loading={matrixLoading}
                error={matrixError}
                onRetry={() => setMatrixTick((n) => n + 1)}
                onRefresh={() => setMatrixTick((n) => n + 1)}
                disabled={!attEnabled}
                emptyTitle={
                  batchesError
                    ? "Batches could not be loaded"
                    : !batchesLoaded
                    ? "Loading batches..."
                    : attBatches.length === 0
                    ? "No batches assigned"
                    : !attInstitutionEff
                    ? "Select an institution"
                    : !attBatchEff
                    ? "Select a batch"
                    : "This batch has not started yet"
                }
                emptyHint={
                  batchesError
                    ? `${batchesError} Reload the page or try again.`
                    : !batchesLoaded
                    ? "Fetching your assigned batches."
                    : attBatches.length === 0
                    ? "Attendance reports appear once you are assigned to a batch."
                    : !attInstitutionEff
                    ? "Choose an institution, then a batch, to see attendance."
                    : !attBatchEff
                    ? "Choose a batch to see its attendance."
                    : `Attendance can be viewed from ${formatDateOnly(attMin)}.`
                }
              />
            </TabsContent>
          )}

          {has("certificate:read") && (
            <TabsContent value="certificates" className="mt-0">
              <CertificatesReportPanel batches={batches} batchesLoaded={batchesLoaded} batchesError={batchesError} onRetryBatches={retryBatches} refreshKey={countsTick} />
            </TabsContent>
          )}
        </Tabs>
      </section>
    </div>
  );
}
