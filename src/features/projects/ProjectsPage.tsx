"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Download, FileText, FolderOpen, MapPin, RefreshCw, SearchX, Users } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/layouts/PageHeader";
import { DataTable, type Column } from "@/components/data/DataTable";
import { Button } from "@/components/ui/Button";
import { formatFileSize } from "@/components/ui/FileDropzone";
import { Input } from "@/components/ui/Input";
import { DropdownSelect } from "@/components/ui/Select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ReportKpiStrip } from "@/features/reports/ReportKpiStrip";
import { downloadAuthenticatedFile, listAll } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { apiErrorMessage } from "@/lib/apiErrors";
import { onDataChanged } from "@/lib/dataEvents";
import {
  listProjects,
  projectFileKindLabel,
  projectFilePath,
  projectTitle,
  type ProjectListSummary,
  type ProjectRecord,
} from "@/services/api/projectsApi";
import { formatSubmittedAt } from "./format";

const ALL = "";

/**
 * Trainer Projects: documents submitted by trainees of the trainer's batches. The server scopes GET /projects to the
 * batches the trainer is currently assigned to (across every institution); the filters here only narrow that set,
 * before paging. Read-only: there is no grading, approval or editing for trainers.
 */
export default function ProjectsPage() {
  const [batches, setBatches] = useState<Row[]>([]);
  const [batchesState, setBatchesState] = useState<"loading" | "error" | "ready">("loading");
  const [batchesError, setBatchesError] = useState("");
  const [batchesTick, setBatchesTick] = useState(0);

  const [institutionId, setInstitutionId] = useState(ALL);
  const [courseId, setCourseId] = useState(ALL);
  const [batchId, setBatchId] = useState(ALL);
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

  // Authorised batches (shared 60 s cache with the other trainer pages) drive Institution -> Course -> Batch.
  useEffect(() => {
    let cancelled = false;
    setBatchesState("loading");
    listAll("/batches")
      .then((list) => {
        if (cancelled) return;
        setBatches(list);
        setBatchesState("ready");
      })
      .catch((cause) => {
        if (cancelled) return;
        setBatches([]);
        setBatchesError(apiErrorMessage(cause, "Your assigned batches could not be loaded."));
        setBatchesState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [batchesTick]);

  useEffect(() => {
    const trimmed = searchInput.trim();
    const resolved = trimmed.length >= 2 ? trimmed : "";
    const id = window.setTimeout(() => setTerm(resolved), 350);
    return () => window.clearTimeout(id);
  }, [searchInput]);

  // Submissions made elsewhere (e.g. a notification refresh) are picked up on the next refetch.
  useEffect(() => onDataChanged(() => setTick((n) => n + 1), "/projects"), []);

  // Every assigned batch counts, ended and completed ones included: their submissions are still the trainer's to review.
  const institutions = useMemo(
    () =>
      Array.from(new Map(batches.map((b) => [String(b.institutionId ?? ""), String(b.institutionName ?? "Institution")])))
        .map(([id, name]) => ({ id, name }))
        .filter((i) => i.id)
        .sort((x, y) => x.name.localeCompare(y.name)),
    [batches]
  );
  // A lone institution is selected for the trainer; with several, "All institutions" spans every authorised one.
  const effectiveInstitution = institutions.length === 1 ? institutions[0].id : institutions.some((i) => i.id === institutionId) ? institutionId : ALL;

  const inInstitution = useMemo(
    () => (effectiveInstitution ? batches.filter((b) => String(b.institutionId) === effectiveInstitution) : batches),
    [batches, effectiveInstitution]
  );
  const courses = useMemo(
    () =>
      Array.from(new Map(inInstitution.map((b) => [String(b.courseId ?? ""), String(b.courseName ?? "Course")])))
        .map(([id, name]) => ({ id, name }))
        .filter((c) => c.id)
        .sort((x, y) => x.name.localeCompare(y.name)),
    [inInstitution]
  );
  const effectiveCourse = courses.some((c) => c.id === courseId) ? courseId : ALL;
  const scopedBatches = useMemo(
    () =>
      inInstitution
        .filter((b) => !effectiveCourse || String(b.courseId) === effectiveCourse)
        .map((b) => ({
          value: String(b.id),
          label: String(b.name ?? b.batchName ?? "Batch"),
          inst: String(b.institutionName ?? ""),
        }))
        .sort((x, y) => x.label.localeCompare(y.label)),
    [inInstitution, effectiveCourse]
  );
  const effectiveBatch = scopedBatches.some((b) => b.value === batchId) ? batchId : ALL;

  const scopeKey = [effectiveInstitution, effectiveCourse, effectiveBatch, term].join("|");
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
      { institutionId: effectiveInstitution, courseId: effectiveCourse, batchId: effectiveBatch, search: term, page, limit: size, includeSummary: wantSummary },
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
  }, [batchesState, batchesError, effectiveInstitution, effectiveCourse, effectiveBatch, term, page, size, tick, scopeKey]);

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

  const hasFilters = Boolean(effectiveCourse || effectiveBatch || term || (institutions.length > 1 && effectiveInstitution));
  const clearFilters = () => {
    setInstitutionId(ALL);
    setCourseId(ALL);
    setBatchId(ALL);
    setSearchInput("");
    setTerm("");
  };
  const scopeReady = batchesState === "ready";
  const detailHref = (p: ProjectRecord) => `/trainer/projects/${encodeURIComponent(p.id)}`;

  const columns: Column<ProjectRecord>[] = [
    {
      key: "fileName",
      header: "Project",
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
              <span className="block truncate text-[13.5px] font-medium text-[#142B49] group-hover:text-[#8C4438]">{projectTitle(r)}</span>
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
      minWidth: 150,
      flex: 1,
      tooltipValue: (r) => formatSubmittedAt(r.createdAt),
      cell: (r) => <span className="whitespace-nowrap text-[13px] tabular-nums text-[#64748B]">{formatSubmittedAt(r.createdAt)}</span>,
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

      <div className="col-span-3 min-w-0 sm:col-span-1 lg:flex-[1.15]">
        {institutions.length === 1 ? (
          <div
            aria-label="Institution"
            title={institutions[0].name}
            className="flex h-9 w-full items-center gap-2 rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-[13px] text-[#142B49]"
          >
            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#64748B]" aria-hidden="true" />
            <span className="min-w-0 truncate font-medium">{institutions[0].name}</span>
          </div>
        ) : institutions.length > 1 ? (
          <div title={institutions.find((i) => i.id === effectiveInstitution)?.name ?? "All institutions"}>
            <DropdownSelect
              aria-label="Institution filter"
              className="h-9 rounded-[6px] text-[13px]"
              value={effectiveInstitution}
              onValueChange={(v) => {
                setInstitutionId(v);
                setCourseId(ALL);
                setBatchId(ALL);
              }}
              placeholder="All institutions"
              options={[{ value: ALL, label: "All institutions" }, ...institutions.map((i) => ({ value: i.id, label: i.name }))]}
            />
          </div>
        ) : (
          <div aria-label="Institution" className="flex h-9 w-full items-center rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-[13px] text-[#64748B]">
            <span className="truncate">
              {batchesState === "loading" ? "Loading institutions…" : batchesState === "error" ? "Unable to load" : "No institutions assigned"}
            </span>
          </div>
        )}
      </div>

      <div className="col-span-1 min-w-0 lg:flex-[0.9]">
        <DropdownSelect
          aria-label="Course filter"
          className="h-9 rounded-[6px] text-[13px]"
          value={effectiveCourse}
          onValueChange={(v) => {
            setCourseId(v);
            setBatchId(ALL);
          }}
          placeholder="All courses"
          options={[{ value: ALL, label: "All courses" }, ...courses.map((c) => ({ value: c.id, label: c.name }))]}
        />
      </div>

      <div className="col-span-1 min-w-0 lg:flex-[0.95]">
        <DropdownSelect
          aria-label="Batch filter"
          className="h-9 rounded-[6px] text-[13px]"
          value={effectiveBatch}
          onValueChange={setBatchId}
          placeholder="All batches"
          options={[
            { value: ALL, label: "All batches" },
            ...scopedBatches.map((b) => ({ value: b.value, label: effectiveInstitution || !b.inst ? b.label : `${b.label} · ${b.inst}` })),
          ]}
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
    <div className="min-w-0 space-y-4 pb-4">
      <PageHeader title="Projects" subtitle="Review projects submitted by trainees across your assigned batches." />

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
        loading={(loading || batchesState === "loading") && rows.length === 0}
        error={error}
        onRetry={() => (batchesState === "error" ? setBatchesTick((n) => n + 1) : setTick((n) => n + 1))}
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
