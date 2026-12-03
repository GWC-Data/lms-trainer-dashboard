"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Boxes, Building2, Globe, Plus, RefreshCw, SearchX, Users } from "lucide-react";
import { ResponsiveFilters } from "@/components/data/ResponsiveFilters";
import { SharedDataGrid, type SharedGridColumn } from "@/components/data/SharedDataGrid";
import { PageHeader } from "@/components/layouts/PageHeader";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { DropdownSelect } from "@/components/ui/Select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { listAll } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { parseApiError } from "@/lib/apiErrors";
import { isBatchCancelled } from "@/lib/batchStatus";
import { onDataChanged } from "@/lib/dataEvents";
import { useAppSelector } from "@/store/hooks";
import styles from "./ModulesView.module.css";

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

  const institutionFilter = institutions.some((i) => i.id === institutionPick)
    ? institutionPick
    : institutions[0]?.id ?? "";

  useEffect(() => {
    if (institutionFilter) writeStoredInstitution(institutionFilter);
  }, [institutionFilter]);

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

  const searchTerm = search.trim().toLowerCase();

  // Filter strictly before pagination while preserving shared + batch-specific visibility.
  const filteredModules = useMemo(() => {
    const list = allModules.filter((mod) => {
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
        minWidth: 270,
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
        minWidth: 165,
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
        minWidth: 165,
        flex: 1.1,
        tooltipValue: (row) =>
          row.batchId
            ? `Batch-specific: ${String(row.batchName ?? "")}`
            : "Shared across all batches",
        cell: (row) =>
          row.batchId ? (
            <span className="inline-flex max-w-full items-center gap-1.5 rounded-[5px] border border-[#F5D0C5] bg-[#FDF3F0] px-2 py-0.5 text-[12px] font-medium text-[#8C4438]">
              <Users className="h-3 w-3 shrink-0 text-[#DE896A]" aria-hidden="true" />
              <span className="truncate">{String(row.batchName ?? "Batch")}</span>
            </span>
          ) : (
            <span className="inline-flex max-w-full items-center gap-1.5 rounded-[5px] border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[12px] font-medium text-[#475569]">
              <Globe className="h-3 w-3 shrink-0 text-[#64748B]" aria-hidden="true" />
              <span className="truncate">Shared · All batches</span>
            </span>
          ),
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
    []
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
    <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
      <div className="w-full min-w-0 lg:w-[220px] lg:shrink-0">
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
          className="h-9 max-sm:min-h-11 rounded-[6px] text-[13px]"
        />
      </div>

      <ResponsiveFilters
        className="lg:flex-1 lg:items-center"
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
                className="ml-auto h-9 w-9 max-sm:h-11 max-sm:w-11 shrink-0 rounded-[6px]"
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
          <div className="w-full sm:w-[260px]" title={activeInstitutionName}>
            <DropdownSelect
              aria-label="Institution filter"
              value={institutionFilter}
              onValueChange={(nextInst) => {
                if (!nextInst) return;
                setInstitutionPick(nextInst);
                setCoursePick(ALL_COURSES);
                setScopePick(ALL_SCOPES);
                setPage(1);
              }}
              options={institutions.map((i) => ({ value: i.id, label: i.name }))}
              className="h-9 max-sm:min-h-11 rounded-[6px] bg-white text-[13px]"
            />
          </div>
        ) : institutions.length === 1 ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <div
                aria-label="Institution"
                className="flex h-9 w-full items-center gap-2 rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-[13px] font-medium text-[#142B49] max-sm:min-h-11 sm:w-auto sm:min-w-[230px] sm:max-w-[360px]"
              >
                <Building2 className="h-3.5 w-3.5 shrink-0 text-[#DE896A]" aria-hidden="true" />
                <span className="truncate">{activeInstitutionName}</span>
              </div>
            </TooltipTrigger>
            <TooltipContent>{activeInstitutionName}</TooltipContent>
          </Tooltip>
        ) : null}

        <div
          className="w-full sm:w-[205px]"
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
            className="h-9 max-sm:min-h-11 rounded-[6px] bg-white text-[13px]"
          />
        </div>

        <div className="w-full sm:w-[195px]">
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
            className="h-9 max-sm:min-h-11 rounded-[6px] bg-white text-[13px]"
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
          onRowClick={(row) => router.push(moduleHref(row))}
          containerClassName="[&_.ag-header-cell-label]:text-[12.5px] [&_.ag-header-cell-label]:font-medium [&_.ag-header-cell-text]:text-[12.5px] [&_.ag-header-cell-text]:font-medium [&_.ag-row:hover]:!bg-[#FDF8F6]/70"
          footerClassName="py-2 text-[12px]"
          actionsWidth={96}
          actionsMinWidth={88}
          actionsMaxWidth={104}
          actionsHeaderClass="ag-right-aligned-header"
          actions={(row) => (
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="group h-[30px] rounded-[6px] px-2.5 text-[12.5px] font-medium text-[#8C4438] transition-colors duration-150 hover:bg-[#FDF3F0] hover:text-[#3F1C16] focus-visible:ring-2 focus-visible:ring-[#DE896A]"
            >
              <Link
                href={moduleHref(row)}
                aria-label={`Open module ${String(row.title ?? "")}`}
              >
                <span>Open</span>
                <ArrowRight
                  className="ml-1 h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none"
                  aria-hidden="true"
                />
              </Link>
            </Button>
          )}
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
    </div>
  );
}
