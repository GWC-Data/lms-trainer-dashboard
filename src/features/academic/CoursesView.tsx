"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { navigateRow } from "@/lib/navigateRow";
import {
  ArrowRight,
  BookOpen,
  BrainCircuit,
  Building2,
  ChevronLeft,
  ChevronRight,
  Code2,
  Cpu,
  GraduationCap,
  Layers,
  LayoutGrid,
  List,
  RefreshCw,
  Users,
} from "lucide-react";
import { ResponsiveFilters } from "@/components/data/ResponsiveFilters";
import { StatusBadge } from "@/components/data/StatusBadge";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { DropdownSelect } from "@/components/ui/Select";
import { Skeleton } from "@/components/ui/Skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { listAll } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { parseApiError } from "@/lib/apiErrors";
import { isBatchCancelled } from "@/lib/batchStatus";
import { onDataChanged } from "@/lib/dataEvents";
import { useElementWidth } from "@/hooks/useElementWidth";
import { cn } from "@/lib/utils";
import { useAppSelector } from "@/store/hooks";
import styles from "./CoursesView.module.css";

const COURSES_PAGE_SIZE = 12;
const INSTITUTION_STORAGE_KEY = "trainer.courses.institutionId";

type ViewMode = "grid" | "list";

const formatDelivery = (value: unknown) => {
  const raw = String(value ?? "").trim();
  if (!raw) return "—";
  return raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
};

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

interface CourseVisualStyle {
  Icon: typeof BookOpen;
  iconBoxClass: string;
}

const courseVisual = (name: string, index: number): CourseVisualStyle => {
  const lower = name.toLowerCase();
  const isIndigo =
    lower.includes("generative") ||
    lower.includes("ml") ||
    lower.includes("neural") ||
    lower.includes("cloud") ||
    lower.includes("system") ||
    (!lower.includes("ai") && !lower.includes("data") && index % 2 === 1);

  const Icon =
    lower.includes("generative") || lower.includes("ml") || lower.includes("neural")
      ? BrainCircuit
      : lower.includes("code") || lower.includes("web") || lower.includes("dev")
        ? Code2
        : lower.includes("cloud") || lower.includes("system")
          ? Cpu
          : lower.includes("ai") || lower.includes("data")
            ? GraduationCap
            : BookOpen;

  if (isIndigo) {
    return {
      Icon,
      iconBoxClass: "border-indigo-200/80 bg-indigo-50/70 text-indigo-600",
    };
  }

  return {
    Icon,
    iconBoxClass: "border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]",
  };
};

