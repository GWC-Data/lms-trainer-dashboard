"use client";
import { ResponsiveFilters } from "@/components/data/ResponsiveFilters";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  ClipboardList,
  Ellipsis,
  FileCheck2,
  FileEdit,
  FileText,
  ListChecks,
  Eye,
  Pencil,
  PencilLine,
  Plus,
  RefreshCw,
  SearchX,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/Dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/Input";
import { DropdownSelect } from "@/components/ui/Select";
import { Skeleton } from "@/components/ui/Skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { PageHeader } from "@/components/layouts/PageHeader";
import { DataTable, type Column } from "@/components/data/DataTable";
import { StatusBadge } from "@/components/data/StatusBadge";
import { useListQuery } from "@/hooks/useListQuery";
import { useAppSelector } from "@/store/hooks";
import { listAll, mutate, type Envelope } from "@/features/workspace/api";
import ResourceWorkspace from "@/features/workspace/ResourceWorkspace";
import SubmissionReview from "@/features/workspace/SubmissionReview";
import reviewStyles from "@/features/workspace/SubmissionReview.module.css";
import assessmentsStyles from "./Assessments.module.css";
import type { Row } from "@/features/workspace/resources";
import { formatDateOnly } from "@/lib/dateOnly";
import { apiErrorMessage, parseApiError } from "@/lib/apiErrors";
import { onDataChanged } from "@/lib/dataEvents";
import { deduplicatedGet } from "@/services/api/apiClient";
import AssessmentForm, { type AssessmentKind } from "./AssessmentForm";

const COPY = {
  QUIZ: {
    title: "Quizzes",
    noun: "quiz",
    subtitle: "Manage and publish quizzes for your batches.",
    empty: "No quizzes yet",
    hint: "Create a quiz for one of your batches, add its questions, then publish it so trainees can attempt it.",
  },
  ASSIGNMENT: {
    title: "Assignments",
    noun: "assignment",
    subtitle: "Create, manage and evaluate assignments.",
    empty: "Create your first assignment",
    hint: "Give your trainees an opportunity to apply what they've learned.",
  },
} as const;

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "PUBLISHED", label: "Published" },
  { value: "DRAFT", label: "Draft" },
  { value: "CLOSED", label: "Closed" },
];

interface SummaryCounts {
  total: number;
  published: number;
  draft: number;
}

const num = (value: unknown) => Number(value ?? 0);

const personName = (row: Row) =>
  [row.firstName, row.lastName].filter(Boolean).join(" ") ||
  String(row.traineeName ?? row.email ?? "Trainee");

/** Compact availability label for table display. */
const windowText = (row: Row, kind: AssessmentKind) => {
  const from = formatDateOnly(row.scheduledStart);
  const to = formatDateOnly(row.scheduledEnd);
  if (from && to) return `${from} – ${to}`;
  if (from) return `From ${from}`;
  if (to) return kind === "ASSIGNMENT" ? `Due ${to}` : `Until ${to}`;
  return "Always open";
};

/** Descriptive availability text shown in hover tooltips. */
const windowTooltip = (row: Row, kind: AssessmentKind) => {
  const from = formatDateOnly(row.scheduledStart);
  const to = formatDateOnly(row.scheduledEnd);
  if (from && to) {
    return kind === "ASSIGNMENT" ? `Available ${from} · Due ${to}` : `Available from ${from} to ${to}`;
  }
  if (from) return `Available from ${from}`;
  if (to) return kind === "ASSIGNMENT" ? `Due ${to}` : `Available until ${to}`;
  return "Always open once published";
};

