"use client";
import { ResponsiveFilters } from "@/components/data/ResponsiveFilters";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { navigateRow } from "@/lib/navigateRow";
import {
  Archive,
  CheckCircle2,
  Ellipsis,
  Eye,
  FileText,
  FolderOpen,
  Link as LinkIcon,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/Input";
import { DropdownSelect } from "@/components/ui/Select";
import { Skeleton } from "@/components/ui/Skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { PageHeader } from "@/components/layouts/PageHeader";
import { DataTable } from "@/components/data/DataTable";
import { humanize } from "@/components/data/StatusBadge";
import { formatFileSize } from "@/components/ui/FileDropzone";
import { usePageQuery } from "@/hooks/usePageQuery";
import { useAppSelector } from "@/store/hooks";
import { mutate } from "@/features/workspace/api";
import { parseApiError } from "@/lib/apiErrors";
import {
  MATERIALS_PAGE,
  type MaterialFilterOptions,
  type MaterialRow,
  type MaterialSummary,
} from "@/services/pages/materials";
import { MATERIALS_PATH, rememberMaterialsList } from "./materialsList";

const TYPE_OPTIONS = [
  { value: "", label: "All types" },
  { value: "LINK", label: "Link" },
  { value: "DOCUMENT", label: "Document" },
];

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "ACTIVE", label: "Active" },
  { value: "INACTIVE", label: "Inactive" },
  { value: "ARCHIVED", label: "Archived" },
];

const STATUS_TONE: Record<string, BadgeTone> = {
  ACTIVE: "green",
  INACTIVE: "amber",
  ARCHIVED: "neutral",
};

const STATUS_DOT: Record<string, string> = {
  ACTIVE: "bg-emerald-600",
  INACTIVE: "bg-amber-600",
  ARCHIVED: "bg-[#64748B]",
};

const SUMMARY_TILES = [
  { key: "total", label: "Total materials", icon: FolderOpen, tone: "text-[#DE896A]" },
  { key: "active", label: "Active resources", icon: CheckCircle2, tone: "text-emerald-600" },
  { key: "archived", label: "Archived materials", icon: Archive, tone: "text-[#64748B]" },
] as const;

const materialHref = (id: string) => `${MATERIALS_PATH}/${encodeURIComponent(id)}`;

const materialMeta = (row: MaterialRow): string => {
  const parts: string[] = [];
  if (row.fileName) parts.push(row.fileName);
  if (typeof row.sizeBytes === "number" && row.sizeBytes > 0) {
    parts.push(formatFileSize(row.sizeBytes));
  }
  if (parts.length > 0) return parts.join(" · ");
  return row.description ?? "";
};

