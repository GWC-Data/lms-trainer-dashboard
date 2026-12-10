"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, ClipboardList, Ellipsis, Eye, FileEdit, ListChecks, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { DataTable, type Column } from "@/components/data/DataTable";
import { ResponsiveFilters } from "@/components/data/ResponsiveFilters";
import { StatusBadge } from "@/components/data/StatusBadge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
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
import { mutate } from "@/features/workspace/api";
import { usePageQuery } from "@/hooks/usePageQuery";
import { apiErrorMessage, parseApiError } from "@/lib/apiErrors";
import { formatDateOnly } from "@/lib/dateOnly";
import { QUIZZES_PAGE, type QuizFilterOptions, type QuizRow, type QuizSummary } from "@/services/pages/quizzes";
import { useAppSelector } from "@/store/hooks";
import assessmentsStyles from "./Assessments.module.css";
import { useScopeOptions } from "@/features/projects/useBatchScope";
import { QuizQuestionsPanel } from "./QuizQuestionsPanel";

const FILTER_KEYS = ["institutionId", "courseId", "batchId", "status"] as const;
const NO_BATCHES: QuizFilterOptions["batches"] = [];

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "PUBLISHED", label: "Published" },
  { value: "DRAFT", label: "Draft" },
  { value: "CLOSED", label: "Closed" },
];

const SUMMARY_CARDS = [
  { key: "total", label: "Total quizzes", icon: ClipboardList, iconClass: "text-[#DE896A]" },
  { key: "published", label: "Published quizzes", icon: CheckCircle2, iconClass: "text-[#10B981]" },
  { key: "draft", label: "Draft quizzes", icon: FileEdit, iconClass: "text-[#F59E0B]" },
] as const;

const MENU_ITEM =
  "min-h-[34px] gap-2.5 rounded-[5px] px-2.5 py-1.5 text-[13px] font-medium text-[#102747] hover:bg-[#FDF3F0] hover:text-[#102747] focus:bg-[#FDF3F0] focus:text-[#102747] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#DE896A]/35";

const windowText = (row: QuizRow) => {
  const from = formatDateOnly(row.scheduledStart);
  const to = formatDateOnly(row.scheduledEnd);
  if (from && to) return `${from} – ${to}`;
  if (from) return `From ${from}`;
  if (to) return `Until ${to}`;
  return "Always open";
};

const windowTooltip = (row: QuizRow) => {
  const from = formatDateOnly(row.scheduledStart);
  const to = formatDateOnly(row.scheduledEnd);
  if (from && to) return `Available from ${from} to ${to}`;
  if (from) return `Available from ${from}`;
  if (to) return `Available until ${to}`;
  return "Always open once published";
};

