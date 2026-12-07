"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Download, FileText, FolderOpen, RefreshCw, SearchX, Users } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/layouts/PageHeader";
import { DataTable, type Column } from "@/components/data/DataTable";
import { StatusBadge } from "@/components/data/StatusBadge";
import { Button } from "@/components/ui/Button";
import { formatFileSize } from "@/components/ui/FileDropzone";
import { Input } from "@/components/ui/Input";
import { DropdownSelect } from "@/components/ui/Select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ReportKpiStrip } from "@/features/reports/ReportKpiStrip";
import { downloadAuthenticatedFile } from "@/features/workspace/api";
import { apiErrorMessage } from "@/lib/apiErrors";
import { onDataChanged } from "@/lib/dataEvents";
import { useUrlParams } from "@/lib/useUrlParams";
import {
  listProjectAssignments,
  listProjects,
  projectFileKindLabel,
  projectFilePath,
  projectTitle,
  type ProjectAssignment,
  type ProjectListSummary,
  type ProjectRecord,
} from "@/services/api/projectsApi";
import { AssignedProjectsPanel } from "./AssignedProjectsPanel";
import { ProjectMarksPanel } from "./ProjectMarksPanel";
import { ScopeFilters } from "./ScopeFilters";
import { ALL, useBatchScope } from "./useBatchScope";
import { formatSubmittedAt } from "./format";
import { DateTimeCell } from "./DateTimeCell";

/**
 * Trainer Projects. Three tabs: "Assigned projects" (what the trainer asked batches to build, with progress),
 * "Submissions" (documents trainees uploaded, with or without an assignment), and "Marks" (grades across graded projects).
 * The server scopes all three to the batches the trainer is currently assigned to; filters narrow that set before paging.
 */
export default function ProjectsPage() {
  return (
    <Suspense fallback={null}>
      <ProjectsTabs />
    </Suspense>
  );
}

