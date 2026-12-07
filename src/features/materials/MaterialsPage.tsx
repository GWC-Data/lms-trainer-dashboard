"use client";
import { ResponsiveFilters } from "@/components/data/ResponsiveFilters";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { useListQuery } from "@/hooks/useListQuery";
import { useAppSelector } from "@/store/hooks";
import { listAll, mutate, type Envelope } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { parseApiError } from "@/lib/apiErrors";
import { onDataChanged } from "@/lib/dataEvents";
import { deduplicatedGet } from "@/services/api/apiClient";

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

interface MaterialSummaryCounts {
  total: number;
  active: number;
  archived: number;
}

// Filters survive a visit to the material viewer: restored only when coming back from it.
const RESTORE_FLAG = "trainer.materials.restore";
const STATE_KEY = "trainer.materials.state";
const readState = <T,>(): T | null => {
  try {
    const raw = sessionStorage.getItem(STATE_KEY);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
};

const materialMeta = (row: Row): string => {
  const parts: string[] = [];
  if (row.fileName) parts.push(String(row.fileName));
  if (typeof row.sizeBytes === "number" && row.sizeBytes > 0) {
    parts.push(formatFileSize(row.sizeBytes));
  }
  if (parts.length > 0) return parts.join(" · ");
  return row.description ? String(row.description) : "";
};

export default function MaterialsPage() {
  const authUser = useAppSelector((state) => state.auth.user);
  const currentUserId = String(authUser?.id ?? "");
  const permissions = authUser?.permissions ?? [];
  const canRead = permissions.includes("material:read");
  const canCreate = permissions.includes("material:create");
  const canUpdate = permissions.includes("material:update");
  const canArchive = permissions.includes("material:delete");

  const [archiveTarget, setArchiveTarget] = useState<Row | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Row | null>(null);
  const [busy, setBusy] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const router = useRouter();
  const [institutionPick, setInstitutionPick] = useState("");
  const [coursePick, setCoursePick] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  // The trainer's authorised batches (GET /batches is scoped to their assignments): the source of institution and
  // course options, matched by id.
  const [batches, setBatches] = useState<Row[]>([]);
  const [batchesLoaded, setBatchesLoaded] = useState(false);
  const [counts, setCounts] = useState<MaterialSummaryCounts | null>(null);
  const [countsLoading, setCountsLoading] = useState(true);
  const [countsFailed, setCountsFailed] = useState(false);
  const [countsTick, setCountsTick] = useState(0);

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
    if (!canRead) return;
    let cancelled = false;
    listAll("/batches")
      .then((rows) => {
        if (!cancelled) setBatches(rows);
      })
      .catch(() => {
        if (!cancelled) setBatches([]);
      })
      .finally(() => {
        if (!cancelled) setBatchesLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [canRead]);

  // Institution -> Course. No "all" option: the first institution is selected by default.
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
  // "" = All institutions (default with 2+, also the fallback for a stale saved value); one institution is always selected.
  const institutionFilter =
    institutions.length === 1 ? institutions[0].id : institutions.some((i) => i.id === institutionPick) ? institutionPick : "";
  const showInstitution = !institutionFilter && institutions.length > 1;
  const courseOptions = useMemo(
    () =>
      Array.from(
        batches
          .filter((b) => !institutionFilter || String(b.institutionId ?? "") === institutionFilter)
          .reduce((map, b) => {
            const id = String(b.courseId ?? "");
            if (id) map.set(id, String(b.courseName ?? "Course"));
            return map;
          }, new Map<string, string>())
      )
        .map(([id, name]) => ({ id, name }))
        .sort((x, y) => x.name.localeCompare(y.name)),
    [batches, institutionFilter]
  );
  const courseFilter = courseOptions.some((c) => c.id === coursePick) ? coursePick : "";

  // Persist / restore filters around a visit to the viewer.
  const persistReady = useRef(false);
  useEffect(() => {
    try {
      if (sessionStorage.getItem(RESTORE_FLAG) === "1") {
        const saved = readState<{ institutionPick?: string; coursePick?: string; typeFilter?: string; statusFilter?: string; search?: string; page?: number }>();
        if (saved) {
          setInstitutionPick(saved.institutionPick ?? "");
          setCoursePick(saved.coursePick ?? "");
          setTypeFilter(saved.typeFilter ?? "");
          setStatusFilter(saved.statusFilter ?? "");
          if (saved.search) {
            setSearch(saved.search);
            setTerm(saved.search.trim().length >= 2 ? saved.search.trim() : "");
          }
          if (saved.page && saved.page > 1) setPage(saved.page);
        }
        window.setTimeout(() => sessionStorage.removeItem(RESTORE_FLAG), 1500);
      }
    } catch {
      /* storage unavailable: defaults */
    }
    const id = window.setTimeout(() => {
      persistReady.current = true;
    }, 50);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => onDataChanged(() => setCountsTick((n) => n + 1), "/materials"), []);

  const loadCounts = useCallback(async () => {
    if (!canRead) {
      setCountsLoading(false);
      return;
    }
    setCountsLoading(true);
    setCountsFailed(false);
    try {
      const scope = institutionFilter ? { scopeInstitutionId: institutionFilter } : {};
      const [allRes, activeRes, archivedRes] = await Promise.all([
        deduplicatedGet<Envelope<Row[]>>("/materials", { params: { page: 1, limit: 1, ...scope } }),
        deduplicatedGet<Envelope<Row[]>>("/materials", { params: { page: 1, limit: 1, status: "ACTIVE", ...scope } }),
        deduplicatedGet<Envelope<Row[]>>("/materials", { params: { page: 1, limit: 1, status: "ARCHIVED", ...scope } }),
      ]);
      const total = allRes?.pagination?.totalRecords;
      const active = activeRes?.pagination?.totalRecords;
      const archived = archivedRes?.pagination?.totalRecords;
      if (typeof total !== "number" || typeof active !== "number" || typeof archived !== "number") {
        setCountsFailed(true);
        setCounts(null);
      } else {
        setCounts({ total, active, archived });
      }
    } catch {
      setCountsFailed(true);
      setCounts(null);
    } finally {
      setCountsLoading(false);
    }
  }, [canRead, institutionFilter]);

  useEffect(() => {
    if (!batchesLoaded) return;
    void loadCounts();
  }, [loadCounts, countsTick, batchesLoaded]);

  const list = useListQuery(
    "/materials",
    {
      search: term || undefined,
      scopeInstitutionId: institutionFilter || undefined,
      courseId: courseFilter || undefined,
      materialType: typeFilter || undefined,
      status: statusFilter || undefined,
    },
    page,
    pageSize,
    canRead && batchesLoaded
  );

  const hasFilters = Boolean(term || courseFilter || typeFilter || statusFilter);

  // Filtering happens on the server before pagination; any filter change returns to page 1.
  const filterKey = `${institutionFilter}|${courseFilter}|${typeFilter}|${statusFilter}`;
  const firstKey = useRef(filterKey);
  useEffect(() => {
    if (firstKey.current === filterKey) return;
    firstKey.current = filterKey;
    setPage(1);
  }, [filterKey]);

  useEffect(() => {
    if (!persistReady.current) return;
    try {
      sessionStorage.setItem(
        STATE_KEY,
        JSON.stringify({ institutionPick, coursePick, typeFilter, statusFilter, search, page })
      );
    } catch {
      /* ignore */
    }
  }, [institutionPick, coursePick, typeFilter, statusFilter, search, page]);

  // Filters and page are saved so the list is restored when the viewer or the create/edit page returns here.
  const rememberAndGo = (href: string) => {
    try {
      sessionStorage.setItem(STATE_KEY, JSON.stringify({ institutionPick, coursePick, typeFilter, statusFilter, search, page }));
      sessionStorage.setItem(RESTORE_FLAG, "1");
    } catch {
      /* ignore */
    }
    router.push(href);
  };
  const rememberAndOpen = (id: string) => rememberAndGo(`/trainer/content/documents/${encodeURIComponent(id)}`);

  const clearFilters = () => {
    setSearch("");
    setTerm("");
    setCoursePick("");
    setTypeFilter("");
    setStatusFilter("");
    setPage(1);
  };

  const handleRefresh = () => {
    list.reload();
    setCountsTick((n) => n + 1);
  };

  // Archive = PUT status ARCHIVED: hidden from trainees, history (including trainee progress) kept.
  const confirmArchive = async () => {
    if (!archiveTarget) return;
    const targetId = String(archiveTarget.id);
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

  // DELETE /materials/:id removes the row and its stored file for good. The server refuses (409) when trainees have
  // already completed it; the menu disables Delete in that case, and this reload covers a row that went stale.
  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const targetId = String(deleteTarget.id);
    setBusy(targetId);
    try {
      await mutate("delete", `/materials/${encodeURIComponent(targetId)}`);
      toast.success("Material deleted.");
      setDeleteTarget(null);
      // The write event reloads the list and KPIs (this page subscribes to "/materials"); the explicit refresh keeps
      // them in step even if that write was served from a cached path.
      handleRefresh();
    } catch (cause) {
      toast.error(parseApiError(cause, "Unable to delete this material.").message);
      setDeleteTarget(null);
      handleRefresh();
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
                  `/trainer/content/documents/create${institutionFilter ? `?institutionId=${encodeURIComponent(institutionFilter)}` : ""}`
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

      {!countsFailed && (countsLoading || counts) && (
        <div className="grid grid-cols-1 gap-3.5 min-[480px]:grid-cols-2 lg:grid-cols-3 [&>:last-child:nth-child(odd)]:min-[480px]:max-lg:col-span-2">
          <div className="flex min-h-[78px] items-center justify-between gap-4 rounded-[8px] border border-[#E5E7EB] bg-white p-4">
            <div className="min-w-0">
              <p className="text-[12px] font-medium leading-[16px] text-[#64748B]">Total materials</p>
              {countsLoading && !counts ? (
                <Skeleton className="mt-1 h-[30px] w-14" />
              ) : (
                <p className="mt-1 text-[26px] font-semibold leading-[30px] text-[#102747] tabular-nums">
                  {counts?.total ?? 0}
                </p>
              )}
            </div>
            <FolderOpen className="h-5 w-5 shrink-0 text-[#DE896A] stroke-[1.75]" aria-hidden="true" />
          </div>

          <div className="flex min-h-[78px] items-center justify-between gap-4 rounded-[8px] border border-[#E5E7EB] bg-white p-4">
            <div className="min-w-0">
              <p className="text-[12px] font-medium leading-[16px] text-[#64748B]">Active resources</p>
              {countsLoading && !counts ? (
                <Skeleton className="mt-1 h-[30px] w-14" />
              ) : (
                <p className="mt-1 text-[26px] font-semibold leading-[30px] text-[#102747] tabular-nums">
                  {counts?.active ?? 0}
                </p>
              )}
            </div>
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 stroke-[1.75]" aria-hidden="true" />
          </div>

          <div className="flex min-h-[78px] items-center justify-between gap-4 rounded-[8px] border border-[#E5E7EB] bg-white p-4">
            <div className="min-w-0">
              <p className="text-[12px] font-medium leading-[16px] text-[#64748B]">Archived materials</p>
              {countsLoading && !counts ? (
                <Skeleton className="mt-1 h-[30px] w-14" />
              ) : (
                <p className="mt-1 text-[26px] font-semibold leading-[30px] text-[#102747] tabular-nums">
                  {counts?.archived ?? 0}
                </p>
              )}
            </div>
            <Archive className="h-5 w-5 shrink-0 text-[#64748B] stroke-[1.75]" aria-hidden="true" />
          </div>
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
            value={search}
            onChange={(e) => setSearch(e.target.value)}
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
                  onClick={handleRefresh}
                  disabled={list.loading}
                  aria-label="Refresh materials"
                >
                  <RefreshCw
                    className={`h-4 w-4 ${list.loading ? "animate-spin motion-reduce:animate-none text-[#DE896A]" : ""}`}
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
                  setInstitutionPick(val);
                  setCoursePick("");
                }}
                placeholder="All institutions"
                options={[...(institutions.length > 1 ? [{ value: "", label: "All institutions" }] : []), ...institutions.map((i) => ({ value: i.id, label: i.name }))]}
              />
            </div>
          )}

          {courseOptions.length > 0 && (
            <div className="w-full sm:w-[170px] sm:shrink-0 xl:shrink xl:min-w-[130px]" title={courseOptions.find((c) => c.id === courseFilter)?.name}>
              <DropdownSelect
                className="h-11 text-[13px]"
                aria-label="Course filter"
                value={courseFilter}
                onValueChange={setCoursePick}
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
              onValueChange={setTypeFilter}
              placeholder="All types"
              options={TYPE_OPTIONS}
            />
          </div>

          <div className="w-full sm:w-[160px] sm:shrink-0">
            <DropdownSelect
              className="h-11 text-[13px]"
              aria-label="Material status filter"
              value={statusFilter}
              onValueChange={setStatusFilter}
              placeholder="All statuses"
              options={STATUS_OPTIONS}
            />
          </div>
        </ResponsiveFilters>
      </div>

      <DataTable
        caption="Learning Materials"
        onRowClick={(row, event) => {
          const id = String(row.id);
          if (event && (event.ctrlKey || event.metaKey)) navigateRow(router, `/trainer/content/documents/${encodeURIComponent(id)}`, event);
          else rememberAndOpen(id);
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
              const title = String(row.title ?? "");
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
                      href={`/trainer/content/documents/${encodeURIComponent(String(row.id))}`}
                      onClick={(event) => {
                        event.preventDefault();
                        rememberAndOpen(String(row.id));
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
                {row.type ? humanize(String(row.type)) : "—"}
              </span>
            ),
          },
          {
            key: "courseName",
            header: "Course",
            minWidth: 130,
            flex: 1.1,
            cell: (row) => {
              const name = row.courseName ? String(row.courseName) : "—";
              return (
                <span className="block w-full truncate text-[13px] font-normal leading-[18px] text-[#102747]">
                  {name}
                </span>
              );
            },
          },
          {
            key: "batchName",
            header: "Batch",
            minWidth: 120,
            flex: 1,
            cell: (row) => {
              const isCourseWide = row.batchId == null || row.batchId === "";
              const label = isCourseWide ? "All batches" : String(row.batchName || "—");
              const institution = showInstitution && row.institutionName ? String(row.institutionName) : "";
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
        rows={list.rows}
        rowKey={(row) => String(row.id)}
        loading={list.loading}
        error={list.error}
        onRetry={handleRefresh}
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
          const isOwnBatchMaterial =
            Boolean(row.batchId) && String(row.uploadedBy ?? "") === currentUserId;
          const showEdit = canUpdate && isOwnBatchMaterial;
          const showArchive = canUpdate && isOwnBatchMaterial && row.status !== "ARCHIVED";
          const showDelete = canArchive && isOwnBatchMaterial;
          // Trainees who completed it would lose their progress; the server refuses too (409).
          const deleteBlocked = Number(row.progressCount ?? 0) > 0;
          const hasMenu = showEdit || showArchive || showDelete;

          return (
            <div className="flex w-full items-center justify-end gap-2 whitespace-nowrap">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => rememberAndOpen(String(row.id))}
                    className="h-[30px] rounded-[6px] px-2.5 text-[12px]"
                    aria-label={`View ${String(row.title)}`}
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
                          aria-label={`More actions for ${String(row.title)}`}
                        >
                          <Ellipsis className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      </DropdownMenuTrigger>
                    </TooltipTrigger>
                    <TooltipContent>More actions</TooltipContent>
                  </Tooltip>
                  <DropdownMenuContent align="end">
                    {showEdit && (
                      <DropdownMenuItem
                        onClick={() =>
                          rememberAndGo(`/trainer/content/documents/${encodeURIComponent(String(row.id))}/edit`)
                        }
                      >
                        <Pencil className="mr-2 h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
                        Edit
                      </DropdownMenuItem>
                    )}
                    {showArchive && (
                      <DropdownMenuItem disabled={busy === String(row.id)} onClick={() => setArchiveTarget(row)}>
                        <Archive className="mr-2 h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
                        Archive
                      </DropdownMenuItem>
                    )}
                    {showDelete &&
                      (deleteBlocked ? (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            {/* A disabled item takes no pointer events, so the span carries the hover for the tooltip. */}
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
                          disabled={busy === String(row.id)}
                          onClick={() => setDeleteTarget(row)}
                          className="text-red-600 focus:bg-red-50 focus:text-red-600"
                        >
                          <Trash2 className="mr-2 h-3.5 w-3.5" aria-hidden="true" />
                          Delete
                        </DropdownMenuItem>
                      ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : !isOwnBatchMaterial ? (
                // No actions on shared / someone else's material: say why instead of leaving an unexplained gap.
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
        description={`Archive "${String(archiveTarget?.title ?? "")}"? Trainees will no longer see it. You can reactivate it later from Edit.`}
        confirmLabel="Archive"
        busy={Boolean(archiveTarget && busy === String(archiveTarget.id))}
        onConfirm={confirmArchive}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(next) => {
          if (!next) setDeleteTarget(null);
        }}
        title="Delete material?"
        description={`Delete "${String(deleteTarget?.title ?? "")}" permanently? Its file is removed too. This cannot be undone.`}
        confirmLabel="Delete"
        variant="destructive"
        busy={Boolean(deleteTarget && busy === String(deleteTarget.id))}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