/** Counts up once when real values first arrive; afterwards (filtering, refresh) values update instantly. */
function useCountUp(target: number, ready: boolean, doneRef: { current: boolean }) {
  const [value, setValue] = useState(target);
  useEffect(() => {
    if (!ready) return;
    const reduce =
      typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (doneRef.current || reduce || target === 0) {
      setValue(target);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const duration = 500;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      setValue(Math.round(target * (1 - Math.pow(1 - t, 3))));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, ready, doneRef]);
  return ready ? value : target;
}

export function CoursesPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const queryInstitutionId = searchParams.get("institutionId")?.trim() || "";

  const user = useAppSelector((state) => state.auth.user);
  const canRead = Boolean(user?.permissions?.includes("course:read"));
  const canReadModules = Boolean(user?.permissions?.includes("module:read"));

  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [deliveryFilter, setDeliveryFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [institutionPick, setInstitutionPick] = useState<string>(
    () => queryInstitutionId || readStoredInstitution()
  );

  const [allCourses, setAllCourses] = useState<Row[]>([]);
  const [batches, setBatches] = useState<Row[]>([]);
  const [modulesByCourse, setModulesByCourse] = useState<Record<string, Row[]>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  const forceNextFetchRef = useRef(false);

  // Sync URL ?institutionId=... when navigating back from Course Details.
  useEffect(() => {
    if (queryInstitutionId) {
      setInstitutionPick(queryInstitutionId);
    }
  }, [queryInstitutionId]);

  useEffect(() => {
    const next = search.trim();
    if (next === term) return;
    const id = setTimeout(() => {
      setTerm(next);
      setPage(1);
    }, 200);
    return () => clearTimeout(id);
  }, [search, term]);

  useEffect(
    () =>
      onDataChanged(() => {
        forceNextFetchRef.current = true;
        setTick((v) => v + 1);
      }, "/courses"),
    []
  );

  const reload = useCallback(() => {
    forceNextFetchRef.current = true;
    setTick((v) => v + 1);
  }, []);

  useEffect(() => {
    if (!canRead) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    const force = forceNextFetchRef.current;
    forceNextFetchRef.current = false;

    setLoading(true);
    setError("");

    Promise.all([listAll("/courses", {}, force), listAll("/batches", {}, force)])
      .then(([courseRows, batchRows]) => {
        if (cancelled) return;
        const activeBatches = batchRows.filter((b) => !isBatchCancelled(b));
        setAllCourses(courseRows);
        setBatches(activeBatches);

        // Fetch module details only for courses taught across >1 institution so per-institution
        // module counts exclude batch-specific modules from other institutions.
        if (!canReadModules) {
          setModulesByCourse({});
          return;
        }
        const instsPerCourse = new Map<string, Set<string>>();
        for (const b of activeBatches) {
          const cId = String(b.courseId ?? "");
          const instId = String(b.institutionId ?? "");
          if (!cId || !instId) continue;
          let set = instsPerCourse.get(cId);
          if (!set) {
            set = new Set<string>();
            instsPerCourse.set(cId, set);
          }
          set.add(instId);
        }
        const sharedCourseIds = Array.from(instsPerCourse.entries())
          .filter(([, insts]) => insts.size > 1)
          .map(([cId]) => cId);

        if (sharedCourseIds.length === 0) {
          setModulesByCourse({});
          return;
        }

        Promise.all(
          sharedCourseIds.map(async (courseId) => {
            const mods = await listAll(
              `/courses/${encodeURIComponent(courseId)}/modules`,
              {},
              force
            ).catch(() => null);
            return [courseId, mods] as const;
          })
        ).then((entries) => {
          if (cancelled) return;
          const map: Record<string, Row[]> = {};
          for (const [cId, mods] of entries) {
            if (Array.isArray(mods)) map[cId] = mods;
          }
          setModulesByCourse(map);
        });
      })
      .catch((cause) => {
        if (!cancelled) setError(parseApiError(cause, "Unable to load courses.").message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [canRead, canReadModules, tick]);

  // All eligible institutions populated dynamically from the trainer's assigned batches.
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

  // "" = All institutions. A saved/typed value that is no longer one of the trainer's institutions falls back to All;
  // a trainer with a single institution is always scoped to it.
  const institutionFilter = useMemo(() => {
    if (institutions.length === 1) return institutions[0].id;
    return institutionPick && institutions.some((i) => i.id === institutionPick) ? institutionPick : "";
  }, [institutions, institutionPick]);

  const selectedInstitutionName = useMemo(
    () => institutions.find((i) => i.id === institutionFilter)?.name ?? "",
    [institutions, institutionFilter]
  );

  // Persist the pick (including "All" = nothing stored) so navigating to Course Details and back keeps context.
  useEffect(() => {
    if (institutions.length > 0) writeStoredInstitution(institutionFilter);
  }, [institutionFilter, institutions.length]);

  // Scope courses strictly to the selected institution with exact per-institution batch & module counts.
  const scopedCourses = useMemo<Row[]>(() => {
    const batchesByCourse = new Map<string, Set<string>>();
    const institutionsByCourse = new Map<string, Set<string>>();
    for (const b of batches) {
      if (institutionFilter && String(b.institutionId ?? "") !== institutionFilter) continue;
      const cId = String(b.courseId ?? "");
      if (cId && b.institutionName) {
        const names = institutionsByCourse.get(cId) ?? new Set<string>();
        names.add(String(b.institutionName));
        institutionsByCourse.set(cId, names);
      }
      const bId = String(b.id ?? "");
      if (!cId || !bId) continue;
      let set = batchesByCourse.get(cId);
      if (!set) {
        set = new Set<string>();
        batchesByCourse.set(cId, set);
      }
      set.add(bId);
    }

    return allCourses
      .filter((r) => batchesByCourse.has(String(r.id)))
      .map((r) => {
        const cId = String(r.id);
        const instBatchIds = batchesByCourse.get(cId)!;
        const courseModules = modulesByCourse[cId];
        const scopedModuleCount = courseModules
          ? courseModules.filter(
              (m) =>
                String(m.status ?? "").toUpperCase() !== "ARCHIVED" &&
                (!m.batchId || instBatchIds.has(String(m.batchId)))
            ).length
          : Number(r.moduleCount ?? 0);

        return {
          ...r,
          batchCount: instBatchIds.size,
          moduleCount: scopedModuleCount,
          // In "All institutions" a course taught in two institutions lists both, so no row hides where it runs.
          institutionName: institutionFilter
            ? selectedInstitutionName
            : Array.from(institutionsByCourse.get(cId) ?? []).sort((x, y) => x.localeCompare(y)).join(", "),
        };
      });
  }, [allCourses, batches, institutionFilter, modulesByCourse, selectedInstitutionName]);

  const deliveryOptions = useMemo(() => {
    const modes = new Set<string>();
    for (const row of scopedCourses) {
      const mode = String(row.deliveryMode ?? "").trim().toUpperCase();
      if (mode) modes.add(mode);
    }
    return [
      { value: "ALL", label: "Delivery: All" },
      ...[...modes].map((m) => ({ value: m, label: `Delivery: ${formatDelivery(m)}` })),
    ];
  }, [scopedCourses]);

  const visibleRows = useMemo(() => {
    const q = term.toLowerCase();
    return scopedCourses.filter((row) => {
      if (q) {
        const name = String(row.name ?? "").toLowerCase();
        const code = String(row.code ?? "").toLowerCase();
        const desc = String(row.description ?? "").toLowerCase();
        if (!name.includes(q) && !code.includes(q) && !desc.includes(q)) return false;
      }
      if (
        deliveryFilter !== "ALL" &&
        String(row.deliveryMode ?? "").trim().toUpperCase() !== deliveryFilter
      ) {
        return false;
      }
      if (
        statusFilter !== "ALL" &&
        String(row.status ?? "").trim().toUpperCase() !== statusFilter
      ) {
        return false;
      }
      return true;
    });
  }, [scopedCourses, term, deliveryFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(visibleRows.length / COURSES_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedRows = useMemo(
    () => visibleRows.slice((safePage - 1) * COURSES_PAGE_SIZE, safePage * COURSES_PAGE_SIZE),
    [visibleRows, safePage]
  );

  // KPIs reflect all courses/batches for the selected institution.
  const assignedCount = scopedCourses.length;
  const activeCount = useMemo(
    () => scopedCourses.filter((r) => String(r.status ?? "").trim().toUpperCase() === "ACTIVE").length,
    [scopedCourses]
  );
  const batchAssignmentsCount = useMemo(
    () => scopedCourses.reduce((sum, r) => sum + Number(r.batchCount ?? 0), 0),
    [scopedCourses]
  );

  const [gridRef, gridWidth] = useElementWidth<HTMLDivElement>();
  const countDoneRef = useRef(false);
  const [introDone, setIntroDone] = useState(false);
  const kpiReady = !(loading && allCourses.length === 0);
  const assignedAnimated = useCountUp(assignedCount, kpiReady, countDoneRef);
  const activeAnimated = useCountUp(activeCount, kpiReady, countDoneRef);
  const batchesAnimated = useCountUp(batchAssignmentsCount, kpiReady, countDoneRef);
  useEffect(() => {
    if (!kpiReady) return;
    const id = setTimeout(() => {
      countDoneRef.current = true;
      setIntroDone(true);
    }, 800);
    return () => clearTimeout(id);
  }, [kpiReady]);

  if (!canRead) {
    return (
      <div
        role="alert"
        className="rounded-[8px] border border-[#E5E7EB] bg-white p-6 text-sm text-[#142B49]"
      >
        Your account does not have access to courses.
      </div>
    );
  }

  const hasCourseFilters = Boolean(term || deliveryFilter !== "ALL" || statusFilter !== "ALL");
  const activeFilterCount = [deliveryFilter !== "ALL", statusFilter !== "ALL"].filter(
    Boolean
  ).length;

  // Skeletons only on the very first load; a refresh keeps the current content on screen.
  const showSkeleton = loading && allCourses.length === 0;
  const animateIntro = !introDone;

  // Columns follow the real content width (sidebar excluded), 1-4 columns of at least ~290px.
  const columns = gridWidth > 0 ? Math.max(1, Math.min(4, Math.floor((gridWidth + 16) / (290 + 16)))) : 1;
  const gridStyle = { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` };

  const clearCourseFilters = () => {
    setSearch("");
    setTerm("");
    setDeliveryFilter("ALL");
    setStatusFilter("ALL");
    setPage(1);
  };

  const courseHref = (courseId: string) =>
    `/trainer/courses/${encodeURIComponent(courseId)}${
      institutionFilter ? `?institutionId=${encodeURIComponent(institutionFilter)}` : ""
    }`;

  const kpis = [
    { label: "Assigned courses", value: assignedAnimated, Icon: BookOpen },
    { label: "Active courses", value: activeAnimated, Icon: Layers },
    { label: "Batch assignments", value: batchesAnimated, Icon: Users },
  ];

  const toggleButtonClass = (active: boolean) =>
    cn(
      "relative z-10 inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[4px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]",
      active ? "text-[#DE896A]" : "text-[#64748B] hover:text-[#142B49]"
    );

  return (
    <div className="flex w-full min-w-0 flex-col gap-4 pb-4">
      {/* 1. Editorial banner: existing image blended into the surface */}
      <section
        aria-label="Courses workspace banner"
        className={`relative flex flex-col overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white sm:h-[132px] sm:flex-row sm:items-center ${styles.bannerEnter}`}
      >
        <div
          className={`pointer-events-none relative h-[108px] w-full shrink-0 sm:absolute sm:inset-y-0 sm:right-0 sm:h-auto sm:w-[56%] ${styles.heroImageMask}`}
        >
          <Image
            src="/assets/courses-banner.jpg"
            alt="Laptop, books, and graduation cap"
            fill
            sizes="(max-width: 640px) 100vw, 56vw"
            quality={95}
            className="object-cover object-[center_48%]"
            priority
          />
          <div
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-8 sm:hidden"
            style={{
              background: "linear-gradient(to top, #FFFFFF 0%, rgba(255, 255, 255, 0) 100%)",
            }}
          />
        </div>

        <div className="relative z-10 flex w-full flex-col justify-center gap-1 px-5 py-4 sm:w-[50%] sm:px-6 sm:py-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#8C4438]">
            Learning workspace
          </p>
          <h1 className="text-[24px] font-semibold leading-8 tracking-tight text-[#142B49]">
            My <span className="text-[#DE896A]">Courses</span>
          </h1>
          <p className="text-[13px] font-normal leading-5 text-[#64748B]">
            Explore your assigned courses, curriculum modules, and institution cohorts.
          </p>
        </div>
      </section>

      {/* 2. KPI cards (scoped to selected institution) */}
      <section aria-label="Course summary metrics" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {kpis.map(({ label, value, Icon }, i) => (
          <div
            key={label}
            style={{ animationDelay: `${120 + i * 60}ms` }}
            className={`flex items-center justify-between gap-3 rounded-[8px] border border-[#E5E7EB] bg-white px-4 py-3.5 ${styles.kpiEnter}`}
          >
            <div className="min-w-0">
              <p className="text-[12.5px] font-medium leading-4 text-[#64748B]">{label}</p>
              {showSkeleton ? (
                <Skeleton className="mt-1.5 h-7 w-12" />
              ) : (
                <p className="mt-1 text-[24px] font-semibold leading-7 text-[#142B49] tabular-nums">
                  {value}
                </p>
              )}
            </div>
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] border border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]"
              aria-hidden="true"
            >
              <Icon className="h-[18px] w-[18px] stroke-[1.75]" />
            </span>
          </div>
        ))}
      </section>

      {/* 3. Unified toolbar */}
      <div className="flex flex-col gap-3 rounded-[8px] border border-[#E5E7EB] bg-white p-3 sm:flex-row sm:flex-wrap sm:items-center xl:flex-nowrap">
        <div className="w-full min-w-0 sm:w-auto sm:min-w-[220px] sm:flex-1">
          <label htmlFor="courses-search" className="sr-only">
            Search courses
          </label>
          <Input
            id="courses-search"
            type="search"
            placeholder="Search courses..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-11 max-sm:min-h-11 rounded-[6px] text-[13px]"
          />
        </div>

        <ResponsiveFilters
          activeCount={activeFilterCount}
          trailing={
            <div className="ml-auto flex shrink-0 items-center gap-2">
              <div
                role="group"
                aria-label="Course view layout"
                className="relative flex h-11 items-center rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] p-0.5"
              >
                <span
                  aria-hidden="true"
                  className="absolute left-0.5 top-0.5 h-7 w-7 rounded-[4px] bg-white shadow-xs transition-transform duration-150 ease-out motion-reduce:transition-none"
                  style={{ transform: `translateX(${viewMode === "grid" ? 0 : 28}px)` }}
                />
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={() => setViewMode("grid")}
                      aria-pressed={viewMode === "grid"}
                      aria-label="Grid view"
                      className={toggleButtonClass(viewMode === "grid")}
                    >
                      <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>Grid view</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={() => setViewMode("list")}
                      aria-pressed={viewMode === "list"}
                      aria-label="List view"
                      className={toggleButtonClass(viewMode === "list")}
                    >
                      <List className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>List view</TooltipContent>
                </Tooltip>
              </div>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={reload}
                    disabled={loading}
                    aria-label="Refresh courses"
                    className="h-11 w-11 max-sm:h-11 max-sm:w-11 shrink-0 rounded-[6px] transition-colors duration-150 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100"
                  >
                    <RefreshCw
                      className={cn(
                        "h-4 w-4 text-[#64748B]",
                        loading && "animate-spin text-[#DE896A] motion-reduce:animate-none"
                      )}
                      aria-hidden="true"
                    />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Refresh courses</TooltipContent>
              </Tooltip>
            </div>
          }
        >
          {institutions.length === 1 ? (
            <div
              aria-label="Institution"
              title={institutions[0].name}
              className="flex h-11 w-full items-center gap-2 rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-[13px] text-[#142B49] max-sm:min-h-11 sm:w-[220px] sm:shrink-0 xl:shrink xl:min-w-[150px] sm:min-w-[240px] sm:max-w-[380px]"
            >
              <Building2 className="h-3.5 w-3.5 shrink-0 text-[#DE896A]" aria-hidden="true" />
              <span className="truncate font-medium">{institutions[0].name}</span>
            </div>
          ) : institutions.length > 1 ? (
            <div className="w-full sm:w-[220px] sm:shrink-0 xl:shrink xl:min-w-[150px]" title={selectedInstitutionName}>
              <DropdownSelect
                aria-label="Filter by institution"
                value={institutionFilter}
                onValueChange={(val) => {
                  setInstitutionPick(val);
                  setPage(1);
                }}
                placeholder="All institutions"
                options={[{ value: "", label: "All institutions" }, ...institutions.map((i) => ({ value: i.id, label: i.name }))]}
                className="h-11 max-sm:min-h-11 rounded-[6px] bg-white text-[13px]"
              />
            </div>
          ) : (
            <div
              aria-label="Institution"
              className="flex h-11 w-full items-center rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-[13px] text-[#64748B] max-sm:min-h-11 sm:w-[220px] sm:shrink-0 xl:shrink xl:min-w-[150px]"
            >
              {loading ? "Loading institutions…" : error ? "Unable to load" : "No institutions assigned"}
            </div>
          )}

          <div className="w-full sm:w-[160px] sm:shrink-0">
            <DropdownSelect
              aria-label="Filter by delivery mode"
              value={deliveryFilter}
              onValueChange={(val) => {
                setDeliveryFilter(val);
                setPage(1);
              }}
              options={deliveryOptions}
              className="h-11 max-sm:min-h-11 rounded-[6px] bg-white text-[13px]"
            />
          </div>

          <div className="w-full sm:w-[160px] sm:shrink-0">
            <DropdownSelect
              aria-label="Filter by status"
              value={statusFilter}
              onValueChange={(val) => {
                setStatusFilter(val);
                setPage(1);
              }}
              options={[
                { value: "ALL", label: "Status: All" },
                { value: "ACTIVE", label: "Status: Active" },
                { value: "DRAFT", label: "Status: Draft" },
                { value: "ARCHIVED", label: "Status: Archived" },
              ]}
              className="h-11 max-sm:min-h-11 rounded-[6px] bg-white text-[13px]"
            />
          </div>
        </ResponsiveFilters>
      </div>

      {/* 4. Courses content (measured wrapper drives the column count) */}
      <div ref={gridRef} className="min-w-0">
        {showSkeleton ? (
          viewMode === "grid" ? (
            <div className="grid gap-4" style={gridStyle} aria-busy="true">
              {Array.from({ length: Math.max(columns, 1) * (columns > 2 ? 1 : 2) }).map((_, i) => (
                <div
                  key={i}
                  className="flex min-h-[188px] flex-col rounded-[8px] border border-[#E5E7EB] bg-white p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <Skeleton className="h-10 w-10 shrink-0 rounded-[6px]" />
                      <div className="space-y-1.5 pt-0.5">
                        <Skeleton className="h-4 w-36" />
                        <Skeleton className="h-3 w-20" />
                      </div>
                    </div>
                    <Skeleton className="h-5 w-14 rounded-full" />
                  </div>
                  <Skeleton className="mt-4 h-4 w-48" />
                  <Skeleton className="mt-2.5 h-5 w-44" />
                  <div className="mt-auto flex justify-end border-t border-[#F1F5F9] pt-3">
                    <Skeleton className="h-4 w-24" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white" aria-busy="true">
              <div className="h-[42px] border-b border-[#E5E7EB] bg-[#F8FAFC]" />
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="flex h-[60px] items-center gap-3 border-b border-[#F1F5F9] px-4 last:border-b-0">
                  <Skeleton className="h-8 w-8 rounded-[6px]" />
                  <Skeleton className="h-4 w-48" />
                  <Skeleton className="ml-auto h-4 w-24" />
                </div>
              ))}
            </div>
          )
        ) : error ? (
          <div
            role="alert"
            className="flex flex-col items-center gap-3 rounded-[8px] border border-[#E5E7EB] bg-white px-6 py-10 text-center"
          >
            <p className="text-sm text-destructive">{error}</p>
            <Button variant="outline" size="sm" onClick={reload}>
              Try again
            </Button>
          </div>
        ) : visibleRows.length === 0 ? (
          <div className="flex min-h-[200px] flex-col items-center justify-center rounded-[8px] border border-dashed border-[#E2E8F0] bg-white px-6 py-8 text-center">
            <span className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-[6px] border border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]">
              <BookOpen className="h-5 w-5 stroke-[1.75]" aria-hidden="true" />
            </span>
            <p className="text-[15px] font-semibold text-[#142B49]">
              {hasCourseFilters ? "No matching courses" : "No courses assigned"}
            </p>
            <p className="mt-1 max-w-md text-[13px] font-normal text-[#64748B]">
              {hasCourseFilters
                ? "Try adjusting your search or clearing the active filters."
                : "Courses appear here when one of your batches is assigned for this institution."}
            </p>
            {hasCourseFilters && (
              <div className="mt-4">
                <Button variant="outline" size="sm" onClick={clearCourseFilters}>
                  Clear filters
                </Button>
              </div>
            )}
          </div>
        ) : viewMode === "grid" ? (
          <div key="grid" className={`grid items-stretch gap-4 ${styles.viewSwap}`} style={gridStyle}>
            {pagedRows.map((row, index) => {
              const id = String(row.id);
              const name = String(row.name ?? "Untitled Course");
              const code = String(row.code ?? "");
              const status = String(row.status ?? "ACTIVE").toUpperCase();
              const moduleCount = Number(row.moduleCount ?? 0);
              const batchCount = Number(row.batchCount ?? 0);
              const instName = String(row.institutionName ?? selectedInstitutionName ?? "");
              const cover = courseVisual(name, index);
              const Icon = cover.Icon;

              return (
                <article
                  key={id}
                  style={animateIntro ? { animationDelay: `${Math.min(index, 8) * 50}ms` } : undefined}
                  className={cn(
                    "group relative flex h-full min-w-0 flex-col rounded-[8px] border border-[#E5E7EB] bg-white p-4 shadow-none",
                    "transition-[transform,box-shadow,border-color] duration-150 ease-out",
                    "hover:-translate-y-0.5 hover:border-[#DE896A]/55 hover:shadow-[0_4px_14px_rgba(20,43,73,0.07)]",
                    "active:translate-y-0 active:shadow-none",
                    "focus-within:border-[#DE896A] focus-within:ring-2 focus-within:ring-[#DE896A]/25",
                    "motion-reduce:transition-none motion-reduce:hover:translate-y-0",
                    animateIntro && styles.cardEnter
                  )}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <span
                        aria-hidden="true"
                        className={cn(
                          "flex h-10 w-10 shrink-0 items-center justify-center rounded-[6px] border",
                          cover.iconBoxClass
                        )}
                      >
                        <Icon className="h-5 w-5 stroke-[1.75]" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <h3 className="line-clamp-2 min-h-[42px] break-words text-[16px] font-semibold leading-[21px] text-[#142B49] transition-colors duration-150 group-hover:text-[#8C4438]">
                          <Link
                            href={courseHref(id)}
                            className="after:absolute after:inset-0 after:rounded-[8px] focus:outline-none"
                          >
                            {name}
                          </Link>
                        </h3>
                        {code && (
                          <p className="mt-0.5 truncate text-[12px] font-medium leading-4 text-[#64748B] tabular-nums">
                            {code}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="shrink-0">
                      <StatusBadge status={status} showDot />
                    </div>
                  </div>

                  <div className="mt-3 space-y-2.5">
                    {instName && (
                      <div className="flex min-w-0 items-center gap-1.5 text-[13px] text-[#475569]">
                        <Building2 className="h-3.5 w-3.5 shrink-0 text-[#DE896A]" aria-hidden="true" />
                        <span className="truncate font-medium" title={instName}>
                          {instName}
                        </span>
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px] text-[#475569]">
                      <Badge
                        tone="neutral"
                        className="h-[22px] rounded-[6px] px-2 text-[12px] font-medium"
                      >
                        {formatDelivery(row.deliveryMode)}
                      </Badge>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Layers className="h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
                        {moduleCount} {moduleCount === 1 ? "module" : "modules"}
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Users className="h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
                        {batchCount} {batchCount === 1 ? "batch" : "batches"}
                      </span>
                    </div>
                  </div>

                  <div className="mt-auto flex items-center justify-end border-t border-[#F1F5F9] pt-3">
                    <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#8C4438] transition-colors duration-150 group-hover:text-[#3F1C16]">
                      View course
                      <ArrowRight
                        className="h-3.5 w-3.5 transition-transform duration-150 ease-out group-hover:translate-x-0.5 motion-reduce:transform-none"
                        aria-hidden="true"
                      />
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div key="list" className={`w-full overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white ${styles.viewSwap}`}>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[740px] border-collapse">
                <thead className="border-b border-[#E5E7EB] bg-[#F8FAFC]">
                  <tr className="h-[42px]">
                    <th scope="col" className="whitespace-nowrap px-4 text-left text-[13px] font-medium text-[#64748B]">
                      Course
                    </th>
                    <th scope="col" className="whitespace-nowrap px-3 text-left text-[13px] font-medium text-[#64748B]">
                      Institution
                    </th>
                    <th scope="col" className="whitespace-nowrap px-3 text-left text-[13px] font-medium text-[#64748B]">
                      Delivery
                    </th>
                    <th scope="col" className="whitespace-nowrap px-3 text-center text-[13px] font-medium text-[#64748B]">
                      Modules
                    </th>
                    <th scope="col" className="whitespace-nowrap px-3 text-center text-[13px] font-medium text-[#64748B]">
                      Batches
                    </th>
                    <th scope="col" className="whitespace-nowrap px-3 text-left text-[13px] font-medium text-[#64748B]">
                      Status
                    </th>
                    <th scope="col" className="whitespace-nowrap px-4 text-right text-[13px] font-medium text-[#64748B]">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {pagedRows.map((row, index) => {
                    const id = String(row.id);
                    const name = String(row.name ?? "Untitled Course");
                    const code = String(row.code ?? "");
                    const status = String(row.status ?? "ACTIVE").toUpperCase();
                    const instName = String(row.institutionName ?? selectedInstitutionName ?? "—");
                    const cover = courseVisual(name, index);
                    const Icon = cover.Icon;

                    return (
                      <tr
                        key={id}
                        tabIndex={0}
                        aria-label={`Open ${name}`}
                        onClick={(event) => {
                          if (event.target instanceof Element && event.target.closest("a, button, input, select, textarea, [role='menu'], [role='menuitem']")) return;
                          const selection = window.getSelection();
                          if (selection && !selection.isCollapsed && selection.toString().trim() !== "") return;
                          navigateRow(router, `/trainer/courses/${encodeURIComponent(id)}`, event);
                        }}
                        onKeyDown={(event) => {
                          if (event.key !== "Enter" || event.target !== event.currentTarget) return;
                          navigateRow(router, `/trainer/courses/${encodeURIComponent(id)}`, event);
                        }}
                        className="cursor-pointer transition-colors duration-150 hover:bg-[#FDF8F6] focus:outline-none focus-visible:bg-[#FDF8F6] motion-reduce:transition-none"
                      >
                        <td className="px-4 py-3 align-middle">
                          <div className="flex min-w-0 items-center gap-3">
                            <span
                              aria-hidden="true"
                              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] border ${cover.iconBoxClass}`}
                            >
                              <Icon className="h-4 w-4 stroke-[1.75]" />
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-[14px] font-semibold text-[#142B49]">{name}</p>
                              {code && (
                                <p className="truncate text-[12px] text-[#64748B] tabular-nums">{code}</p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3 align-middle">
                          <span className="block max-w-[220px] truncate text-[13px] text-[#475569]" title={instName}>
                            {instName}
                          </span>
                        </td>
                        <td className="px-3 py-3 align-middle">
                          <Badge tone="neutral" className="h-[22px] rounded-[6px] px-2 text-[12px] font-medium">
                            {formatDelivery(row.deliveryMode)}
                          </Badge>
                        </td>
                        <td className="px-3 py-3 text-center align-middle text-[13px] font-medium text-[#142B49] tabular-nums">
                          {Number(row.moduleCount ?? 0)}
                        </td>
                        <td className="px-3 py-3 text-center align-middle text-[13px] font-medium text-[#142B49] tabular-nums">
                          {Number(row.batchCount ?? 0)}
                        </td>
                        <td className="px-3 py-3 align-middle">
                          <StatusBadge status={status} showDot />
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right align-middle">
                          <Link
                            href={courseHref(id)}
                            className="group/link inline-flex h-8 items-center gap-1.5 rounded-[6px] px-2 text-[13px] font-medium text-[#8C4438] transition-colors duration-150 hover:bg-[#FDF3F0] hover:text-[#3F1C16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
                          >
                            View course
                            <ArrowRight
                              className="h-3.5 w-3.5 transition-transform duration-150 group-hover/link:translate-x-0.5 motion-reduce:transform-none"
                              aria-hidden="true"
                            />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Pagination */}
      {!error && totalPages > 1 && (
        <div className="flex items-center justify-between rounded-[8px] border border-[#E5E7EB] bg-white px-4 py-3 text-xs text-[#64748B]">
          <span className="tabular-nums">
            {visibleRows.length} {visibleRows.length === 1 ? "course" : "courses"} · Page {safePage}{" "}
            of {totalPages}
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage(safePage - 1)}
              disabled={safePage <= 1 || loading}
            >
              <ChevronLeft className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage(safePage + 1)}
              disabled={safePage >= totalPages || loading}
            >
              Next
              <ChevronRight className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