function ProjectsTabs() {
  // The selected tab lives in the URL (?tab=submissions or ?tab=marks) so a refresh or Back keeps it.
  const url = useUrlParams();
  const rawTab = url.get("tab");
  const tab = rawTab === "submissions" || rawTab === "marks" ? rawTab : "assigned";
  const setTab = (next: string) =>
    url.set(
      next === "submissions" || next === "marks"
        ? { tab: next, institutionId: undefined, courseId: undefined, batchId: undefined, projectAssignmentId: undefined, status: undefined, q: undefined }
        : { tab: undefined, institutionId: undefined, courseId: undefined, batchId: undefined, projectAssignmentId: undefined, status: undefined, q: undefined }
    );
  return (
    <div className="min-w-0 space-y-4 pb-4">
      <PageHeader title="Projects" subtitle="Assign projects to your batches, review submissions and record marks." />
      <Tabs value={tab} onValueChange={setTab} className="space-y-4">
        <TabsList aria-label="Projects views">
          <TabsTrigger value="assigned">Assigned projects</TabsTrigger>
          <TabsTrigger value="submissions">Submissions</TabsTrigger>
          <TabsTrigger value="marks">Marks</TabsTrigger>
        </TabsList>
        <TabsContent value="assigned" className="mt-0">
          <AssignedProjectsPanel />
        </TabsContent>
        <TabsContent value="submissions" className="mt-0">
          <SubmissionsPanel />
        </TabsContent>
        <TabsContent value="marks" className="mt-0">
          <ProjectMarksPanel />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function SubmissionsPanel() {
  const router = useRouter();
  const scope = useBatchScope();
  const { state: batchesState, error: batchesError, institutions, effectiveInstitution, effectiveCourse, effectiveBatch } = scope;
  const [assignmentId, setAssignmentId] = useState(ALL);
  const [assignmentOptions, setAssignmentOptions] = useState<ProjectAssignment[]>([]);
  const [searchInput, setSearchInput] = useState("");
  const [term, setTerm] = useState("");
  const [size, setSize] = useState(10);
  // The page belongs to the filters it was chosen under, so changing one resets it in the same render (one request).
  const [pageState, setPageState] = useState({ key: "", page: 1 });
  const [tick, setTick] = useState(0);

  const [rows, setRows] = useState<ProjectRecord[]>([]);
  const [summary, setSummary] = useState<ProjectListSummary | null>(null);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, totalRecords: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [downloading, setDownloading] = useState<string | null>(null);
  const summaryFor = useRef("");

  useEffect(() => {
    const trimmed = searchInput.trim();
    const resolved = trimmed.length >= 2 ? trimmed : "";
    const id = window.setTimeout(() => setTerm(resolved), 350);
    return () => window.clearTimeout(id);
  }, [searchInput]);

  // Submissions made elsewhere (e.g. a notification refresh) are picked up on the next refetch.
  useEffect(() => onDataChanged(() => setTick((n) => n + 1), "/projects"), []);

  // Project filter: the trainer's assignments (the API scopes them; capped by the largest page it allows).
  useEffect(() => {
    const controller = new AbortController();
    listProjectAssignments({ page: 1, limit: 50 }, controller.signal)
      .then((result) => setAssignmentOptions(result.rows))
      .catch(() => undefined); // the filter simply stays empty; the table has its own error state
    return () => controller.abort();
  }, [tick]);
  const effectiveAssignment = assignmentOptions.some((a) => a.id === assignmentId) ? assignmentId : ALL;

  const scopeKey = [effectiveInstitution, effectiveCourse, effectiveBatch, effectiveAssignment, term].join("|");
  const filterKey = `${scopeKey}|${size}`;
  const page = pageState.key === filterKey ? pageState.page : 1;
  const setPage = (next: number) => setPageState({ key: filterKey, page: next });

  useEffect(() => {
    // Wait for the scope so the first request already carries the selected institution (no unscoped duplicate).
    if (batchesState === "loading") return;
    if (batchesState === "error") {
      setRows([]);
      setLoading(false);
      setError(batchesError);
      return;
    }
    const controller = new AbortController();
    // Totals depend only on the filters, so they are requested again only when those change (or on refresh).
    const wantSummary = summaryFor.current !== `${scopeKey}#${tick}`;
    setLoading(true);
    setError("");
    listProjects(
      { institutionId: effectiveInstitution, courseId: effectiveCourse, batchId: effectiveBatch, assignmentId: effectiveAssignment, search: term, page, limit: size, includeSummary: wantSummary },
      controller.signal
    )
      .then((result) => {
        if (controller.signal.aborted) return;
        setRows(result.rows);
        setPagination(result.pagination);
        if (result.summary) {
          setSummary(result.summary);
          summaryFor.current = `${scopeKey}#${tick}`;
        }
      })
      .catch((cause) => {
        if (!controller.signal.aborted) setError(apiErrorMessage(cause, "Projects could not be loaded."));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [batchesState, batchesError, effectiveInstitution, effectiveCourse, effectiveBatch, effectiveAssignment, term, page, size, tick, scopeKey]);

  const download = async (p: ProjectRecord) => {
    if (downloading) return;
    setDownloading(p.id);
    try {
      await downloadAuthenticatedFile(projectFilePath(p.id, true), p.fileName);
    } catch (cause) {
      toast.error(apiErrorMessage(cause, "The document could not be downloaded."));
    } finally {
      setDownloading(null);
    }
  };

  const hasFilters = Boolean(effectiveCourse || effectiveBatch || effectiveAssignment || term || (institutions.length > 1 && effectiveInstitution));
  const clearFilters = () => {
    scope.clear();
    setAssignmentId(ALL);
    setSearchInput("");
    setTerm("");
  };
  const scopeReady = batchesState === "ready";
  const assignmentHref = (id: string) => `/trainer/projects/assignments/${encodeURIComponent(id)}`;
  const detailHref = (p: ProjectRecord) => `/trainer/projects/${encodeURIComponent(p.id)}`;

  const columns: Column<ProjectRecord>[] = [
    {
      key: "fileName",
      header: "Submission",
      minWidth: 220,
      flex: 2,
      tooltipValue: (r) => r.fileName,
      cell: (r) => {
        const metaParts = [projectFileKindLabel(r)];
        if (Number.isFinite(Number(r.sizeBytes)) && Number(r.sizeBytes) > 0) {
          metaParts.push(formatFileSize(Number(r.sizeBytes)));
        }
        return (
          <Link href={detailHref(r)} className="group flex min-w-0 items-center gap-2.5">
            <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[7px] bg-[#FDF3F0] text-[#DE896A]">
              <FolderOpen className="h-4 w-4 stroke-[1.75]" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[13.5px] font-medium text-[#142B49] group-hover:text-[#8C4438]">{r.fileName}</span>
              <span className="mt-0.5 flex items-center gap-1 truncate text-[12px] tabular-nums text-[#64748B]">
                <FileText className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>{metaParts.join(" · ")}</span>
              </span>
            </span>
          </Link>
        );
      },
    },
    {
      key: "assignmentTitle",
      header: "Project",
      minWidth: 170,
      flex: 1.2,
      tooltipValue: (r) => r.assignmentTitle ?? undefined,
      cell: (r) =>
        r.assignmentTitle || r.assignmentId ? (
          <div className="flex min-w-0 items-center gap-1.5">
            {r.assignmentId ? (
              <Link href={assignmentHref(r.assignmentId)} onClick={(event) => event.stopPropagation()} className="min-w-0 truncate text-[13px] font-medium text-[#142B49] hover:text-[#8C4438]">
                {r.assignmentTitle || "Assigned project"}
              </Link>
            ) : (
              <span className="min-w-0 truncate text-[13px] font-medium text-[#142B49]">{r.assignmentTitle}</span>
            )}
            {r.isLate && <StatusBadge status="LATE" />}
          </div>
        ) : (
          <Tooltip>
            <TooltipTrigger asChild>
              <span tabIndex={0} className="inline-block cursor-default rounded-[4px] px-0.5 text-[13px] text-[#64748B]">
                —
              </span>
            </TooltipTrigger>
            <TooltipContent className="border border-[#E5E7EB] bg-white text-[#64748B] shadow-sm">
              Not linked to an assigned project
            </TooltipContent>
          </Tooltip>
        ),
    },
    {
      key: "traineeName",
      header: "Trainee",
      minWidth: 155,
      flex: 1.2,
      tooltipValue: (r) => [r.traineeName, r.registrationNumber].filter(Boolean).join(" · "),
      cell: (r) => (
        <div className="min-w-0 leading-tight">
          <p className="truncate text-[13px] font-medium text-[#142B49]">{r.traineeName || "—"}</p>
          {r.registrationNumber && <p className="mt-[3px] truncate text-[12px] tabular-nums text-[#64748B]">{r.registrationNumber}</p>}
        </div>
      ),
    },
    {
      key: "institutionName",
      header: "Institution",
      minWidth: 165,
      flex: 1.25,
      tooltipValue: (r) => r.institutionName,
      cell: (r) => <span className="block truncate text-[13px] text-[#142B49]">{r.institutionName}</span>,
    },
    {
      key: "courseName",
      header: "Course & batch",
      minWidth: 170,
      flex: 1.35,
      tooltipValue: (r) => [r.courseName, r.batchName].filter(Boolean).join(" · "),
      cell: (r) => (
        <div className="min-w-0 leading-tight">
          <p className="truncate text-[13px] font-medium text-[#142B49]">{r.courseName || "—"}</p>
          {r.batchName && <p className="mt-[3px] truncate text-[12px] text-[#64748B]">{r.batchName}</p>}
        </div>
      ),
    },
    {
      key: "createdAt",
      header: "Submitted on",
      minWidth: 124,
      flex: 0.9,
      tooltipValue: (r) => formatSubmittedAt(r.createdAt),
      cell: (r) => <DateTimeCell value={r.createdAt} />,
    },
  ];

  const toolbar = (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2 sm:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,1fr)_auto] lg:flex lg:items-center lg:gap-2.5">
      <div className="col-span-3 min-w-0 sm:col-span-4 lg:w-[215px] lg:shrink-0 xl:w-[260px]">
        <label htmlFor="prj-search" className="sr-only">
          Search projects
        </label>
        <Input
          id="prj-search"
          type="search"
          placeholder="Search trainee, reg. no. or file"
          className="h-9 rounded-[6px] text-[13px]"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
        />
      </div>

      <ScopeFilters scope={scope} />

      <div className="col-span-3 min-w-0 sm:col-span-2 lg:flex-[1.1]">
        <DropdownSelect
          aria-label="Project filter"
          className="h-9 rounded-[6px] text-[13px]"
          value={effectiveAssignment}
          onValueChange={setAssignmentId}
          placeholder="All projects"
          options={[{ value: ALL, label: "All projects" }, ...assignmentOptions.map((a) => ({ value: a.id, label: a.title }))]}
        />
      </div>

      <div className="justify-self-end lg:shrink-0">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-9 w-9 shrink-0 rounded-[6px]"
              onClick={() => setTick((n) => n + 1)}
              disabled={loading}
              aria-label="Refresh projects"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin text-[#DE896A] motion-reduce:animate-none" : ""}`} aria-hidden="true" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Refresh projects</TooltipContent>
        </Tooltip>
      </div>
    </div>
  );

  return (
    <div className="min-w-0 space-y-4">
      <ReportKpiStrip
        className="sm:gap-4"
        loading={loading && !summary}
        items={[
          { label: "Total submissions", value: summary?.total ?? 0, icon: FolderOpen, iconClass: "text-[#DE896A]" },
          { label: "Trainees submitted", value: summary?.trainees ?? 0, icon: Users, iconClass: "text-[#3B82F6]" },
        ]}
      />

      <DataTable<ProjectRecord>
        caption="Project submissions"
        columns={columns}
        rows={rows}
        rowKey={(r) => r.id}
        rowHeight={56}
        toolbar={toolbar}
        // A row opens the submission (View); Ctrl/Cmd+click opens it in a new tab.
        onRowClick={(r, event) => {
          if (event && (event.ctrlKey || event.metaKey)) window.open(detailHref(r), "_blank", "noopener");
          else router.push(detailHref(r));
        }}
        loading={(loading || batchesState === "loading") && rows.length === 0}
        error={error}
        onRetry={() => (batchesState === "error" ? scope.retry() : setTick((n) => n + 1))}
        emptyTitle={hasFilters ? "No matching projects" : scopeReady && institutions.length === 0 ? "No batches assigned" : "No submissions yet"}
        emptyHint={
          hasFilters
            ? "Try adjusting your search or clearing the filters."
            : scopeReady && institutions.length === 0
              ? "You are not assigned to any batch yet. Ask your administrator to assign you."
              : "Projects submitted by your trainees will appear here."
        }
        emptyIcon={hasFilters ? SearchX : FolderOpen}
        emptyAction={
          hasFilters ? (
            <Button type="button" variant="outline" size="sm" onClick={clearFilters}>
              Clear filters
            </Button>
          ) : undefined
        }
        actionsWidth={132}
        actionsMinWidth={118}
        actionsHeaderClass="[&_.ag-header-cell-label]:justify-end"
        actions={(r) => (
          <div className="flex items-center justify-end gap-1">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 rounded-[6px] text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#142B49]"
                  aria-label={`Download ${r.fileName}`}
                  disabled={downloading === r.id}
                  onClick={(event) => {
                    event.stopPropagation();
                    void download(r);
                  }}
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Download {projectFileKindLabel(r)}</TooltipContent>
            </Tooltip>
            <Button asChild variant="ghost" size="sm" className="group h-[30px] rounded-[6px] px-2.5 text-[12.5px] font-medium text-[#8C4438] hover:bg-[#FDF3F0]">
              <Link href={detailHref(r)} aria-label={`View ${projectTitle(r)}`} onClick={(event) => event.stopPropagation()}>
                <span>View</span>
                <ArrowRight className="ml-1 h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        )}
        page={pagination.page}
        totalPages={pagination.totalPages}
        totalRecords={pagination.totalRecords}
        onPage={setPage}
        pageSize={size}
        onPageSize={setSize}
      />
    </div>
  );
}
