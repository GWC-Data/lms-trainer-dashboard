"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, ClipboardList, Users } from "lucide-react";
import { toast } from "sonner";
import { DatePicker } from "@/components/ui/date-picker";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/layouts/PageHeader";
import { downloadAuthenticatedFile, listAll } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { apiErrorMessage } from "@/lib/apiErrors";
import { isBatchCancelled } from "@/lib/batchStatus";
import { onDataChanged } from "@/lib/dataEvents";
import { dateOnly, formatDateOnly } from "@/lib/dateOnly";
import { getAttendanceMatrix, type AttendanceMatrix } from "@/services/api/attendanceMatrixApi";
import { useAppSelector } from "@/store/hooks";
import { AssignmentReportPanel } from "./AssignmentReportPanel";
import { AttendanceMatrixTable } from "./AttendanceMatrixTable";
import { CertificatesReportPanel, ProgressReportPanel } from "./BatchReports";
import { ProjectReportPanel } from "./ProjectReportPanel";
import { QuizReportPanel } from "./QuizReportPanel";
import {
  AcademicScopeFields,
  DownloadReportButton,
  ReportFilterCard,
  ReportFilterField,
  useAcademicBatchScope,
} from "./ReportFilterLayout";
import { ReportKpiStrip } from "./ReportKpiStrip";
import {
  REPORTS_RESTORE_FLAG,
  REPORTS_STATE_KEY,
  readJson,
  scheduleRestoreFlagClear,
  shouldRestoreReports,
  writeJson,
} from "./reportsState";

