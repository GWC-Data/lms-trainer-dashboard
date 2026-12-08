"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Boxes, Building2, Globe, Lock, MoreHorizontal, Plus, RefreshCw, SearchX, Users } from "lucide-react";
import { toast } from "sonner";
import { ResponsiveFilters } from "@/components/data/ResponsiveFilters";
import { navigateRow } from "@/lib/navigateRow";
import { SharedDataGrid, type SharedGridColumn } from "@/components/data/SharedDataGrid";
import { PageHeader } from "@/components/layouts/PageHeader";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/Input";
import { DropdownSelect } from "@/components/ui/Select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { listAll, mutate } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { apiErrorMessage, parseApiError } from "@/lib/apiErrors";
import { isBatchCancelled } from "@/lib/batchStatus";
import { onDataChanged } from "@/lib/dataEvents";
import { useAppSelector } from "@/store/hooks";
import {
  CustomizeModuleDialog,
  HideModuleDialog,
  ResetModuleDialog,
  useCourseBatches,
} from "./ModuleOverrideDialogs";
import {
  SHARED_TOOLTIP,
  isCustomisedCopy,
  isSharedModule,
  moduleBadgeKind,
  resettableBatches,
  toBatchRefs,
  type BatchRef,
} from "./moduleOverrides";
import styles from "./ModulesView.module.css";

type RowAction = "edit" | "hide" | "reset" | "delete";

const BADGE_TEXT = { admin: "Admin version", customised: "Customised for this batch", trainer: "Trainer created" } as const;
const chip = "inline-flex max-w-full items-center rounded-[5px] px-2 py-0.5 text-[11.5px] font-medium leading-4";

/** Opens the dialog for one row action; the trainer's batches of the row's course load only while it is open. */
function RowActionDialogs({
  state,
  scopeBatchId,
  institutionId,
  onClose,
}: {
  state: { row: Row; action: RowAction } | null;
  scopeBatchId: string;
  /** Institution the list is filtered to ("" = All): only that institution's batches are preselected in the dialogs. */
  institutionId: string;
  onClose: () => void;
}) {
  const action = state?.action ?? null;
  const open = Boolean(state);
  const last = useRef<{ row: Row; action: RowAction } | null>(null);
  if (state) last.current = state;
  const shown = state ?? last.current;
  const { batches, loading } = useCourseBatches(String(shown?.row.courseId ?? ""), open && (action === "edit" || action === "hide"));
  const [deleting, setDeleting] = useState(false);
  if (!shown) return null;

  const resetBatches: BatchRef[] = resettableBatches(shown.row).filter((b) => !scopeBatchId || b.batchId === scopeBatchId);
  // A customised copy is one batch's module: removing it only concerns that batch.
  const hideBatches: BatchRef[] = isCustomisedCopy(shown.row)
    ? [{ batchId: String(shown.row.batchId), batchName: String(shown.row.batchName ?? "Batch") }]
    : batches;
  const close = (next: boolean) => {
    if (!next) onClose();
  };

  return (
    <>
      <CustomizeModuleDialog open={open && action === "edit"} onOpenChange={close} module={shown.row} batches={batches} loading={loading} preselectInstitutionId={institutionId} onDone={onClose} />
      <HideModuleDialog open={open && action === "hide"} onOpenChange={close} module={shown.row} batches={hideBatches} loading={loading && !isCustomisedCopy(shown.row)} preselectInstitutionId={institutionId} onDone={onClose} />
      <ResetModuleDialog open={open && action === "reset"} onOpenChange={close} module={shown.row} batches={resetBatches} preselectInstitutionId={institutionId} onDone={onClose} />
      <ConfirmDialog
        open={open && action === "delete"}
        onOpenChange={close}
        title="Delete module"
        description={`Delete ${String(shown.row.title ?? "module")}? This cannot be undone.`}
        confirmLabel="Delete"
        variant="destructive"
        busy={deleting}
        onConfirm={async () => {
          if (deleting) return;
          setDeleting(true);
          try {
            await mutate("delete", `/modules/${encodeURIComponent(String(shown.row.id))}`);
            toast.success("Module deleted.");
            onClose();
          } catch (cause) {
            toast.error(apiErrorMessage(cause, "Could not delete module."));
          } finally {
            setDeleting(false);
          }
        }}
      />
    </>
  );
}