export default function MaterialsPage() {
  const router = useRouter();
  const permissions = useAppSelector((state) => state.auth.user?.permissions ?? []);
  const canRead = permissions.includes("material:read");
  const canCreate = permissions.includes("material:create");
  const canUpdate = permissions.includes("material:update");
  const canDelete = permissions.includes("material:delete");

  const [archiveTarget, setArchiveTarget] = useState<MaterialRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MaterialRow | null>(null);
  const [busy, setBusy] = useState("");

  const query = usePageQuery<MaterialRow, MaterialSummary, MaterialFilterOptions>(MATERIALS_PAGE, {
    filterKeys: ["institutionId", "courseId", "materialType", "status"],
    enabled: canRead,
  });

  const institutions = query.options?.institutions ?? [];
  const institutionPick = query.filters.institutionId ?? "";
  const institutionFilter =
    institutions.some((i) => i.id === institutionPick) ? institutionPick : "";
  const showInstitution = !institutionFilter && institutions.length > 1;
  const courseOptions = (query.options?.courses ?? []).filter(
    (course) => !institutionFilter || course.institutionIds.includes(institutionFilter)
  );
  const courseFilter = query.filters.courseId ?? "";
  const typeFilter = query.filters.materialType ?? "";
  const statusFilter = query.filters.status ?? "";
  const counts = query.summary;
  const hasFilters = Boolean(query.search || courseFilter || typeFilter || statusFilter);

  const rememberAndGo = (href: string) => {
    rememberMaterialsList();
    router.push(href);
  };
  const rememberAndOpen = (id: string) => rememberAndGo(materialHref(id));

  const clearFilters = () => {
    query.setFilterValues({ courseId: "", materialType: "", status: "" });
    query.clearSearch();
  };

  const confirmArchive = async () => {
    if (!archiveTarget) return;
    const targetId = archiveTarget.id;
    setBusy(targetId);
    try {
      await mutate("put", `/materials/${encodeURIComponent(targetId)}`, { status: "ARCHIVED" });
      toast.success("Material archived.");
      setArchiveTarget(null);
    } catch (cause) {
      toast.error(parseApiError(cause, "Unable to archive this material.").message);
    } finally {
      setBusy("");
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const targetId = deleteTarget.id;
    setBusy(targetId);
    try {
      await mutate("delete", `/materials/${encodeURIComponent(targetId)}`);
      toast.success("Material deleted.");
      setDeleteTarget(null);
    } catch (cause) {
      toast.error(parseApiError(cause, "Unable to delete this material.").message);
      setDeleteTarget(null);
      query.reload();
    } finally {
      setBusy("");
    }
  };

  if (!canRead) {
    return (
      <div role="alert" className="rounded-[8px] border border-[#E5E7EB] bg-white p-6 text-sm text-[#102747]">
        Your account does not have access to learning materials.
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      <PageHeader
        title="Learning Materials"
        subtitle="Manage learning resources for your courses."
        action={
          canCreate ? (
            <Button
              onClick={() =>
                rememberAndGo(
                  `${MATERIALS_PATH}/create${institutionFilter ? `?institutionId=${encodeURIComponent(institutionFilter)}` : ""}`
                )
              }
              className="h-[34px] shrink-0 rounded-[6px] px-3.5 text-[13px] font-medium"
            >
              <Plus className="mr-1.5 h-4 w-4 shrink-0" aria-hidden="true" />
              Add material
            </Button>
          ) : (
            <p className="text-helper text-[#64748B]">Your role cannot add materials.</p>
          )
        }
      />

      {(counts || !query.error) && (
        <div className="grid grid-cols-1 gap-3.5 min-[480px]:grid-cols-2 lg:grid-cols-3 [&>:last-child:nth-child(odd)]:min-[480px]:max-lg:col-span-2">
          {SUMMARY_TILES.map(({ key, label, icon: Icon, tone }) => (
            <div
              key={key}
              className="flex min-h-[78px] items-center justify-between gap-4 rounded-[8px] border border-[#E5E7EB] bg-white p-4"
            >
              <div className="min-w-0">
                <p className="text-[12px] font-medium leading-[16px] text-[#64748B]">{label}</p>
                {counts ? (
                  <p className="mt-1 text-[26px] font-semibold leading-[30px] text-[#102747] tabular-nums">
                    {counts[key] ?? 0}
                  </p>
                ) : (
                  <Skeleton className="mt-1 h-[30px] w-14" />
                )}
              </div>
              <Icon className={`h-5 w-5 shrink-0 ${tone} stroke-[1.75]`} aria-hidden="true" />
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-col gap-3 rounded-[8px] border border-[#E5E7EB] bg-white p-2.5 sm:flex-row sm:flex-wrap sm:items-center xl:flex-nowrap">
        <div className="w-full min-w-0 sm:w-auto sm:min-w-[220px] sm:flex-1">
          <label htmlFor="materials-search" className="sr-only">Search materials</label>
          <Input
            id="materials-search"
            type="search"
            placeholder="Search materials..."
            className="h-11 text-[13px]"
            value={query.searchInput}
            onChange={(e) => query.setSearchInput(e.target.value)}
          />
        </div>

        <ResponsiveFilters
          activeCount={[courseFilter, typeFilter, statusFilter].filter(Boolean).length}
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
                  aria-label="Refresh materials"
                >
                  <RefreshCw
                    className={`h-4 w-4 ${query.loading ? "animate-spin motion-reduce:animate-none text-[#DE896A]" : ""}`}
                    aria-hidden="true"
                  />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Refresh materials</TooltipContent>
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
                  query.setFilterValues({ institutionId: val, courseId: "" });
                  query.reload();
                }}
                placeholder="All institutions"
                options={[{ value: "", label: "All institutions" }, ...institutions.map((i) => ({ value: i.id, label: i.name }))]}
              />
            </div>
          )}

          {courseOptions.length > 0 && (
            <div className="w-full sm:w-[170px] sm:shrink-0 xl:shrink xl:min-w-[130px]" title={courseOptions.find((c) => c.id === courseFilter)?.name}>
              <DropdownSelect
                className="h-11 text-[13px]"
                aria-label="Course filter"
                value={courseFilter}
                onValueChange={(val) => query.setFilter("courseId", val)}
                placeholder="All courses"
                options={[{ value: "", label: "All courses" }, ...courseOptions.map((c) => ({ value: c.id, label: c.name }))]}
              />
            </div>
          )}

          <div className="w-full sm:w-[160px] sm:shrink-0">
            <DropdownSelect
              className="h-11 text-[13px]"
              aria-label="Material type filter"
              value={typeFilter}
              onValueChange={(val) => query.setFilter("materialType", val)}
              placeholder="All types"
              options={TYPE_OPTIONS}
            />
          </div>

          <div className="w-full sm:w-[160px] sm:shrink-0">
            <DropdownSelect
              className="h-11 text-[13px]"
              aria-label="Material status filter"
              value={statusFilter}
              onValueChange={(val) => query.setFilter("status", val)}
              placeholder="All statuses"
              options={STATUS_OPTIONS}
            />
          </div>
        </ResponsiveFilters>
      </div>

      <DataTable
        caption="Learning Materials"
        onRowClick={(row, event) => {
          if (event && (event.ctrlKey || event.metaKey)) navigateRow(router, materialHref(row.id), event);
          else rememberAndOpen(row.id);
        }}
        rowHeight={50}
        actionsWidth={132}
        actionsMinWidth={128}
        footerClassName="min-h-[44px] px-3 py-2"
        columns={[
          {
            key: "title",
            header: "Material",
            minWidth: 220,
            flex: 2,
            cell: (row) => {
              const title = row.title ?? "";
              const type = String(row.type ?? "").toUpperCase();
              const meta = materialMeta(row);
              return (
                <div className="flex min-w-0 w-full items-center gap-2.5">
                  {type === "LINK" ? (
                    <LinkIcon className="h-[18px] w-[18px] shrink-0 text-sky-600" aria-hidden="true" />
                  ) : (
                    <FileText className="h-[18px] w-[18px] shrink-0 text-[#64748B]" aria-hidden="true" />
                  )}
                  <div className="min-w-0 flex-1">
                    <Link
                      href={materialHref(row.id)}
                      onClick={(event) => {
                        event.preventDefault();
                        rememberAndOpen(row.id);
                      }}
                      title={title}
                      className="block truncate text-[13px] font-medium leading-[18px] text-[#102747] transition-colors hover:text-[#8C4438] no-underline hover:no-underline focus:no-underline focus-visible:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
                    >
                      {title}
                    </Link>
                    {meta ? (
                      <p className="mt-0.5 truncate text-[11.5px] font-normal leading-4 text-[#64748B]">
                        {meta}
                      </p>
                    ) : null}
                  </div>
                </div>
              );
            },
          },
          {
            key: "type",
            header: "Type",
            minWidth: 80,
            maxWidth: 100,
            cell: (row) => (
              <span className="truncate text-[13px] font-normal leading-[18px] text-[#475569]">
                {row.type ? humanize(row.type) : "—"}
              </span>
            ),
          },
          {
            key: "courseName",
            header: "Course",
            minWidth: 130,
            flex: 1.1,
            cell: (row) => (
              <span className="block w-full truncate text-[13px] font-normal leading-[18px] text-[#102747]">
                {row.courseName || "—"}
              </span>
            ),
          },
          {
            key: "batchName",
            header: "Batch",
            minWidth: 120,
            flex: 1,
            cell: (row) => {
              const isCourseWide = !row.batchId;
              const label = isCourseWide ? "All batches" : row.batchName || "—";
              const institution = showInstitution && row.institutionName ? row.institutionName : "";
              return (
                <div className="w-full min-w-0 leading-tight" title={institution ? `${label} · ${institution}` : undefined}>
                  <span
                    className={`block w-full truncate text-[13px] font-normal leading-[18px] ${isCourseWide ? "text-[#64748B]" : "text-[#102747]"}`}
                  >
                    {label}
                  </span>
                  {institution ? <span className="block truncate text-[11.5px] leading-4 text-[#64748B]">{institution}</span> : null}
                </div>
              );
            },
          },
          {
            key: "status",
            header: "Status",
            minWidth: 96,
            maxWidth: 112,
            cell: (row) => {
              const key = String(row.status ?? "").toUpperCase();
              if (!key) return <span className="text-[#64748B]">—</span>;
              return (
                <Badge
                  tone={STATUS_TONE[key] ?? "neutral"}
                  className={`inline-flex h-[22px] w-fit shrink-0 items-center justify-center gap-1.5 self-center rounded-[6px] px-2 text-[12px] font-medium leading-4 ${key === "ARCHIVED" ? "bg-slate-100" : ""}`}
                >
                  <span
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${STATUS_DOT[key] ?? "bg-[#64748B]"}`}
                    aria-hidden="true"
                  />
                  {humanize(key)}
                </Badge>
              );
            },
          },
        ]}
        rows={query.rows}
        rowKey={(row) => row.id}
        loading={query.loading}
        error={query.error}
        onRetry={() => query.reload()}
        emptyTitle={hasFilters ? "No materials match your filters" : "No materials available"}
        emptyHint={
          hasFilters
            ? "Try adjusting or clearing your search and filter selections."
            : "Add a material for one of your courses or batches to share resources with trainees."
        }
        emptyIcon={FolderOpen}
        emptyAction={
          hasFilters ? (
            <Button type="button" variant="outline" size="sm" onClick={clearFilters}>
              Clear filters
            </Button>
          ) : undefined
        }
        page={query.page}
        totalPages={query.meta.totalPages}
        totalRecords={query.meta.totalRecords}
        onPage={query.setPage}
        pageSize={query.limit}
        onPageSize={query.setLimit}
        actions={(row) => {
          const showEdit = canUpdate && row.canManage;
          const showArchive = canUpdate && row.canManage && row.status !== "ARCHIVED";
          const showDelete = canDelete && row.canManage;
          const hasMenu = showEdit || showArchive || showDelete;

          return (
            <div className="flex w-full items-center justify-end gap-2 whitespace-nowrap">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => rememberAndOpen(row.id)}
                    className="h-[30px] rounded-[6px] px-2.5 text-[12px]"
                    aria-label={`View ${row.title}`}
                  >
                    <Eye className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                    View
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Open the material</TooltipContent>
              </Tooltip>

              {hasMenu ? (
                <DropdownMenu>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-[30px] w-[30px] shrink-0 rounded-[6px] text-[#64748B]"
                          aria-label={`More actions for ${row.title}`}
                        >
                          <Ellipsis className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      </DropdownMenuTrigger>
                    </TooltipTrigger>
                    <TooltipContent>More actions</TooltipContent>
                  </Tooltip>
                  <DropdownMenuContent align="end">
                    {showEdit && (
                      <DropdownMenuItem onClick={() => rememberAndGo(`${materialHref(row.id)}/edit`)}>
                        <Pencil className="mr-2 h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
                        Edit
                      </DropdownMenuItem>
                    )}
                    {showArchive && (
                      <DropdownMenuItem disabled={busy === row.id} onClick={() => setArchiveTarget(row)}>
                        <Archive className="mr-2 h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
                        Archive
                      </DropdownMenuItem>
                    )}
                    {showDelete &&
                      (row.inUse ? (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span tabIndex={0} className="block cursor-not-allowed rounded-[4px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]">
                              <DropdownMenuItem disabled className="text-red-600">
                                <Trash2 className="mr-2 h-3.5 w-3.5" aria-hidden="true" />
                                Delete
                              </DropdownMenuItem>
                            </span>
                          </TooltipTrigger>
                          <TooltipContent side="left">Trainees have already used this material. Archive it instead</TooltipContent>
                        </Tooltip>
                      ) : (
                        <DropdownMenuItem
                          disabled={busy === row.id}
                          onClick={() => setDeleteTarget(row)}
                          className="text-red-600 focus:bg-red-50 focus:text-red-600"
                        >
                          <Trash2 className="mr-2 h-3.5 w-3.5" aria-hidden="true" />
                          Delete
                        </DropdownMenuItem>
                      ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : !row.canManage ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span
                      tabIndex={0}
                      role="img"
                      aria-label="Shared material: managed by the owner"
                      className="inline-flex h-[30px] w-[30px] shrink-0 cursor-default items-center justify-center rounded-[6px] text-[#CBD5E1] hover:text-[#94A3B8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
                    >
                      <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="left" className="border border-[#E2E8F0] bg-[#F1F5F9] text-[#475569] shadow-sm">
                    Shared material: managed by the owner
                  </TooltipContent>
                </Tooltip>
              ) : (
                <span className="h-[30px] w-[30px] shrink-0" aria-hidden="true" />
              )}
            </div>
          );
        }}
      />

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onOpenChange={(next) => {
          if (!next) setArchiveTarget(null);
        }}
        title="Archive material?"
        description={`Archive "${archiveTarget?.title ?? ""}"? Trainees will no longer see it. You can reactivate it later from Edit.`}
        confirmLabel="Archive"
        busy={Boolean(archiveTarget && busy === archiveTarget.id)}
        onConfirm={confirmArchive}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(next) => {
          if (!next) setDeleteTarget(null);
        }}
        title="Delete material?"
        description={`Delete "${deleteTarget?.title ?? ""}" permanently? Its file is removed too. This cannot be undone.`}
        confirmLabel="Delete"
        variant="destructive"
        busy={Boolean(deleteTarget && busy === deleteTarget.id)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