export default function AssessmentsPage({
  kind,
  embedded = false,
  onViewSubmissions,
}: {
  kind: AssessmentKind;
  /** The page header (title, Create button) is rendered by the parent, which also provides the tabs. */
  embedded?: boolean;
  /** Quizzes: a row click or "View submissions" hands the quiz to the parent's Submissions tab instead of an inline panel. */
  onViewSubmissions?: (row: Row) => void;
}) {
  const copy = COPY[kind];
  const router = useRouter();
  const isQuiz = kind === "QUIZ";
  const isAssignment = kind === "ASSIGNMENT";
  const authUser = useAppSelector((state) => state.auth.user);
  const currentUserId = String(authUser?.id ?? "");
  const permissions = authUser?.permissions ?? [];
  const canRead = permissions.includes("assessment:read");
  const canReadCourses = permissions.includes("course:read");
  const canReadBatches = permissions.includes("batch:read");
  const canCreate = permissions.includes("assessment:create");
  const canUpdate = permissions.includes("assessment:update");
  const canDelete = permissions.includes("assessment:delete");
  const canEvaluate = permissions.includes("assessment:evaluate");

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [institutionPick, setInstitutionPick] = useState("");
  const [coursePick, setCoursePick] = useState("");
  const [batchPick, setBatchPick] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [batches, setBatches] = useState<Row[]>([]);
  // Filters are derived from the batches, so the list must wait until they are known (see `list` below).
  const [batchesSettled, setBatchesSettled] = useState(false);
  const [counts, setCounts] = useState<SummaryCounts | null>(null);
  const [countsLoading, setCountsLoading] = useState(true);
  const [countsFailed, setCountsFailed] = useState(false);
  const [countsTick, setCountsTick] = useState(0);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Row | null>(null);
  const [questionsFor, setQuestionsFor] = useState<Row | null>(null);
  const [submissionsFor, setSubmissionsFor] = useState<Row | null>(null);
  const [submissionsPage, setSubmissionsPage] = useState(1);
  const [submissionsPageSize, setSubmissionsPageSize] = useState(10);
  // Quiz rows toggle the Submissions panel: the same row again hides it.
  const toggleSubmissions = (row: Row) => {
    if (onViewSubmissions) return onViewSubmissions(row);
    if (submissionsFor && String(submissionsFor.id) === String(row.id)) setSubmissionsFor(null);
    else openSubmissions(row);
  };
  const openQuiz = (row: Row, event?: MouseEvent | KeyboardEvent) => {
    const href = `/trainer/quizzes/${encodeURIComponent(String(row.id))}`;
    if (event && (event.ctrlKey || event.metaKey)) window.open(href, "_blank", "noopener");
    else router.push(href);
  };
  const viewAttempt = (sub: Row, event?: MouseEvent | KeyboardEvent) => {
    if (sub.status === "IN_PROGRESS") return;
    if (isQuiz) {
      // Quiz attempts open the dedicated attempt review page (question, chosen answer, correct answer, score).
      const href = `/trainer/quizzes/submissions/${encodeURIComponent(String(sub.id))}`;
      if (event && (event.ctrlKey || event.metaKey)) window.open(href, "_blank", "noopener");
      else router.push(href);
    } else setReviewing(sub);
  };
  const openSubmissions = (row: Row) => {
    if (onViewSubmissions) return onViewSubmissions(row);
    setQuestionsFor(null);
    setSubmissionsPage(1);
    setSubmissionsFor(row);
  };
  const [reviewing, setReviewing] = useState<Row | null>(null);
  const [publishTarget, setPublishTarget] = useState<Row | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Row | null>(null);
  const [busyId, setBusyId] = useState("");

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
    if (!canRead || !canReadBatches) return;
    let cancelled = false;
    listAll("/batches")
      .then((rows) => {
        if (!cancelled) setBatches(rows);
      })
      .catch(() => {
        if (!cancelled) setBatches([]);
      })
      .finally(() => {
        if (!cancelled) setBatchesSettled(true);
      });
    return () => {
      cancelled = true;
    };
  }, [canRead, canReadBatches]);

  useEffect(() => onDataChanged(() => setCountsTick((n) => n + 1), "/assessments"), []);


  // Institution -> Course -> Batch, derived from the signed-in trainer's own authorised batches (GET /batches is
  // scoped to their assignments and loaded in full), so nothing unauthorised is offered and stale picks fall away.
  const institutions = useMemo(
    () =>
      Array.from(
        batches.reduce((map, b) => {
          const id = String(b.institutionId ?? "");
          if (id) map.set(id, String(b.institutionName ?? "Institution"));
          return map;
        }, new Map<string, string>())
      )
        .map(([id, name]) => ({ id, name }))
        .sort((x, y) => x.name.localeCompare(y.name)),
    [batches]
  );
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
      // One aggregate request: the list endpoint returns collection-wide counts in `meta.summary` on request.
      const res = await deduplicatedGet<Envelope<Row[]>>("/assessments", {
        params: { assessmentType: kind, includeSummary: "true", page: 1, limit: 1, institutionId: institutionFilter || undefined },
      });
      const summary = (res?.meta?.summary ?? {}) as Partial<SummaryCounts>;
      if (typeof summary.total !== "number" || typeof summary.published !== "number" || typeof summary.draft !== "number") {
        setCountsFailed(true);
        setCounts(null);
      } else {
        setCounts({ total: summary.total, published: summary.published, draft: summary.draft });
      }
    } catch {
      setCountsFailed(true);
      setCounts(null);
    } finally {
      setCountsLoading(false);
    }
  }, [canRead, kind, institutionFilter]);

  useEffect(() => {
    if (canReadBatches && !batchesSettled) return; // wait for the institution list so the first request is already scoped
    void loadCounts();
  }, [loadCounts, countsTick, canReadBatches, batchesSettled]);

  const institutionBatches = useMemo(
    () => (institutionFilter ? batches.filter((b) => String(b.institutionId ?? "") === institutionFilter) : batches),
    [batches, institutionFilter]
  );
  const courseOptions = useMemo(
    () =>
      Array.from(
        institutionBatches.reduce((map, b) => {
          const id = String(b.courseId ?? "");
          if (id) map.set(id, String(b.courseName ?? "Course"));
          return map;
        }, new Map<string, string>())
      )
        .map(([id, name]) => ({ id, name }))
        .sort((x, y) => x.name.localeCompare(y.name)),
    [institutionBatches]
  );
  const courseFilter = courseOptions.some((c) => c.id === coursePick) ? coursePick : "";
  const batchOptions = useMemo(
    () =>
      institutionBatches
        .filter((b) => !courseFilter || String(b.courseId ?? "") === courseFilter)
        .sort((x, y) => String(x.name).localeCompare(String(y.name))),
    [institutionBatches, courseFilter]
  );
  const batchFilter = batchOptions.some((b) => String(b.id) === batchPick) ? batchPick : "";

  const list = useListQuery(
    "/assessments",
    {
      assessmentType: kind,
      search: term || undefined,
      institutionId: institutionFilter || undefined,
      courseId: courseFilter || undefined,
      batchId: batchFilter || undefined,
      assessmentStatus: statusFilter || undefined,
    },
    page,
    pageSize,
    canRead && (!canReadBatches || batchesSettled)
  );

  const submissionsPath = submissionsFor
    ? `/assessments/${encodeURIComponent(String(submissionsFor.id))}/submissions`
    : "/assessments";
  const submissionsList = useListQuery(
    submissionsPath,
    {},
    submissionsPage,
    submissionsPageSize,
    canRead && Boolean(submissionsFor)
  );

  // Opening the submissions list from the Submissions count or the menu brings it into view below the table.
  useEffect(() => {
    if (submissionsFor) document.getElementById("submissions-section")?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [submissionsFor]);

  const hasFilters = Boolean(term || institutionPick || courseFilter || batchFilter || statusFilter);

  // Filters are applied by the server before pagination; whenever one changes, go back to the first page.
  const filterKey = `${institutionFilter}|${courseFilter}|${batchFilter}|${statusFilter}`;
  useEffect(() => {
    setPage(1);
  }, [filterKey]);

  const clearFilters = () => {
    setSearch("");
    setTerm("");
    setInstitutionPick("");
    setCoursePick("");
    setBatchPick("");
    setStatusFilter("");
    setPage(1);
  };

  const handleRefresh = () => {
    list.reload();
    setCountsTick((n) => n + 1);
  };

  const confirmPublish = async () => {
    if (!publishTarget) return;
    const targetId = String(publishTarget.id);
    setBusyId(targetId);
    try {
      await mutate("put", `/assessments/${encodeURIComponent(targetId)}`, { status: "PUBLISHED" });
      // The open question paper holds a copy of the row: flip it so it turns read-only without a refresh.
      setQuestionsFor((current) => (current && String(current.id) === targetId ? { ...current, status: "PUBLISHED" } : current));
      list.reload();
      toast.success(`${copy.title.slice(0, -1)} published.`);
      setPublishTarget(null);
    } catch (cause) {
      toast.error(parseApiError(cause, "Unable to publish.").message);
    } finally {
      setBusyId("");
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const targetId = String(deleteTarget.id);
    setBusyId(targetId);
    try {
      await mutate("delete", `/assessments/${encodeURIComponent(targetId)}`);
      if (questionsFor && String(questionsFor.id) === targetId) setQuestionsFor(null);
      if (submissionsFor && String(submissionsFor.id) === targetId) setSubmissionsFor(null);
      list.reload();
      toast.success(`${copy.noun === "quiz" ? "Quiz" : "Assignment"} deleted.`);
      setDeleteTarget(null);
    } catch (cause) {
      toast.error(apiErrorMessage(cause, `Unable to delete ${copy.noun}.`));
    } finally {
      setBusyId("");
    }
  };

  if (!canRead) {
    return (
      <div role="alert" className="rounded-[8px] border border-[#E5E7EB] bg-white p-6 text-sm text-[#102747]">
        Your account does not have access to {copy.title.toLowerCase()}.
      </div>
    );
  }

  const columns: Column[] = [
    {
      key: "title",
      header: "Title",
      minWidth: isAssignment ? 205 : 190,
      flex: isAssignment ? 1.8 : 1.6,
      tooltipValue: (row) => {
        const title = String(row.title ?? "");
        const course = String(row.courseName ?? "");
        return course ? `${title} — ${course}` : title;
      },
      cell: (row) => (
        <div className="flex min-w-0 w-full items-center gap-2.5">
          {isAssignment && (
            <PencilLine className="h-[18px] w-[18px] shrink-0 text-[#DE896A]" aria-hidden="true" />
          )}
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-[13px] font-medium text-[#102747]">
              {String(row.title ?? "")}
            </p>
            <p className="mt-0.5 truncate text-[12px] font-normal text-[#64748B]">
              {String(row.courseName ?? "")}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "batchName",
      header: "Batch",
      minWidth: isAssignment ? 115 : 150,
      flex: isAssignment ? 1.0 : 1.3,
      tooltipValue: (row) => String(row.batchName ?? "—"),
      cell: (row) => (
        <span
          className={`truncate font-normal text-[#102747] text-[13px]`}
        >
          {String(row.batchName ?? "—")}
        </span>
      ),
    },
    {
      key: "window",
      header: "Availability",
      minWidth: isAssignment ? 115 : 175,
      flex: isAssignment ? 0.9 : 1.1,
      tooltipValue: (row) => windowTooltip(row, kind),
      cell: (row) => (
        <span
          className="truncate whitespace-nowrap text-[12px] font-normal text-[#64748B]"
        >
          {windowText(row, kind)}
        </span>
      ),
    },
    {
      key: "questions",
      header: "Questions",
      align: "center",
      headerClass: "[&_.ag-header-cell-label]:justify-center",
      minWidth: isAssignment ? 92 : 84,
      maxWidth: isAssignment ? 108 : 100,
      flex: 0.55,
      cell: (row) => (
        <span className="text-[13px] tabular-nums">
          {num(row.questionCount)}
        </span>
      ),
    },
    {
      key: "marks",
      header: "Total marks",
      align: "center",
      headerClass: "[&_.ag-header-cell-label]:justify-center",
      minWidth: isAssignment ? 102 : 92,
      maxWidth: isAssignment ? 118 : 108,
      flex: 0.6,
      cell: (row) => (
        <span className="text-[13px] tabular-nums">
          {num(row.totalMarks)}
        </span>
      ),
    },
    {
      key: "submissions",
      header: "Submissions",
      align: "center",
      headerClass: "[&_.ag-header-cell-label]:justify-center",
      minWidth: isAssignment ? 106 : 98,
      maxWidth: isAssignment ? 122 : 114,
      flex: 0.65,
      cell: (row) => (
        <span className="text-[13px] tabular-nums">
          {num(row.submissionCount)}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      minWidth: isAssignment ? 96 : 90,
      maxWidth: isAssignment ? 115 : 108,
      flex: 0.6,
      cell: (row) => (
        <StatusBadge
          status={row.status}
          className="inline-flex h-[22px] items-center self-center text-[12px] leading-[18px]"
        />
      ),
    },
  ];

  const filterControls = (
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center xl:flex-nowrap">
      <div className="w-full min-w-0 sm:w-auto sm:min-w-[220px] sm:flex-1">
        <label htmlFor="assess-search" className="sr-only">
          Search {copy.title.toLowerCase()}
        </label>
        <Input
          id="assess-search"
          type="search"
          placeholder={`Search ${copy.title.toLowerCase()}...`}
          className="h-11 text-[13px]"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>

      <ResponsiveFilters
        activeCount={[institutionPick, courseFilter, batchFilter, statusFilter].filter(Boolean).length}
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
                aria-label={`Refresh ${copy.title.toLowerCase()}`}
              >
                <RefreshCw
                  className={`h-4 w-4 ${list.loading ? "animate-spin motion-reduce:animate-none text-[#DE896A]" : ""}`}
                  aria-hidden="true"
                />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Refresh {copy.title.toLowerCase()}</TooltipContent>
          </Tooltip>
        }
      >
        {institutions.length > 0 && (
          <div className="w-full sm:w-[220px] sm:shrink-0 xl:shrink xl:min-w-[150px]" title={institutions.find((i) => i.id === institutionFilter)?.name}>
            <DropdownSelect
              className="h-11 text-[13px]"
              aria-label="Institution filter"
              value={institutionFilter}
              onValueChange={(val) => {
                setInstitutionPick(val);
                setCoursePick("");
                setBatchPick("");
              }}
              placeholder="All institutions"
              options={[
                ...(institutions.length > 1 ? [{ value: "", label: "All institutions" }] : []),
                ...institutions.map((i) => ({ value: i.id, label: i.name })),
              ]}
            />
          </div>
        )}

        {courseOptions.length > 0 && (
          <div className="w-full sm:w-[170px] sm:shrink-0 xl:shrink xl:min-w-[130px]" title={courseOptions.find((c) => c.id === courseFilter)?.name}>
            <DropdownSelect
              className="h-11 text-[13px]"
              aria-label="Course filter"
              value={courseFilter}
              onValueChange={(val) => {
                setCoursePick(val);
                setBatchPick("");
              }}
              placeholder="All courses"
              options={[{ value: "", label: "All courses" }, ...courseOptions.map((c) => ({ value: c.id, label: c.name }))]}
            />
          </div>
        )}

        {batchOptions.length > 0 && (
          <div
            className="w-full sm:w-[170px] sm:shrink-0 xl:shrink xl:min-w-[130px]"
            title={String(batchOptions.find((b) => String(b.id) === batchFilter)?.name ?? "") || undefined}
          >
            <DropdownSelect
              className="h-11 text-[13px]"
              aria-label="Batch filter"
              value={batchFilter}
              onValueChange={setBatchPick}
              placeholder="All batches"
              options={[
                { value: "", label: "All batches" },
                ...batchOptions.map((b) => ({ value: String(b.id), label: String(b.name) })),
              ]}
            />
          </div>
        )}

        <div className="w-full sm:w-[160px] sm:shrink-0">
          <DropdownSelect
            className="h-11 text-[13px]"
            aria-label="Status filter"
            value={statusFilter}
            onValueChange={setStatusFilter}
            placeholder="All statuses"
            options={STATUS_OPTIONS}
          />
        </div>
      </ResponsiveFilters>
    </div>
  );

  const assignmentEmptyState = isAssignment ? (
    <div className="flex min-h-[190px] flex-col items-center justify-center p-6 text-center">
      {hasFilters ? (
        <>
          <SearchX className="mb-3 h-6 w-6 text-[#64748B] stroke-[1.75]" aria-hidden="true" />
          <p className="text-[15px] font-semibold leading-[20px] text-[#102747]">No matching assignments</p>
          <p className="mt-1.5 max-w-md text-[13px] font-normal text-[#64748B]">
            Try adjusting your search or clearing the active filters.
          </p>
          <div className="mt-4">
            <Button variant="outline" size="sm" className="h-[34px] text-[13px]" onClick={clearFilters}>
              Clear filters
            </Button>
          </div>
        </>
      ) : (
        <>
          <PencilLine className="mb-3 h-6 w-6 text-[#DE896A] stroke-[1.75]" aria-hidden="true" />
          <p className="text-[15px] font-semibold leading-[20px] text-[#102747]">
            {canCreate ? copy.empty : "No assignments yet"}
          </p>
          {canCreate && <p className="mt-1.5 max-w-md text-[13px] font-normal text-[#64748B]">{copy.hint}</p>}
          {canCreate && (
            <div className="mt-4">
              <Button
                className="h-[34px] px-3.5 text-[13px] font-medium"
                onClick={() => {
                  setEditing(null);
                  setFormOpen(true);
                }}
              >
                <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Create assignment
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  ) : undefined;

  return (
    <div className="space-y-3.5">
      {!embedded && (
        <PageHeader
          title={copy.title}
          subtitle={
            isAssignment ? (
              <span className="block text-[13px] font-normal leading-[18px] text-[#64748B]">
                {copy.subtitle}
              </span>
            ) : (
              copy.subtitle
            )
          }
          action={
            canCreate ? (
              <Button
                onClick={() => {
                  if (isQuiz) {
                    router.push("/trainer/quizzes/create");
                    return;
                  }
                  setEditing(null);
                  setFormOpen(true);
                }}
                className="h-[34px] shrink-0 px-3.5 text-[13px] font-medium"
              >
                <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Create {copy.noun}
              </Button>
            ) : (
              <p className="text-helper text-[#64748B]">Your role cannot create {copy.noun}s.</p>
            )
          }
        />
      )}

      {!countsFailed && (countsLoading || counts) && (
        <div className={`grid grid-cols-1 gap-3.5 min-[480px]:grid-cols-2 lg:grid-cols-3 [&>:last-child:nth-child(odd)]:min-[480px]:max-lg:col-span-2`}>
          <div
            className={`flex items-center justify-between gap-4 rounded-[8px] border border-[#E5E7EB] bg-white ${
              "min-h-[78px] p-4"
            }`}
          >
            <div className="min-w-0">
              <p className={`font-medium text-[#64748B] text-[12px] leading-[16px]`}>
                Total {copy.title.toLowerCase()}
              </p>
              {countsLoading && !counts ? (
                <Skeleton className="mt-1 h-[30px] w-14" />
              ) : (
                <p
                  className={`mt-1 font-semibold text-[#102747] tabular-nums ${
                    "text-[26px] leading-[30px]"
                  }`}
                >
                  {counts?.total ?? 0}
                </p>
              )}
            </div>
            {isQuiz ? (
              <ClipboardList className={`h-5 w-5 shrink-0 text-[#DE896A] stroke-[1.75]`} aria-hidden="true" />
            ) : (
              <FileText className={`h-5 w-5 shrink-0 text-[#DE896A] stroke-[1.75]`} aria-hidden="true" />
            )}
          </div>

          <div
            className={`flex items-center justify-between gap-4 rounded-[8px] border border-[#E5E7EB] bg-white ${
              "min-h-[78px] p-4"
            }`}
          >
            <div className="min-w-0">
              <p className={`font-medium text-[#64748B] text-[12px] leading-[16px]`}>
                Published {copy.title.toLowerCase()}
              </p>
              {countsLoading && !counts ? (
                <Skeleton className="mt-1 h-[30px] w-14" />
              ) : (
                <p
                  className={`mt-1 font-semibold text-[#102747] tabular-nums ${
                    "text-[26px] leading-[30px]"
                  }`}
                >
                  {counts?.published ?? 0}
                </p>
              )}
            </div>
            <CheckCircle2 className={`h-5 w-5 shrink-0 text-[#10B981] stroke-[1.75]`} aria-hidden="true" />
          </div>

          <div
            className={`flex items-center justify-between gap-4 rounded-[8px] border border-[#E5E7EB] bg-white ${
              "min-h-[78px] p-4"
            }`}
          >
            <div className="min-w-0">
              <p className={`font-medium text-[#64748B] text-[12px] leading-[16px]`}>
                Draft {copy.title.toLowerCase()}
              </p>
              {countsLoading && !counts ? (
                <Skeleton className="mt-1 h-[30px] w-14" />
              ) : (
                <p
                  className={`mt-1 font-semibold text-[#102747] tabular-nums ${
                    "text-[26px] leading-[30px]"
                  }`}
                >
                  {counts?.draft ?? 0}
                </p>
              )}
            </div>
            <FileEdit className={`h-5 w-5 shrink-0 text-[#F59E0B] stroke-[1.75]`} aria-hidden="true" />
          </div>
        </div>
      )}

      {isQuiz && (
        <div className="rounded-[8px] border border-[#E5E7EB] bg-white p-2.5">
          {filterControls}
        </div>
      )}

      <DataTable
        caption={copy.title}
        // Quizzes: a row opens the quiz detail page (Ctrl/Cmd+click: new tab). The "..." menu keeps the quick actions.
        onRowClick={isQuiz ? (row, event) => openQuiz(row, event) : undefined}
        columns={columns}
        rows={list.rows}
        rowKey={(row) => String(row.id)}
        rowHeight={52}
        footerClassName="min-h-[44px] px-3 py-2"
        actionsWidth={isAssignment ? 76 : 84}
        actionsMinWidth={isAssignment ? 72 : 80}
        toolbar={isAssignment ? filterControls : undefined}
        loading={list.loading}
        error={list.error}
        onRetry={list.reload}
        emptyTitle={hasFilters ? `No ${copy.noun}s match your filters` : copy.empty}
        emptyHint={hasFilters ? "Try adjusting your search or clearing the active filters." : copy.hint}
        emptyIcon={isQuiz ? ClipboardList : PencilLine}
        emptyAction={
          hasFilters ? (
            <Button variant="outline" size="sm" onClick={clearFilters}>
              Clear filters
            </Button>
          ) : canCreate ? (
            <Button
              size="sm"
              onClick={() => {
                if (isQuiz) {
                  router.push("/trainer/quizzes/create");
                  return;
                }
                setEditing(null);
                setFormOpen(true);
              }}
            >
              <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Create {copy.noun}
            </Button>
          ) : undefined
        }
        emptyState={assignmentEmptyState}
        page={page}
        totalPages={list.totalPages}
        totalRecords={list.totalRecords}
        onPage={setPage}
        pageSize={pageSize}
        onPageSize={(size) => {
          setPageSize(size);
          setPage(1);
        }}
        actions={(row) => {
          const id = String(row.id);
          const title = String(row.title ?? copy.noun);
          const canPublishDraft = canUpdate && row.status === "DRAFT";
          const canDeleteRow =
            canDelete &&
            Boolean(row.batchId) &&
            String(row.createdBy ?? "") === currentUserId &&
            row.hasActivity === false;
          const hasQuestions = num(row.questionCount) > 0;
          const showSubmissions = row.status !== "DRAFT" || num(row.submissionCount) > 0;
          const isBusy = busyId === id;

          return (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={isBusy}
                  aria-label={`Actions for ${title}`}
                  className={`h-[30px] w-[30px] rounded-[6px] text-[#64748B] hover:bg-[#FDF3F0] hover:text-[#DE896A]`}
                >
                  <Ellipsis className="h-4 w-4" aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                collisionPadding={8}
                className={`${assessmentsStyles.menuContent} w-[212px] rounded-[8px] border border-[#E5E7EB] bg-white p-1.5 shadow-sm shadow-black/[0.05]`}
              >
                <DropdownMenuLabel className="px-2.5 py-1 text-[11px] font-semibold tracking-wide text-[#64748B]">
                  Manage {copy.noun}
                </DropdownMenuLabel>

                <DropdownMenuItem
                  className="min-h-[34px] gap-2.5 rounded-[5px] px-2.5 py-1.5 text-[13px] font-medium text-[#102747] hover:bg-[#FDF3F0] hover:text-[#102747] focus:bg-[#FDF3F0] focus:text-[#102747] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#DE896A]/35"
                  onSelect={() => {
                    setSubmissionsFor(null);
                    setQuestionsFor(row);
                  }}
                >
                  <ListChecks className="h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
                  <span>Manage questions</span>
                </DropdownMenuItem>

                {!isQuiz && showSubmissions && (
                  <DropdownMenuItem
                    className="min-h-[34px] gap-2.5 rounded-[5px] px-2.5 py-1.5 text-[13px] font-medium text-[#102747] hover:bg-[#FDF3F0] hover:text-[#102747] focus:bg-[#FDF3F0] focus:text-[#102747] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#DE896A]/35"
                    onSelect={() => openSubmissions(row)}
                  >
                    <FileCheck2 className="h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
                    <span>Submissions ({num(row.submissionCount)})</span>
                  </DropdownMenuItem>
                )}

                {isQuiz ? (
                  <DropdownMenuItem
                    className="min-h-[34px] gap-2.5 rounded-[5px] px-2.5 py-1.5 text-[13px] font-medium text-[#102747] hover:bg-[#FDF3F0] hover:text-[#102747] focus:bg-[#FDF3F0] focus:text-[#102747] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#DE896A]/35"
                    onSelect={() => {
                      router.push(`/trainer/quizzes/${encodeURIComponent(id)}/edit`);
                    }}
                  >
                    {canUpdate && row.status === "DRAFT" ? (
                      <>
                        <Pencil className="h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
                        <span>Edit {copy.noun}</span>
                      </>
                    ) : (
                      <>
                        <Eye className="h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
                        <span>View {copy.noun}</span>
                      </>
                    )}
                  </DropdownMenuItem>
                ) : (
                  canUpdate && (
                    <DropdownMenuItem
                      className="min-h-[34px] gap-2.5 rounded-[5px] px-2.5 py-1.5 text-[13px] font-medium text-[#102747] hover:bg-[#FDF3F0] hover:text-[#102747] focus:bg-[#FDF3F0] focus:text-[#102747] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#DE896A]/35"
                      onSelect={() => {
                        setEditing(row);
                        setFormOpen(true);
                      }}
                    >
                      <Pencil className="h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
                      <span>Edit {copy.noun}</span>
                    </DropdownMenuItem>
                  )
                )}

                {canPublishDraft && (
                  <>
                    <DropdownMenuSeparator className="my-1 bg-[#F1F5F9]" />
                    <DropdownMenuItem
                      disabled={isBusy || !hasQuestions}
                      className="min-h-[34px] items-start gap-2.5 rounded-[5px] px-2.5 py-1.5 text-[13px] text-[#102747] hover:bg-[#FDF3F0] hover:text-[#102747] focus:bg-[#FDF3F0] focus:text-[#102747] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#DE896A]/35"
                      onSelect={() => {
                        if (hasQuestions) setPublishTarget(row);
                      }}
                    >
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]" aria-hidden="true" />
                      <div className="min-w-0 flex-1 leading-tight">
                        <span className="block font-medium">Publish {copy.noun}</span>
                        {!hasQuestions && (
                          <span className="mt-0.5 block text-[11.5px] font-normal text-[#64748B]">
                            Add questions to publish
                          </span>
                        )}
                      </div>
                    </DropdownMenuItem>
                  </>
                )}

                {canDeleteRow && (
                  <>
                    <DropdownMenuSeparator className="my-1 bg-[#F1F5F9]" />
                    <DropdownMenuItem
                      disabled={isBusy}
                      className="min-h-[34px] gap-2.5 rounded-[5px] px-2.5 py-1.5 text-[13px] font-medium text-red-600 hover:bg-red-50 hover:text-red-600 focus:bg-red-50 focus:text-red-600 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-red-300"
                      onSelect={() => setDeleteTarget(row)}
                    >
                      <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Delete {copy.noun}</span>
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          );
        }}
      />

      {questionsFor && (
        <section aria-label={`Questions for ${String(questionsFor.title)}`} className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="section-heading">Questions · {String(questionsFor.title)}</h2>
            <Button variant="ghost" size="sm" onClick={() => setQuestionsFor(null)}>
              Close
            </Button>
          </div>
          <ResourceWorkspace
            initial="questions"
            lockSection
            parentId={String(questionsFor.id)}
            assessmentTitle={String(questionsFor.title ?? "")}
            questionsReadOnly={String(questionsFor.status ?? "") !== "DRAFT"}
            assessmentNoun={isAssignment ? "Assignment" : "Quiz"}
            title="Question paper"
            subtitle={isAssignment ? "Each question carries its own marks" : "Marks add up to the total"}
            createLabel="Add question"
            emptyTitle="No questions yet"
            emptyHint="Add at least one question before this can be published."
          />
        </section>
      )}

      {submissionsFor && (
        <section id="submissions-section" aria-label={`Submissions for ${String(submissionsFor.title)}`} className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="section-heading">Submissions · {String(submissionsFor.title)}</h2>
            <Button variant="ghost" size="sm" onClick={() => setSubmissionsFor(null)}>
              Close
            </Button>
          </div>
          <DataTable
            caption={`Submissions for ${String(submissionsFor.title)}`}
            onRowClick={(sub, event) => viewAttempt(sub, event)}
            rowHeight={54}
            actionsWidth={112}
            columns={[
              {
                key: "trainee",
                header: "Trainee",
                minWidth: 190,
                flex: 1.5,
                tooltipValue: (sub) => personName(sub),
                cell: (sub) => (
                  <div className="min-w-0 leading-tight">
                    <p className="truncate text-[13px] font-medium text-[#142B49]">
                      {personName(sub)}
                    </p>
                    <p className="mt-0.5 truncate text-[12px] text-[#64748B] tabular-nums">
                      {String(sub.registrationNumber ?? "")}
                    </p>
                  </div>
                ),
              },
              {
                key: "attemptNumber",
                header: "Attempt",
                align: "center",
                headerClass: "[&_.ag-header-cell-label]:justify-center",
                minWidth: 86,
                maxWidth: 100,
                cell: (sub) => <span className="text-[13px] tabular-nums">{num(sub.attemptNumber || 1)}</span>,
              },
              {
                key: "marks",
                header: "Marks",
                align: "center",
                headerClass: "[&_.ag-header-cell-label]:justify-center",
                minWidth: 100,
                maxWidth: 120,
                cell: (sub) => (
                  <span className="text-[13px] tabular-nums">
                    {sub.obtainedMarks == null
                      ? "—"
                      : `${Number(sub.obtainedMarks)} / ${Number(sub.totalMarks ?? submissionsFor.totalMarks ?? 0)}`}
                  </span>
                ),
              },
              {
                key: "percentage",
                header: "Score",
                align: "center",
                headerClass: "[&_.ag-header-cell-label]:justify-center",
                minWidth: 88,
                maxWidth: 104,
                cell: (sub) => (
                  <span className="text-[13px] tabular-nums">
                    {sub.percentage == null ? "—" : `${Number(sub.percentage)}%`}
                  </span>
                ),
              },
              {
                key: "status",
                header: "Status",
                minWidth: 105,
                maxWidth: 125,
                cell: (sub) => (
                  <StatusBadge
                    status={sub.status}
                    className="h-[22px] text-[12px] leading-[18px]"
                  />
                ),
              },
              {
                key: "submittedAt",
                header: "Submitted",
                minWidth: 110,
                maxWidth: 130,
                cell: (sub) => (
                  <span className="whitespace-nowrap text-[12px] text-[#64748B] tabular-nums">
                    {sub.submittedAt ? formatDateOnly(sub.submittedAt) : "—"}
                  </span>
                ),
              },
            ]}
            rows={submissionsList.rows}
            rowKey={(sub) => String(sub.id)}
            loading={submissionsList.loading}
            error={submissionsList.error}
            onRetry={submissionsList.reload}
            emptyTitle="No submissions yet"
            emptyHint="Trainee submissions will appear here once submitted."
            emptyIcon={FileCheck2}
            page={submissionsPage}
            totalPages={submissionsList.totalPages}
            totalRecords={submissionsList.totalRecords}
            onPage={setSubmissionsPage}
            pageSize={submissionsPageSize}
            onPageSize={(size) => {
              setSubmissionsPageSize(size);
              setSubmissionsPage(1);
            }}
            actions={(sub) =>
              sub.status === "IN_PROGRESS" ? null : (
                <Button variant="outline" size="sm" onClick={() => viewAttempt(sub)}>
                  {isQuiz ? "View attempt" : canEvaluate && sub.status === "SUBMITTED" ? "Evaluate" : "Review"}
                </Button>
              )
            }
          />
        </section>
      )}

      {isAssignment && (
        <AssessmentForm kind={kind} row={editing} open={formOpen} onClose={() => setFormOpen(false)} />
      )}

      <Dialog
        open={Boolean(reviewing)}
        onOpenChange={(next) => {
          if (!next) setReviewing(null);
        }}
      >
        <DialogContent
          className={`${reviewStyles.dialogEnter} flex max-h-[94dvh] max-sm:h-[94dvh] w-[calc(100%-0.75rem)] max-w-[920px] flex-col overflow-hidden rounded-[10px] p-0 sm:max-h-[90dvh] sm:w-[calc(100%-2rem)]`}
        >
          <DialogHeader className="shrink-0 border-b border-[#E5E7EB] bg-white px-4 py-3.5 pr-12 sm:px-5 sm:py-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <DialogTitle className="min-w-0 break-words text-[18px] font-semibold leading-[24px] tracking-tight text-[#142B49]">
                {submissionsFor ? String(submissionsFor.title) : "Submission review"}
              </DialogTitle>
              {reviewing?.status != null && (
                <StatusBadge
                  status={reviewing.status}
                  showDot
                  className="inline-flex h-[22px] w-fit shrink-0 items-center self-center rounded-[6px] px-2 text-[11.5px] font-medium leading-4"
                />
              )}
            </div>
            <DialogDescription className="mt-1 text-[12px] font-normal leading-4 text-[#64748B] tabular-nums">
              {reviewing
                ? [
                    personName(reviewing),
                    reviewing.registrationNumber ? String(reviewing.registrationNumber) : "",
                    `Attempt ${num(reviewing.attemptNumber || 1)}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")
                : ""}
            </DialogDescription>
          </DialogHeader>
          {reviewing && (
            <SubmissionReview
              id={String(reviewing.id)}
              canEvaluate={canEvaluate}
              onSaved={() => {
                submissionsList.reload();
                list.reload();
              }}
              onClose={() => setReviewing(null)}
            />
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(publishTarget)}
        onOpenChange={(next) => {
          if (!next) setPublishTarget(null);
        }}
        title={`Publish ${copy.noun}?`}
        description={`Publish "${String(publishTarget?.title ?? "")}"? Trainees in the batch will be able to see and attempt it.`}
        confirmLabel="Publish"
        busy={Boolean(publishTarget && busyId === String(publishTarget.id))}
        onConfirm={confirmPublish}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(next) => {
          if (!next) setDeleteTarget(null);
        }}
        title={`Delete ${copy.noun}`}
        description={`Delete ${String(deleteTarget?.title ?? copy.noun)}? This cannot be undone.`}
        confirmLabel="Delete"
        variant="destructive"
        busy={Boolean(deleteTarget && busyId === String(deleteTarget.id))}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