const ALL_COURSES = "ALL";
const ALL_SCOPES = "ALL";
const MODULE_FETCH_BATCH_SIZE = 6;
const INSTITUTION_STORAGE_KEY = "trainer.modules.institutionId";

const moduleHref = (row: Row) =>
  `/trainer/content/modules/${encodeURIComponent(String(row.id))}`;

const readStoredInstitution = (): string => {
  try {
    return sessionStorage.getItem(INSTITUTION_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
};

const writeStoredInstitution = (institutionId: string) => {
  try {
    if (institutionId) sessionStorage.setItem(INSTITUTION_STORAGE_KEY, institutionId);
    else sessionStorage.removeItem(INSTITUTION_STORAGE_KEY);
  } catch {
    /* ignore storage errors */
  }
};

export function ModulesPage() {
  const router = useRouter();
  const permissions = useAppSelector((state) => state.auth.user?.permissions ?? []);
  const canReadModules = permissions.includes("module:read");
  const canReadCourses = permissions.includes("course:read");
  const canReadBatches = permissions.includes("batch:read");
  const canCreateModules = permissions.includes("module:create");
  const canUpdateModules = permissions.includes("module:update");
  const canDeleteModules = permissions.includes("module:delete");
  const currentUserId = String(useAppSelector((state) => state.auth.user?.id ?? ""));
  const [rowAction, setRowAction] = useState<{ row: Row; action: RowAction } | null>(null);
  const [batchModules, setBatchModules] = useState<Row[] | null>(null);

  const [courses, setCourses] = useState<Row[]>([]);
  const [batches, setBatches] = useState<Row[]>([]);
  const [allModules, setAllModules] = useState<Row[]>([]);

  const [institutionPick, setInstitutionPick] = useState<string>(() => readStoredInstitution());
  const [coursePick, setCoursePick] = useState(ALL_COURSES);
  const [scopePick, setScopePick] = useState(ALL_SCOPES);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [coursesLoading, setCoursesLoading] = useState(true);
  const [modulesLoading, setModulesLoading] = useState(false);
  const [coursesError, setCoursesError] = useState("");
  const [modulesError, setModulesError] = useState("");
  const [reloadNonce, setReloadNonce] = useState(0);
  const forceNextFetchRef = useRef(false);

  useEffect(() => {
    const bump = () => {
      forceNextFetchRef.current = true;
      setReloadNonce((n) => n + 1);
    };
    const offCourses = onDataChanged(bump, "/courses");
    const offModules = onDataChanged(bump, "/modules");
    const offBatches = onDataChanged(bump, "/batches");
    return () => {
      offCourses();
      offModules();
      offBatches();
    };
  }, []);

  useEffect(() => {
    if (!canReadModules || !canReadCourses) {
      setCourses([]);
      setBatches([]);
      setAllModules([]);
      setCoursesLoading(false);
      setModulesLoading(false);
      return;
    }

    let cancelled = false;
    const force = forceNextFetchRef.current;
    forceNextFetchRef.current = false;

    setCoursesLoading(true);
    setCoursesError("");
    setModulesError("");

    const loadBatches = canReadBatches
      ? listAll("/batches", {}, force).catch(() => [])
      : Promise.resolve([]);

    Promise.all([listAll("/courses", {}, force), loadBatches])
      .then(async ([courseRows, batchRows]) => {
        if (cancelled) return;
        const activeBatches = batchRows.filter((b) => !isBatchCancelled(b));
        setCourses(courseRows);
        setBatches(activeBatches);

        if (courseRows.length === 0) {
          setAllModules([]);
          return;
        }

        setModulesLoading(true);
        try {
          const collectedById = new Map<string, Row>();
          for (let i = 0; i < courseRows.length; i += MODULE_FETCH_BATCH_SIZE) {
            const chunk = courseRows.slice(i, i + MODULE_FETCH_BATCH_SIZE);
            const batchResults = await Promise.all(
              chunk.map(async (course) => {
                const cId = String(course.id);
                const cName = String(course.name ?? "—");
                const rows = await listAll(
                  `/courses/${encodeURIComponent(cId)}/modules`,
                  {},
                  force
                );
                return rows.map((mod): Row => ({
                  ...mod,
                  courseId: mod.courseId ? String(mod.courseId) : cId,
                  courseName: cName,
                }));
              })
            );
            for (const list of batchResults) {
              for (const mod of list) {
                const modId = String(mod.id ?? "");
                if (modId && !collectedById.has(modId)) {
                  collectedById.set(modId, mod);
                }
              }
            }
          }
          if (!cancelled) setAllModules(Array.from(collectedById.values()));
        } catch (cause) {
          if (!cancelled) {
            setAllModules([]);
            setModulesError(parseApiError(cause, "Unable to load modules.").message);
          }
        } finally {
          if (!cancelled) setModulesLoading(false);
        }
      })
      .catch((cause) => {
        if (!cancelled) {
          setCourses([]);
          setBatches([]);
          setAllModules([]);
          setCoursesError(parseApiError(cause, "Unable to load courses.").message);
        }
      })
      .finally(() => {
        if (!cancelled) setCoursesLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [canReadModules, canReadCourses, canReadBatches, reloadNonce]);

  // Authorized institutions derived dynamically from assigned batches; selects first eligible institution.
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

  // "" = All institutions (default with 2+, and the fallback for a stale saved value); one institution is always selected.
  const institutionFilter =
    institutions.length === 1
      ? institutions[0].id
      : institutions.some((i) => i.id === institutionPick)
      ? institutionPick
      : "";
  const showInstitution = !institutionFilter && institutions.length > 1;
  // Batch id -> institution name, so a batch-scoped module can say which institution its batch belongs to.
  const batchInstitution = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of batches) if (b.id && b.institutionName) map.set(String(b.id), String(b.institutionName));
    return map;
  }, [batches]);

  useEffect(() => {
    if (institutions.length > 0) writeStoredInstitution(institutionFilter);
  }, [institutionFilter, institutions.length]);

  const institutionCourses = useMemo(() => {
    const sorted = [...courses].sort((a, b) =>
      String(a.name ?? "").localeCompare(String(b.name ?? ""))
    );
    if (institutions.length === 0 || !institutionFilter) return sorted;

    const allowedCourseIds = new Set<string>();
    for (const b of batches) {
      if (String(b.institutionId ?? "") !== institutionFilter) continue;
      const cId = String(b.courseId ?? "");
      if (cId) allowedCourseIds.add(cId);
    }
    return sorted.filter((c) => allowedCourseIds.has(String(c.id)));
  }, [courses, batches, institutions.length, institutionFilter]);

  const institutionCourseIdSet = useMemo(
    () => new Set(institutionCourses.map((c) => String(c.id))),
    [institutionCourses]
  );

  const courseFilter =
    coursePick === ALL_COURSES || institutionCourseIdSet.has(coursePick)
      ? coursePick
      : ALL_COURSES;

  const scopeBatches = useMemo(
    () =>
      batches
        .filter((b) => {
          if (institutionFilter && String(b.institutionId ?? "") !== institutionFilter) return false;
          if (courseFilter !== ALL_COURSES && String(b.courseId ?? "") !== courseFilter) return false;
          return true;
        })
        .sort((a, b) => String(a.name ?? "").localeCompare(String(b.name ?? ""))),
    [batches, institutionFilter, courseFilter]
  );

  const scopeFilter =
    scopePick === ALL_SCOPES || scopeBatches.some((b) => String(b.id) === scopePick)
      ? scopePick
      : ALL_SCOPES;

  // With one batch chosen the list is that batch's EFFECTIVE view (admin version, its own copy, its own modules and,
  // greyed, the admin modules it removed) instead of the raw rows of the course.
  const scopeBatch = useMemo(() => batches.find((b) => String(b.id) === scopeFilter) ?? null, [batches, scopeFilter]);
  useEffect(() => {
    if (!scopeBatch || !canReadModules) {
      setBatchModules(null);
      return;
    }
    let cancelled = false;
    const courseId = String(scopeBatch.courseId ?? "");
    const course = courses.find((c) => String(c.id) === courseId);
    listAll(`/courses/${encodeURIComponent(courseId)}/modules`, { batchId: String(scopeBatch.id), includeHidden: "true" }, reloadNonce > 0)
      .then((rows) => {
        if (!cancelled) setBatchModules(rows.map((mod): Row => ({ ...mod, courseId, courseName: String(course?.name ?? "—") })));
      })
      .catch((cause) => {
        if (!cancelled) {
          setBatchModules([]);
          setModulesError(parseApiError(cause, "Unable to load modules.").message);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [scopeBatch, courses, canReadModules, reloadNonce]);

  const searchTerm = search.trim().toLowerCase();

  // Filter strictly before pagination while preserving shared + batch-specific visibility.
  const filteredModules = useMemo(() => {
    const list = (scopeBatch && batchModules ? batchModules : allModules).filter((mod) => {
      const modCourseId = String(mod.courseId ?? "");
      if (institutions.length > 0 && !institutionCourseIdSet.has(modCourseId)) {
        return false;
      }
      if (courseFilter !== ALL_COURSES && modCourseId !== courseFilter) {
        return false;
      }
      const modBatchId = String(mod.batchId ?? "");
      if (scopeFilter !== ALL_SCOPES && modBatchId && modBatchId !== scopeFilter) return false;
      if (
        modBatchId &&
        institutionFilter &&
        !batches.some(
          (b) => String(b.id) === modBatchId && String(b.institutionId ?? "") === institutionFilter
        )
      ) {
        return false;
      }
      if (searchTerm) {
        const title = String(mod.title ?? "").toLowerCase();
        const desc = String(mod.description ?? "").toLowerCase();
        if (!title.includes(searchTerm) && !desc.includes(searchTerm)) {
          return false;
        }
      }
      return true;
    });

    return list.sort((a, b) => {
      const courseCmp = String(a.courseName ?? "").localeCompare(String(b.courseName ?? ""));
      if (courseCmp !== 0) return courseCmp;
      const scopeCmp = Number(Boolean(a.batchId)) - Number(Boolean(b.batchId));
      if (scopeCmp !== 0) return scopeCmp;
      const batchCmp = String(a.batchName ?? "").localeCompare(String(b.batchName ?? ""));
      if (batchCmp !== 0) return batchCmp;
      return Number(a.sequence ?? 0) - Number(b.sequence ?? 0);
    });
  }, [
    allModules,
    batchModules,
    scopeBatch,
    batches,
    institutionFilter,
    institutions.length,
    institutionCourseIdSet,
    courseFilter,
    scopeFilter,
    searchTerm,
  ]);

  const totalRecords = filteredModules.length;
  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedModules = useMemo(
    () => filteredModules.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filteredModules, safePage, pageSize]
  );

  const selectedCourse = useMemo(
    () =>
      courseFilter === ALL_COURSES
        ? null
        : institutionCourses.find((c) => String(c.id) === courseFilter) ?? null,
    [institutionCourses, courseFilter]
  );

  const moduleColumns = useMemo<SharedGridColumn<Row>[]>(
    () => [
      {
        key: "sequence",
        header: "Order",
        align: "center",
        width: 68,
        minWidth: 64,
        maxWidth: 74,
        headerClass: "[&_.ag-header-cell-label]:justify-center [&_.ag-header-cell-label]:text-center",
        cell: (row) => (
          <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-[5px] bg-[#F8FAFC] px-1.5 text-[12.5px] font-semibold tabular-nums text-[#64748B]">
            {row.sequence == null || row.sequence === "" ? "—" : String(Number(row.sequence))}
          </span>
        ),
      },
      {
        key: "title",
        header: "Module",
        minWidth: 235,
        flex: 2.8,
        tooltipValue: (row) => {
          const title = row.title ? String(row.title) : "Untitled module";
          const desc = row.description ? String(row.description).trim() : "";
          return desc ? `${title} — ${desc}` : title;
        },
        cell: (row) => {
          const title = row.title ? String(row.title) : "Untitled module";
          const desc = row.description ? String(row.description).trim() : "";
          return (
            <Link
              href={moduleHref(row)}
              className="group flex w-full min-w-0 items-center gap-3 rounded-[6px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
            >
              <span
                aria-hidden="true"
                className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[7px] border border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]"
              >
                <Boxes className="h-4 w-4 stroke-[1.75]" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13.5px] font-semibold leading-[18px] text-[#142B49] transition-colors duration-150 group-hover:text-[#8C4438]">
                  {title}
                </p>
                {desc && (
                  <p className="mt-0.5 truncate text-[12px] font-normal leading-4 text-[#64748B]">
                    {desc}
                  </p>
                )}
              </div>
            </Link>
          );
        },
      },
      {
        key: "courseName",
        header: "Course",
        minWidth: 130,
        flex: 1.2,
        tooltipValue: (row) => (row.courseName ? String(row.courseName) : undefined),
        cell: (row) => {
          const text = row.courseName ? String(row.courseName) : "—";
          return (
            <span
              className={`block w-full truncate text-[13px] font-medium ${
                text === "—" ? "text-[#64748B]" : "text-[#334155]"
              }`}
            >
              {text}
            </span>
          );
        },
      },
      {
        key: "batchName",
        header: "Scope",
        minWidth: 150,
        flex: 1.1,
        tooltipValue: (row) =>
          row.batchId
            ? `Batch-specific: ${String(row.batchName ?? "")}${showInstitution && batchInstitution.get(String(row.batchId)) ? ` · ${batchInstitution.get(String(row.batchId))}` : ""}`
            : "Shared across all batches",
        cell: (row) =>
          row.batchId ? (
            <span className="inline-flex max-w-full items-center gap-1.5 rounded-[5px] border border-[#F5D0C5] bg-[#FDF3F0] px-2 py-0.5 text-[12px] font-medium text-[#8C4438]">
              <Users className="h-3 w-3 shrink-0 text-[#DE896A]" aria-hidden="true" />
              <span className="truncate">
                {String(row.batchName ?? "Batch")}
                {showInstitution && batchInstitution.get(String(row.batchId)) ? ` · ${batchInstitution.get(String(row.batchId))}` : ""}
              </span>
            </span>
          ) : (
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="inline-flex max-w-full items-center gap-1.5 rounded-[5px] border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[12px] font-medium text-[#475569]">
                  <Globe className="h-3 w-3 shrink-0 text-[#64748B]" aria-hidden="true" />
                  <span className="truncate">Shared · All batches</span>
                  <Lock className="h-3 w-3 shrink-0 text-[#64748B]" aria-label="Shared curriculum" />
                </span>
              </TooltipTrigger>
              <TooltipContent>{SHARED_TOOLTIP}</TooltipContent>
            </Tooltip>
          ),
      },
      {
        key: "version",
        header: "Version",
        minWidth: 175,
        flex: 1.3,
        tooltipValue: (row) => {
          const customised = toBatchRefs(row.customisedBatches).map((b) => b.batchName);
          const hidden = toBatchRefs(row.hiddenBatches).map((b) => b.batchName);
          return [
            customised.length ? `Customised in: ${customised.join(", ")}` : "",
            hidden.length ? `Hidden in: ${hidden.join(", ")}` : "",
          ]
            .filter(Boolean)
            .join(" · ") || undefined;
        },
        cell: (row) => {
          const kind = moduleBadgeKind(row);
          const customised = toBatchRefs(row.customisedBatches).map((b) => b.batchName);
          const hidden = toBatchRefs(row.hiddenBatches).map((b) => b.batchName);
          return (
            <div className="flex w-full min-w-0 flex-wrap items-center gap-1">
              {row.isHiddenForBatch ? (
                <span className={`${chip} bg-[#F1F5F9] text-[#475569]`}>Removed from this batch</span>
              ) : (
                <span className={`${chip} ${kind === "admin" ? "border border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]" : "border border-[#F5D0C5] bg-[#FDF3F0] text-[#8C4438]"}`}>
                  {BADGE_TEXT[kind]}
                </span>
              )}
              {customised.length > 0 && (
                <span className={`${chip} bg-[#FDF3F0] text-[#8C4438]`}>
                  <span className="truncate">Customised in: {customised.join(", ")}</span>
                </span>
              )}
              {hidden.length > 0 && (
                <span className={`${chip} bg-[#F1F5F9] text-[#475569]`}>
                  <span className="truncate">Hidden in: {hidden.join(", ")}</span>
                </span>
              )}
            </div>
          );
        },
      },
      {
        key: "durationHours",
        header: "Duration",
        align: "right",
        width: 96,
        minWidth: 88,
        maxWidth: 112,
        headerClass: "ag-right-aligned-header",
        cell: (row) => {
          if (row.durationHours == null || row.durationHours === "") {
            return <span className="text-[13px] text-[#64748B]">—</span>;
          }
          const hrs = Number(row.durationHours);
          if (!Number.isFinite(hrs)) {
            return <span className="text-[13px] text-[#64748B]">—</span>;
          }
          return (
            <span className="text-[13px] font-medium tabular-nums text-[#64748B]">
              {hrs} {hrs === 1 ? "hr" : "hrs"}
            </span>
          );
        },
      },
    ],
    [showInstitution, batchInstitution]
  );

  if (!canReadModules) {
    return (
      <div
        role="alert"
        className="rounded-[8px] border border-[#E5E7EB] bg-white p-6 text-sm text-[#142B49]"
      >
        Your account does not have access to modules.
      </div>
    );
  }

  const isLoading = coursesLoading || modulesLoading;
  const noAssignedCourses = !coursesLoading && !coursesError && courses.length === 0;
  const activeError = coursesError || modulesError;
  const hasSearchOrCourseFilter =
    Boolean(searchTerm) || courseFilter !== ALL_COURSES || scopeFilter !== ALL_SCOPES;

  const handleRefresh = () => {
    forceNextFetchRef.current = true;
    setReloadNonce((n) => n + 1);
  };

  const clearFilters = () => {
    setSearch("");
    setCoursePick(ALL_COURSES);
    setScopePick(ALL_SCOPES);
    setPage(1);
  };

  const activeInstitutionName =
    institutions.find((i) => i.id === institutionFilter)?.name ?? "";

  // Order: Search -> Institution -> Course -> Batch -> Refresh
  const toolbar = (
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center xl:flex-nowrap">
      <div className="w-full min-w-0 sm:w-auto sm:min-w-[220px] sm:flex-1">
        <label htmlFor="modules-search" className="sr-only">
          Search modules
        </label>
        <Input
          id="modules-search"
          type="search"
          placeholder="Search modules..."
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
          className="h-11 max-sm:min-h-11 rounded-[6px] text-[13px]"
        />
      </div>

      <ResponsiveFilters
        activeCount={[courseFilter !== ALL_COURSES, scopeFilter !== ALL_SCOPES].filter(Boolean).length}
        trailing={
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={handleRefresh}
                disabled={isLoading}
                aria-label="Refresh modules"
                className="ml-auto h-11 w-11 max-sm:h-11 max-sm:w-11 shrink-0 rounded-[6px]"
              >
                <RefreshCw
                  className={`h-4 w-4 text-[#64748B] ${
                    isLoading ? "animate-spin text-[#DE896A] motion-reduce:animate-none" : ""
                  }`}
                  aria-hidden="true"
                />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Refresh modules</TooltipContent>
          </Tooltip>
        }
      >
        {institutions.length > 1 ? (
          <div className="w-full sm:w-[220px] sm:shrink-0 xl:shrink xl:min-w-[150px]" title={activeInstitutionName}>
            <DropdownSelect
              aria-label="Institution filter"
              value={institutionFilter}
              onValueChange={(nextInst) => {
                setInstitutionPick(nextInst);
                setCoursePick(ALL_COURSES);
                setScopePick(ALL_SCOPES);
                setPage(1);
              }}
              placeholder="All institutions"
              options={[{ value: "", label: "All institutions" }, ...institutions.map((i) => ({ value: i.id, label: i.name }))]}
              className="h-11 max-sm:min-h-11 rounded-[6px] bg-white text-[13px]"
            />
          </div>
        ) : institutions.length === 1 ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <div
                aria-label="Institution"
                className="flex h-11 w-full items-center gap-2 rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-[13px] font-medium text-[#142B49] max-sm:min-h-11 sm:w-auto sm:min-w-[230px] sm:max-w-[360px]"
              >
                <Building2 className="h-3.5 w-3.5 shrink-0 text-[#DE896A]" aria-hidden="true" />
                <span className="truncate">{activeInstitutionName}</span>
              </div>
            </TooltipTrigger>
            <TooltipContent>{activeInstitutionName}</TooltipContent>
          </Tooltip>
        ) : null}

        <div
          className="w-full sm:w-[170px] sm:shrink-0 xl:shrink xl:min-w-[130px]"
          title={selectedCourse ? String(selectedCourse.name ?? "") : undefined}
        >
          <DropdownSelect
            id="m-course-select"
            aria-label="Course filter"
            value={courseFilter}
            onValueChange={(nextId) => {
              setCoursePick(nextId);
              setScopePick(ALL_SCOPES);
              setPage(1);
            }}
            disabled={coursesLoading || institutionCourses.length === 0}
            placeholder={
              coursesLoading
                ? "Loading courses…"
                : institutionCourses.length === 0
                  ? "No courses"
                  : "All courses"
            }
            options={[
              { value: ALL_COURSES, label: "All courses" },
              ...institutionCourses.map((c) => ({
                value: String(c.id),
                label: String(c.name ?? "Course"),
                description: c.code ? String(c.code) : undefined,
              })),
            ]}
            className="h-11 max-sm:min-h-11 rounded-[6px] bg-white text-[13px]"
          />
        </div>

        <div className="w-full sm:w-[170px] sm:shrink-0 xl:shrink xl:min-w-[130px]">
          <DropdownSelect
            id="m-batch-select"
            aria-label="Batch filter"
            value={scopeFilter}
            onValueChange={(next) => {
              setScopePick(next);
              setPage(1);
            }}
            disabled={coursesLoading || scopeBatches.length === 0}
            placeholder="All batches"
            options={[
              { value: ALL_SCOPES, label: "All batches" },
              ...scopeBatches.map((b) => ({
                value: String(b.id),
                label: String(b.name ?? "Batch"),
                description: b.code ? String(b.code) : undefined,
              })),
            ]}
            className="h-11 max-sm:min-h-11 rounded-[6px] bg-white text-[13px]"
          />
        </div>
      </ResponsiveFilters>
    </div>
  );

  const emptyModulesTitle = hasSearchOrCourseFilter
    ? "No matching modules"
    : "No modules available";
  const emptyModulesHint = hasSearchOrCourseFilter
    ? "Try adjusting your search or clearing the active filters."
    : selectedCourse
      ? `No modules are available for ${String(selectedCourse.name ?? "this course")} yet.`
      : "Modules for your assigned courses will appear here once published.";

  const emptyState = (
    <div className="p-4">
      <div className="flex min-h-[192px] flex-col items-center justify-center rounded-[8px] border border-dashed border-[#E2E8F0] bg-[#F8FAFC]/70 px-6 py-8 text-center">
        <span className="flex h-11 w-11 items-center justify-center rounded-[10px] border border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]">
          {hasSearchOrCourseFilter ? (
            <SearchX className="h-5 w-5 stroke-[1.75]" aria-hidden="true" />
          ) : (
            <Boxes className="h-5 w-5 stroke-[1.75]" aria-hidden="true" />
          )}
        </span>
        <p className="mt-3 text-[14.5px] font-semibold leading-5 text-[#142B49]">{emptyModulesTitle}</p>
        <p className="mt-1.5 max-w-md text-[13px] font-normal leading-[18px] text-[#64748B]">
          {emptyModulesHint}
        </p>
        {hasSearchOrCourseFilter && (
          <div className="mt-4">
            <Button variant="outline" size="sm" onClick={clearFilters}>
              Clear filters
            </Button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className={`${styles.pageEnter} space-y-4 pb-4`}>
      <PageHeader
        title={<span className="text-[#142B49]">Modules</span>}
        subtitle="Explore course modules and their learning resources."
        action={
          canReadCourses && canCreateModules && canReadBatches ? (
            <Button
              type="button"
              onClick={() => {
                const params = new URLSearchParams();
                if (institutionFilter) params.set("institutionId", institutionFilter);
                if (courseFilter !== ALL_COURSES) params.set("courseId", courseFilter);
                if (scopeFilter !== ALL_SCOPES) params.set("batchId", scopeFilter);
                const query = params.toString();
                router.push(`/trainer/content/modules/create${query ? `?${query}` : ""}`);
              }}
              disabled={coursesLoading || courses.length === 0}
              className="h-9 gap-1.5 rounded-[6px] px-3.5 text-[13px] font-medium"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add module
            </Button>
          ) : undefined
        }
      />

      {noAssignedCourses ? (
        <div className="flex min-h-[200px] flex-col items-center justify-center rounded-[8px] border border-[#E5E7EB] bg-white p-6 text-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-[10px] border border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]">
            <Boxes className="h-[22px] w-[22px] stroke-[1.75]" aria-hidden="true" />
          </span>
          <p className="mt-3 text-[15px] font-semibold leading-5 text-[#142B49]">
            No assigned courses
          </p>
          <p className="mt-1.5 max-w-md text-[13px] font-normal leading-[18px] text-[#64748B]">
            Courses appear here once you are assigned to at least one course.
          </p>
        </div>
      ) : (
        <SharedDataGrid
          caption="Modules"
          columns={moduleColumns}
          rows={pagedModules}
          rowKey={(row) => String(row.id)}
          headerHeight={40}
          rowHeight={56}
          toolbar={toolbar}
          loading={isLoading}
          error={activeError}
          onRetry={handleRefresh}
          emptyTitle={emptyModulesTitle}
          emptyHint={emptyModulesHint}
          emptyIcon={Boxes}
          emptyState={emptyState}
          onRowClick={(row, event) => navigateRow(router, moduleHref(row), event)}
          containerClassName="[&_.ag-header-cell-label]:text-[12.5px] [&_.ag-header-cell-label]:font-medium [&_.ag-header-cell-text]:text-[12.5px] [&_.ag-header-cell-text]:font-medium [&_.ag-row:hover]:!bg-[#FDF8F6]/70"
          footerClassName="py-2 text-[12px]"
          actionsWidth={140}
          actionsMinWidth={130}
          actionsMaxWidth={150}
          actionsHeaderClass="ag-right-aligned-header"
          actions={(row) => {
            const shared = isSharedModule(row);
            const copy = isCustomisedCopy(row);
            const own = !shared && !copy && String(row.createdBy ?? "") === currentUserId;
            const hidden = Boolean(row.isHiddenForBatch);
            const canEdit = canUpdateModules && !hidden && (shared || copy ? true : own);
            const canRemove = canDeleteModules && !hidden && (shared || copy ? true : own);
            const canReset =
              canUpdateModules &&
              resettableBatches(row).filter((b) => !scopeFilter || scopeFilter === ALL_SCOPES || b.batchId === scopeFilter).length > 0;
            const label = String(row.title ?? "");
            return (
              <div className="flex items-center justify-end gap-0.5">
                <Button
                  asChild
                  variant="ghost"
                  size="sm"
                  className="group h-[30px] rounded-[6px] px-2.5 text-[12.5px] font-medium text-[#8C4438] transition-colors duration-150 hover:bg-[#FDF3F0] hover:text-[#3F1C16] focus-visible:ring-2 focus-visible:ring-[#DE896A]"
                >
                  <Link href={moduleHref(row)} aria-label={`Open module ${label}`}>
                    <span>Open</span>
                    <ArrowRight
                      className="ml-1 h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none"
                      aria-hidden="true"
                    />
                  </Link>
                </Button>
                {(canEdit || canRemove || canReset) && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`More actions for ${label}`}
                        onClick={(event) => event.stopPropagation()}
                        className="h-[30px] w-[30px] rounded-[6px] text-[#64748B] max-sm:h-11 max-sm:w-11"
                      >
                        <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" onClick={(event) => event.stopPropagation()}>
                      {canEdit && (
                        <DropdownMenuItem
                          onSelect={() =>
                            shared
                              ? setRowAction({ row, action: "edit" })
                              : router.push(`${moduleHref(row)}/edit`)
                          }
                        >
                          Edit
                        </DropdownMenuItem>
                      )}
                      {canRemove && (
                        <DropdownMenuItem
                          onSelect={() => setRowAction({ row, action: shared || copy ? "hide" : "delete" })}
                          className="text-red-600 focus:text-red-700"
                        >
                          Remove
                        </DropdownMenuItem>
                      )}
                      {canReset && (canEdit || canRemove) && <DropdownMenuSeparator />}
                      {canReset && (
                        <DropdownMenuItem onSelect={() => setRowAction({ row, action: "reset" })}>
                          Reset to admin version
                        </DropdownMenuItem>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </div>
            );
          }}
          page={safePage}
          totalPages={totalPages}
          totalRecords={totalRecords}
          onPage={setPage}
          pageSize={pageSize}
          onPageSize={(size) => {
            setPageSize(size);
            setPage(1);
          }}
        />
      )}
      <RowActionDialogs
        state={rowAction}
        scopeBatchId={scopeFilter === ALL_SCOPES ? "" : scopeFilter}
        institutionId={institutionFilter}
        onClose={() => setRowAction(null)}
      />
    </div>
  );
}