export default function QuizListPanel() {
  const router = useRouter();
  const permissions = useAppSelector((state) => state.auth.user?.permissions ?? []);
  const canRead = permissions.includes("assessment:read");
  const canCreate = permissions.includes("assessment:create");
  const canUpdate = permissions.includes("assessment:update");
  const canDelete = permissions.includes("assessment:delete");

  const query = usePageQuery<QuizRow, QuizSummary, QuizFilterOptions>(QUIZZES_PAGE, {
    filterKeys: FILTER_KEYS,
    enabled: canRead,
  });
  const { setFilterValues, reload } = query;
  const scope = useScopeOptions(
    query.options?.batches ?? NO_BATCHES,
    query.filters,
    (values) => {
      setFilterValues(values);
      if ("institutionId" in values) reload();
    },
    { loading: false, error: "", retry: () => reload() }
  );

  const [questionsFor, setQuestionsFor] = useState<QuizRow | null>(null);
  const [publishTarget, setPublishTarget] = useState<QuizRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<QuizRow | null>(null);
  const [busyId, setBusyId] = useState("");

  const statusFilter = query.filters.status ?? "";
  const counts = query.summary;
  const countsLoading = !counts && !query.error;
  const hasFilters = query.hasActiveFilters;

  const openQuiz = (row: QuizRow, event?: MouseEvent | KeyboardEvent) => {
    const href = `/trainer/quizzes/${encodeURIComponent(row.id)}`;
    if (event && (event.ctrlKey || event.metaKey)) window.open(href, "_blank", "noopener");
    else router.push(href);
  };

  const confirmPublish = async () => {
    if (!publishTarget) return;
    const targetId = publishTarget.id;
    setBusyId(targetId);
    try {
      await mutate("put", `/assessments/${encodeURIComponent(targetId)}`, { status: "PUBLISHED" });
      setQuestionsFor((current) => (current && current.id === targetId ? { ...current, status: "PUBLISHED" } : current));
      toast.success("Quiz published.");
      setPublishTarget(null);
    } catch (cause) {
      toast.error(parseApiError(cause, "Unable to publish.").message);
    } finally {
      setBusyId("");
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const targetId = deleteTarget.id;
    setBusyId(targetId);
    try {
      await mutate("delete", `/assessments/${encodeURIComponent(targetId)}`);
      if (questionsFor && questionsFor.id === targetId) setQuestionsFor(null);
      toast.success("Quiz deleted.");
      setDeleteTarget(null);
    } catch (cause) {
      toast.error(apiErrorMessage(cause, "Unable to delete quiz."));
    } finally {
      setBusyId("");
    }
  };

  if (!canRead) {
    return (
      <div role="alert" className="rounded-[8px] border border-[#E5E7EB] bg-white p-6 text-sm text-[#102747]">
        Your account does not have access to quizzes.
      </div>
    );
  }

  const columns: Column<QuizRow>[] = [
    {
      key: "title",
      header: "Title",
      minWidth: 190,
      flex: 1.6,
      tooltipValue: (row) => (row.courseName ? `${row.title} — ${row.courseName}` : row.title),
      cell: (row) => (
        <div className="flex min-w-0 w-full items-center gap-2.5">
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-[13px] font-medium text-[#102747]">{row.title}</p>
            <p className="mt-0.5 truncate text-[12px] font-normal text-[#64748B]">{row.courseName}</p>
          </div>
        </div>
      ),
    },
    {
      key: "batchName",
      header: "Batch",
      minWidth: 150,
      flex: 1.3,
      tooltipValue: (row) => row.batchName ?? "—",
      cell: (row) => <span className="truncate font-normal text-[#102747] text-[13px]">{row.batchName ?? "—"}</span>,
    },
    {
      key: "window",
      header: "Availability",
      minWidth: 175,
      flex: 1.1,
      tooltipValue: windowTooltip,
      cell: (row) => <span className="truncate whitespace-nowrap text-[12px] font-normal text-[#64748B]">{windowText(row)}</span>,
    },
    {
      key: "questions",
      header: "Questions",
      align: "center",
      headerClass: "[&_.ag-header-cell-label]:justify-center",
      minWidth: 84,
      maxWidth: 100,
      flex: 0.55,
      cell: (row) => <span className="text-[13px] tabular-nums">{Number(row.questionCount ?? 0)}</span>,
    },
    {
      key: "marks",
      header: "Total marks",
      align: "center",
      headerClass: "[&_.ag-header-cell-label]:justify-center",
      minWidth: 92,
      maxWidth: 108,
      flex: 0.6,
      cell: (row) => <span className="text-[13px] tabular-nums">{Number(row.totalMarks ?? 0)}</span>,
    },
    {
      key: "submissions",
      header: "Submissions",
      align: "center",
      headerClass: "[&_.ag-header-cell-label]:justify-center",
      minWidth: 98,
      maxWidth: 114,
      flex: 0.65,
      cell: (row) => <span className="text-[13px] tabular-nums">{Number(row.submissionCount ?? 0)}</span>,
    },
    {
      key: "status",
      header: "Status",
      minWidth: 90,
      maxWidth: 108,
      flex: 0.6,
      cell: (row) => (
        <StatusBadge status={row.status} className="inline-flex h-[22px] items-center self-center text-[12px] leading-[18px]" />
      ),
    },
  ];

  const filterControls = (
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center xl:flex-nowrap">
      <div className="w-full min-w-0 sm:w-auto sm:min-w-[220px] sm:flex-1">
        <label htmlFor="assess-search" className="sr-only">
          Search quizzes
        </label>
        <Input
          id="assess-search"
          type="search"
          placeholder="Search quizzes..."
          className="h-11 text-[13px]"
          value={query.searchInput}
          onChange={(event) => query.setSearchInput(event.target.value)}
        />
      </div>

      <ResponsiveFilters
        activeCount={[query.filters.institutionId, scope.effectiveCourse, scope.effectiveBatch, statusFilter].filter(Boolean).length}
        trailing={
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-11 w-11 shrink-0"
                onClick={() => query.reload()}
                disabled={query.loading}
                aria-label="Refresh quizzes"
              >
                <RefreshCw
                  className={`h-4 w-4 ${query.loading ? "animate-spin motion-reduce:animate-none text-[#DE896A]" : ""}`}
                  aria-hidden="true"
                />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Refresh quizzes</TooltipContent>
          </Tooltip>
        }
      >
        {scope.institutions.length > 0 && (
          <div
            className="w-full sm:w-[220px] sm:shrink-0 xl:shrink xl:min-w-[150px]"
            title={scope.institutions.find((i) => i.id === scope.effectiveInstitution)?.name}
          >
            <DropdownSelect
              className="h-11 text-[13px]"
              aria-label="Institution filter"
              value={scope.effectiveInstitution}
              onValueChange={scope.setInstitutionId}
              placeholder="All institutions"
              options={[
                ...(scope.institutions.length > 1 ? [{ value: "", label: "All institutions" }] : []),
                ...scope.institutions.map((i) => ({ value: i.id, label: i.name })),
              ]}
            />
          </div>
        )}

        {scope.courses.length > 0 && (
          <div
            className="w-full sm:w-[170px] sm:shrink-0 xl:shrink xl:min-w-[130px]"
            title={scope.courses.find((c) => c.id === scope.effectiveCourse)?.name}
          >
            <DropdownSelect
              className="h-11 text-[13px]"
              aria-label="Course filter"
              value={scope.effectiveCourse}
              onValueChange={scope.setCourseId}
              placeholder="All courses"
              options={[{ value: "", label: "All courses" }, ...scope.courses.map((c) => ({ value: c.id, label: c.name }))]}
            />
          </div>
        )}

        {scope.scopedBatches.length > 0 && (
          <div
            className="w-full sm:w-[170px] sm:shrink-0 xl:shrink xl:min-w-[130px]"
            title={scope.scopedBatches.find((b) => b.value === scope.effectiveBatch)?.label || undefined}
          >
            <DropdownSelect
              className="h-11 text-[13px]"
              aria-label="Batch filter"
              value={scope.effectiveBatch}
              onValueChange={scope.setBatchId}
              placeholder="All batches"
              options={[{ value: "", label: "All batches" }, ...scope.scopedBatches.map((b) => ({ value: b.value, label: b.label }))]}
            />
          </div>
        )}

        <div className="w-full sm:w-[160px] sm:shrink-0">
          <DropdownSelect
            className="h-11 text-[13px]"
            aria-label="Status filter"
            value={statusFilter}
            onValueChange={(value) => query.setFilter("status", value)}
            placeholder="All statuses"
            options={STATUS_OPTIONS}
          />
        </div>
      </ResponsiveFilters>
    </div>
  );

  return (
    <div className="space-y-3.5">
      {(countsLoading || counts) && (
        <div className="grid grid-cols-1 gap-3.5 min-[480px]:grid-cols-2 lg:grid-cols-3 [&>:last-child:nth-child(odd)]:min-[480px]:max-lg:col-span-2">
          {SUMMARY_CARDS.map(({ key, label, icon: Icon, iconClass }) => (
            <div key={key} className="flex items-center justify-between gap-4 rounded-[8px] border border-[#E5E7EB] bg-white min-h-[78px] p-4">
              <div className="min-w-0">
                <p className="font-medium text-[#64748B] text-[12px] leading-[16px]">{label}</p>
                {counts ? (
                  <p className="mt-1 font-semibold text-[#102747] tabular-nums text-[26px] leading-[30px]">{counts[key] ?? 0}</p>
                ) : (
                  <Skeleton className="mt-1 h-[30px] w-14" />
                )}
              </div>
              <Icon className={`h-5 w-5 shrink-0 ${iconClass} stroke-[1.75]`} aria-hidden="true" />
            </div>
          ))}
        </div>
      )}

      <div className="rounded-[8px] border border-[#E5E7EB] bg-white p-2.5">{filterControls}</div>

      <DataTable<QuizRow>
        caption="Quizzes"
        onRowClick={openQuiz}
        columns={columns}
        rows={query.rows}
        rowKey={(row) => row.id}
        rowHeight={52}
        footerClassName="min-h-[44px] px-3 py-2"
        actionsWidth={84}
        actionsMinWidth={80}
        loading={query.loading}
        error={query.error}
        onRetry={() => query.reload()}
        emptyTitle={hasFilters ? "No quizzes match your filters" : "No quizzes yet"}
        emptyHint={
          hasFilters
            ? "Try adjusting your search or clearing the active filters."
            : "Create a quiz for one of your batches, add its questions, then publish it so trainees can attempt it."
        }
        emptyIcon={ClipboardList}
        emptyAction={
          hasFilters ? (
            <Button variant="outline" size="sm" onClick={query.clearFilters}>
              Clear filters
            </Button>
          ) : canCreate ? (
            <Button size="sm" onClick={() => router.push("/trainer/quizzes/create")}>
              <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Create quiz
            </Button>
          ) : undefined
        }
        page={query.page}
        totalPages={Math.max(1, query.meta.totalPages)}
        totalRecords={query.meta.totalRecords}
        onPage={query.setPage}
        pageSize={query.limit}
        onPageSize={query.setLimit}
        actions={(row) => {
          const isBusy = busyId === row.id;
          const hasQuestions = Number(row.questionCount ?? 0) > 0;
          return (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={isBusy}
                  aria-label={`Actions for ${row.title}`}
                  className="h-[30px] w-[30px] rounded-[6px] text-[#64748B] hover:bg-[#FDF3F0] hover:text-[#DE896A]"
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
                  Manage quiz
                </DropdownMenuLabel>

                <DropdownMenuItem className={MENU_ITEM} onSelect={() => setQuestionsFor(row)}>
                  <ListChecks className="h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
                  <span>Manage questions</span>
                </DropdownMenuItem>

                <DropdownMenuItem
                  className={MENU_ITEM}
                  onSelect={() => router.push(`/trainer/quizzes/${encodeURIComponent(row.id)}/edit`)}
                >
                  {canUpdate && row.status === "DRAFT" ? (
                    <>
                      <Pencil className="h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
                      <span>Edit quiz</span>
                    </>
                  ) : (
                    <>
                      <Eye className="h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
                      <span>View quiz</span>
                    </>
                  )}
                </DropdownMenuItem>

                {canUpdate && row.status === "DRAFT" && (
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
                        <span className="block font-medium">Publish quiz</span>
                        {!hasQuestions && (
                          <span className="mt-0.5 block text-[11.5px] font-normal text-[#64748B]">Add questions to publish</span>
                        )}
                      </div>
                    </DropdownMenuItem>
                  </>
                )}

                {canDelete && row.deletable && (
                  <>
                    <DropdownMenuSeparator className="my-1 bg-[#F1F5F9]" />
                    <DropdownMenuItem
                      disabled={isBusy}
                      className="min-h-[34px] gap-2.5 rounded-[5px] px-2.5 py-1.5 text-[13px] font-medium text-red-600 hover:bg-red-50 hover:text-red-600 focus:bg-red-50 focus:text-red-600 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-red-300"
                      onSelect={() => setDeleteTarget(row)}
                    >
                      <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Delete quiz</span>
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          );
        }}
      />

      {questionsFor && (
        <section aria-label={`Questions for ${questionsFor.title}`} className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="section-heading">Questions · {questionsFor.title}</h2>
            <Button variant="ghost" size="sm" onClick={() => setQuestionsFor(null)}>
              Close
            </Button>
          </div>
          <QuizQuestionsPanel
            key={`${questionsFor.id}:${questionsFor.status}`}
            quizId={questionsFor.id}
            quizTitle={questionsFor.title}
            quizStatus={questionsFor.status}
          />
        </section>
      )}

      <ConfirmDialog
        open={Boolean(publishTarget)}
        onOpenChange={(next) => {
          if (!next) setPublishTarget(null);
        }}
        title="Publish quiz?"
        description={`Publish "${publishTarget?.title ?? ""}"? Trainees in the batch will be able to see and attempt it.`}
        confirmLabel="Publish"
        busy={Boolean(publishTarget && busyId === publishTarget.id)}
        onConfirm={confirmPublish}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(next) => {
          if (!next) setDeleteTarget(null);
        }}
        title="Delete quiz"
        description={`Delete ${deleteTarget?.title ?? "quiz"}? This cannot be undone.`}
        confirmLabel="Delete"
        variant="destructive"
        busy={Boolean(deleteTarget && busyId === deleteTarget.id)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