/** Calendar-date arithmetic on YYYY-MM-DD strings (UTC so plain dates never shift across zones). */
const addDaysYmd = (ymd: string, days: number): string => {
  if (!ymd) return "";
  const d = new Date(`${ymd}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return "";
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

export default function ReportsPage() {
  const permissions = useAppSelector((state) => state.auth.user?.permissions ?? []);
  const has = (code: string) => permissions.includes(code);
  const canRead =
    has("assessment:read") ||
    has("trainee:read") ||
    has("attendance:read") ||
    has("certificate:read");

  const router = useRouter();
  const [tab, setTab] = useState("");
  const [countsTick, setCountsTick] = useState(0);
  const [batches, setBatches] = useState<Row[]>([]);
  const [batchesLoaded, setBatchesLoaded] = useState(!has("batch:read"));
  const [batchesError, setBatchesError] = useState("");
  const [batchesTick, setBatchesTick] = useState(0);

  const retryBatches = () => {
    setBatchesLoaded(false);
    setBatchesError("");
    setBatchesTick((n) => n + 1);
  };

  // Preserve active tab across quiz review navigation.
  const persistReady = useRef(false);
  useEffect(() => {
    if (shouldRestoreReports()) {
      const saved = readJson<{ tab?: string }>(REPORTS_STATE_KEY);
      if (saved?.tab) setTab(saved.tab);
      scheduleRestoreFlagClear();
    }
    const id = window.setTimeout(() => {
      persistReady.current = true;
    }, 50);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    if (!persistReady.current) return;
    writeJson(REPORTS_STATE_KEY, { tab });
  }, [tab]);

  const openReview = (submissionId: string) => {
    writeJson(REPORTS_STATE_KEY, { tab: "submissions" });
    try {
      sessionStorage.setItem(REPORTS_RESTORE_FLAG, "1");
    } catch {
      /* ignore */
    }
    router.push(`/trainer/reports/quiz/${encodeURIComponent(submissionId)}`);
  };

  // Opening a submitted project leaves Reports; coming back restores this tab and its filters.
  const openProject = (submissionId: string) => {
    writeJson(REPORTS_STATE_KEY, { tab: "projects" });
    try {
      sessionStorage.setItem(REPORTS_RESTORE_FLAG, "1");
    } catch {
      /* ignore */
    }
    router.push(`/trainer/projects/${encodeURIComponent(submissionId)}`);
  };

  // Attendance tab filter & matrix state
  const [attInstitutionId, setAttInstitutionId] = useState("");
  const [attCourseId, setAttCourseId] = useState("");
  const [attBatchId, setAttBatchId] = useState("");
  const [attFrom, setAttFrom] = useState("");
  const [attTo, setAttTo] = useState("");
  const [downloading, setDownloading] = useState(false);
  const downloadLock = useRef(false);
  const [matrix, setMatrix] = useState<AttendanceMatrix | null>(null);
  const [matrixLoading, setMatrixLoading] = useState(false);
  const [matrixError, setMatrixError] = useState("");
  const [matrixTick, setMatrixTick] = useState(0);

  const tabs = [
    has("assessment:read") && { id: "submissions", label: "Quiz" },
    has("assessment:read") && { id: "assignments", label: "Assignments" },
    has("assessment:read") && { id: "projects", label: "Projects" },
    has("trainee:read") && { id: "progress", label: "Progress" },
    has("attendance:read") && { id: "attendance", label: "Attendance" },
    has("certificate:read") && { id: "certificates", label: "Certificates" },
  ].filter(Boolean) as { id: string; label: string }[];

  const active = tabs.some((t) => t.id === tab) ? tab : tabs[0]?.id || "";

  useEffect(() => {
    if (!canRead) return;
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

  const filterAttendanceBatches = useCallback(
    (b: { status: string }) => !isBatchCancelled(b),
    []
  );
  const attScope = useAcademicBatchScope({
    batches,
    filterBatch: filterAttendanceBatches,
    institutionId: attInstitutionId,
    courseId: attCourseId,
    batchId: attBatchId,
  });

  const {
    allBatches: attAllBatches,
    eligible: attEligible,
    institutions: attInstitutions,
    institutionEff: attInstitutionEff,
    courses: attCourses,
    courseEff: attCourseEff,
    scopedBatches: attScopedBatches,
    batch: attBatch,
    batchEff: attBatchEff,
  } = attScope;

  // Date bounds in Asia/Kolkata matching the selected batch schedule.
  const todayYmd = dateOnly(new Date());
  const attMin = attBatch ? dateOnly(attBatch.startDate) : "";
  const attEnd = attBatch ? dateOnly(attBatch.endDate) : "";
  const attNotStarted = Boolean(attMin && attMin > todayYmd);
  const attMax = attEnd ? (attEnd < todayYmd ? attEnd : todayYmd) : todayYmd;
  const attSevenDaysBack = attMax ? addDaysYmd(attMax, -6) : "";
  const attBatchEnded = Boolean(attEnd && attEnd < todayYmd);
  const attDefaultFrom =
    attBatchEnded && attMin
      ? attMin
      : attMin && attSevenDaysBack && attSevenDaysBack < attMin
      ? attMin
      : attSevenDaysBack;
  const attRangeReady = Boolean(attBatchEff) && !attNotStarted && Boolean(attMax);

  const attFromEff = !attRangeReady
    ? ""
    : attFrom && (!attMin || attFrom >= attMin) && attFrom <= attMax
    ? attFrom
    : attDefaultFrom;

  const attToEff = !attRangeReady
    ? ""
    : attTo && attTo >= attFromEff && attTo <= attMax
    ? attTo
    : attMax;

  const attEnabled = Boolean(attBatchEff && attFromEff && attToEff);

  const handleFromDateChange = (nextFrom: string) => {
    setAttFrom(nextFrom);
    if (nextFrom && attToEff && nextFrom > attToEff) {
      setAttTo(nextFrom <= attMax ? nextFrom : attMax);
    }
  };

  const handleToDateChange = (nextTo: string) => {
    setAttTo(nextTo);
    if (nextTo && attFromEff && nextTo < attFromEff) {
      setAttFrom(attMin && nextTo < attMin ? attMin : nextTo);
    }
  };

  const downloadAttendanceReport = async () => {
    if (!attEnabled || downloadLock.current) return;
    downloadLock.current = true;
    setDownloading(true);
    const code = String(attBatch?.code || attBatch?.name || "batch").replace(
      /[^A-Za-z0-9_-]/g,
      ""
    );
    try {
      await downloadAuthenticatedFile(
        `/attendance/reports/batch/${encodeURIComponent(attBatchEff)}/export?startDate=${attFromEff}&endDate=${attToEff}`,
        `Attendance_${code}_${attFromEff}_to_${attToEff}.xlsx`
      );
      toast.success("Attendance report downloaded");
    } catch (cause) {
      toast.error("The attendance report could not be generated", {
        description: apiErrorMessage(cause),
      });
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
  }, [active, attEnabled, attBatchEff, attFromEff, attToEff, matrixTick, countsTick]);

  if (tabs.length === 0) {
    return (
      <div
        role="alert"
        className="rounded-[8px] border border-[#E5E7EB] bg-white p-6 text-sm text-[#142B49]"
      >
        Your account does not have access to reports.
      </div>
    );
  }

  return (
    <div className="min-w-0 space-y-3 sm:space-y-4">
      <PageHeader
        title="Reports"
        subtitle="Track assessment results, trainee progress, attendance, and certificate issuance."
      />

      <Tabs value={active} onValueChange={setTab} className="min-w-0 space-y-3 sm:space-y-4">
        <div className="border-b border-[#E5E7EB]">
          <TabsList
            aria-label="Report sections"
            className="h-auto gap-1 border-b-0 bg-transparent p-0 [&::-webkit-scrollbar]:hidden [scrollbar-width:none]"
          >
            {tabs.map((t) => (
              <TabsTrigger
                key={t.id}
                value={t.id}
                className="h-11 rounded-none border-b-2 border-transparent px-4 py-0 text-[14px] font-medium text-[#64748B] no-underline outline-none ring-0 hover:text-[#142B49] hover:no-underline focus:outline-none focus:ring-0 focus-visible:bg-transparent focus-visible:outline-none focus-visible:ring-0 focus-visible:border-[#DE896A]/60 focus-visible:text-[#8C4438] focus-visible:no-underline data-[state=active]:border-[#DE896A] data-[state=active]:text-[#142B49] data-[state=active]:no-underline sm:h-10 sm:text-[13px]"
              >
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        {has("assessment:read") && (
          <TabsContent value="submissions" className="tab-fade mt-0">
            <QuizReportPanel
              batches={batches}
              batchesLoaded={batchesLoaded}
              batchesError={batchesError}
              onRetryBatches={retryBatches}
              refreshKey={countsTick}
              canEvaluate={has("assessment:evaluate")}
              onReview={openReview}
            />
          </TabsContent>
        )}

        {has("assessment:read") && (
          <TabsContent value="assignments" className="tab-fade mt-0">
            <AssignmentReportPanel
              batches={batches}
              batchesLoaded={batchesLoaded}
              batchesError={batchesError}
              onRetryBatches={retryBatches}
              refreshKey={countsTick}
            />
          </TabsContent>
        )}

        {has("assessment:read") && (
          <TabsContent value="projects" className="tab-fade mt-0">
            <ProjectReportPanel
              batches={batches}
              batchesLoaded={batchesLoaded}
              batchesError={batchesError}
              onRetryBatches={retryBatches}
              refreshKey={countsTick}
              onOpenSubmission={openProject}
            />
          </TabsContent>
        )}

        {has("trainee:read") && (
          <TabsContent value="progress" className="tab-fade mt-0">
            <ProgressReportPanel
              batches={batches}
              batchesLoaded={batchesLoaded}
              batchesError={batchesError}
              onRetryBatches={retryBatches}
              refreshKey={countsTick}
            />
          </TabsContent>
        )}

        {has("attendance:read") && (
          <TabsContent value="attendance" className="tab-fade mt-0 space-y-3.5">
            <ReportFilterCard
              ariaLabel="Attendance report selection"
              hint={
                attNotStarted
                  ? `Scheduled to start on ${formatDateOnly(attMin)}. Attendance opens from that date.`
                  : "Date range defaults to the batch schedule (Asia/Kolkata)."
              }
              tooltip="The table previews up to 10 selected dates; when more than 10 dates are selected, the latest 5 appear here while the Excel export includes every date in range."
              actionNote={
                batchesError ? (
                  <button
                    type="button"
                    className="font-medium text-[#8C4438] underline"
                    onClick={retryBatches}
                  >
                    Retry loading batches
                  </button>
                ) : undefined
              }
            >
              <div className="flex flex-1 flex-wrap items-end gap-3">
                <AcademicScopeFields
                  idPrefix="att"
                  batchesLoaded={batchesLoaded}
                  emptyInstitutionPlaceholder={
                    attAllBatches.length === 0 ? "No batches assigned" : "No eligible batches"
                  }
                  institutionValue={attInstitutionEff}
                  institutions={attInstitutions}
                  onInstitutionChange={(val) => {
                    setAttInstitutionId(val);
                    setAttCourseId("");
                    setAttBatchId("");
                    setAttFrom("");
                    setAttTo("");
                  }}
                  courseValue={attCourseEff}
                  courses={attCourses}
                  onCourseChange={(val) => {
                    setAttCourseId(val);
                    setAttBatchId("");
                    setAttFrom("");
                    setAttTo("");
                  }}
                  batchValue={attBatchEff}
                  batches={attScopedBatches}
                  onBatchChange={(val) => {
                    setAttBatchId(val);
                    setAttFrom("");
                    setAttTo("");
                  }}
                />

                <ReportFilterField
                  htmlFor="att-from"
                  label="From date"
                  className="w-full sm:w-[calc(50%-6px)] lg:w-[148px]"
                >
                  <DatePicker
                    id="att-from"
                    value={attFromEff}
                    onChange={handleFromDateChange}
                    min={attMin || undefined}
                    max={attToEff || attMax || undefined}
                    disabled={!attRangeReady}
                    placeholder="From date"
                  />
                </ReportFilterField>

                <ReportFilterField
                  htmlFor="att-to"
                  label="To date"
                  className="w-full sm:w-[calc(50%-6px)] lg:w-[148px]"
                >
                  <DatePicker
                    id="att-to"
                    value={attToEff}
                    onChange={handleToDateChange}
                    min={attFromEff || attMin || undefined}
                    max={attMax || undefined}
                    disabled={!attRangeReady}
                    placeholder="To date"
                  />
                </ReportFilterField>

                <DownloadReportButton
                  busy={downloading}
                  disabled={!attEnabled}
                  onClick={downloadAttendanceReport}
                />
              </div>
            </ReportFilterCard>

            <ReportKpiStrip
              loading={attEnabled && matrixLoading && !matrix}
              items={
                attEnabled && (matrix || matrixLoading)
                  ? [
                      {
                        label: "Total trainees",
                        value: matrix?.summary.trainees ?? 0,
                        icon: Users,
                        iconClass: "text-[#DE896A]",
                      },
                      {
                        label: "Total sessions",
                        value: matrix?.summary.sessions ?? 0,
                        icon: CalendarClock,
                        iconClass: "text-[#6366F1]",
                      },
                      {
                        label: "Attendance records",
                        value: matrix?.summary.attendanceRecords ?? 0,
                        icon: ClipboardList,
                        iconClass: "text-[#10B981]",
                      },
                    ]
                  : []
              }
            />

            <AttendanceMatrixTable
              matrix={attEnabled ? matrix : null}
              loading={matrixLoading}
              error={matrixError}
              onRetry={batchesError ? retryBatches : () => setMatrixTick((n) => n + 1)}
              onRefresh={() => setMatrixTick((n) => n + 1)}
              disabled={!attEnabled}
              isErrorState={Boolean(batchesError)}
              isNotStartedState={Boolean(attBatchEff && attNotStarted)}
              emptyTitle={
                batchesError
                  ? "Batches could not be loaded"
                  : !batchesLoaded
                  ? "Loading batches..."
                  : attEligible.length === 0
                  ? attAllBatches.length === 0
                    ? "No batches assigned"
                    : "No eligible batches available"
                  : !attBatchEff
                  ? "Select a batch"
                  : "Batch has not started yet"
              }
              emptyHint={
                batchesError
                  ? `${batchesError} Reload or retry loading batches.`
                  : !batchesLoaded
                  ? "Fetching your assigned batches."
                  : attEligible.length === 0
                  ? "Attendance reports appear once you are assigned to an eligible batch."
                  : !attBatchEff
                  ? "Choose an institution, course, and batch to view attendance."
                  : `Attendance reporting opens on ${formatDateOnly(attMin)}.`
              }
            />
          </TabsContent>
        )}

        {has("certificate:read") && (
          <TabsContent value="certificates" className="tab-fade mt-0">
            <CertificatesReportPanel
              batches={batches}
              batchesLoaded={batchesLoaded}
              batchesError={batchesError}
              onRetryBatches={retryBatches}
              refreshKey={countsTick}
            />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
