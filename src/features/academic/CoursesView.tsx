"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  BrainCircuit,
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
import { onDataChanged } from "@/lib/dataEvents";
import { useAppSelector } from "@/store/hooks";
import styles from "./CoursesView.module.css";

const COURSES_PAGE_SIZE = 12;

type ViewMode = "grid" | "list";

const formatDelivery = (value: unknown) => {
  const raw = String(value ?? "").trim();
  if (!raw) return "—";
  return raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
};

interface CourseCoverStyle {
  Icon: typeof BookOpen;
  accent: "coral" | "indigo";
  coverBg: string;
  iconBoxClass: string;
  patternColor: string;
}

const courseVisual = (name: string, index: number): CourseCoverStyle => {
  const lower = name.toLowerCase();
  const isIndigo =
    lower.includes("generative") ||
    lower.includes("ml") ||
    lower.includes("neural") ||
    lower.includes("cloud") ||
    lower.includes("system") ||
    (!lower.includes("ai") && !lower.includes("data") && index % 2 === 1);

  const Icon = lower.includes("generative") || lower.includes("ml") || lower.includes("neural")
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
      accent: "indigo",
      coverBg: "bg-gradient-to-br from-[#F7F8FF] via-[#EEF2FF] to-[#E6ECFF]",
      iconBoxClass: "border-indigo-200/80 bg-white text-indigo-600",
      patternColor: "rgba(99, 102, 241, 0.14)",
    };
  }

  return {
    Icon,
    accent: "coral",
    coverBg: "bg-gradient-to-br from-[#FFF8F5] via-[#FDF3F0] to-[#FFE7DD]",
    iconBoxClass: "border-[#DE896A]/25 bg-white text-[#DE896A]",
    patternColor: "rgba(222, 137, 106, 0.14)",
  };
};

export function CoursesPage() {
  const canRead = useAppSelector((state) =>
    Boolean(state.auth.user?.permissions?.includes("course:read"))
  );

  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [deliveryFilter, setDeliveryFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [institutionPick, setInstitutionPick] = useState("");

  const [allCourses, setAllCourses] = useState<Row[]>([]);
  // The trainer's authorised batches (complete list). They carry institution and course, so they drive the
  // institution filter and the per-institution batch counts.
  const [batches, setBatches] = useState<Row[]>([]);
  const [searchRows, setSearchRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);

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

  useEffect(() => onDataChanged(() => setTick((v) => v + 1), "/courses"), []);

  const reload = useCallback(() => {
    setTick((v) => v + 1);
  }, []);

  useEffect(() => {
    if (!canRead) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError("");
    const load = term
      ? Promise.all([listAll("/courses"), listAll("/courses", { search: term }), listAll("/batches")])
      : Promise.all([listAll("/courses"), listAll("/batches")]).then(([rows, b]) => [rows, rows, b] as const);

    load
      .then(([full, matched, batchRows]) => {
        if (cancelled) return;
        setAllCourses(full);
        setSearchRows(matched);
        setBatches(batchRows);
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
  }, [canRead, term, tick]);

  // Institutions the trainer is assigned to, from their authorised batches (ids, never names). There is no "all"
  // option: the first institution is selected by default and a single one is selected automatically.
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
  const institutionFilter = institutions.some((i) => i.id === institutionPick) ? institutionPick : institutions[0]?.id ?? "";

  // Courses with at least one assigned batch at the selected institution, carrying THAT institution's batch count
  // (the course record's own batchCount spans every institution).
  const scopeCourses = useCallback(
    (rows: Row[]): Row[] => {
      const counts = new Map<string, number>();
      for (const b of batches) {
        if (String(b.institutionId ?? "") !== institutionFilter) continue;
        const courseId = String(b.courseId ?? "");
        if (courseId) counts.set(courseId, (counts.get(courseId) ?? 0) + 1);
      }
      return rows
        .filter((r) => counts.has(String(r.id)))
        .map((r) => ({ ...r, batchCount: counts.get(String(r.id)) ?? 0 }));
    },
    [batches, institutionFilter]
  );
  const scopedAll = useMemo(() => scopeCourses(allCourses), [scopeCourses, allCourses]);
  const scopedSearch = useMemo(() => scopeCourses(searchRows), [scopeCourses, searchRows]);

  const deliveryOptions = useMemo(() => {
    const modes = new Set<string>();
    for (const row of scopedAll) {
      const mode = String(row.deliveryMode ?? "").trim().toUpperCase();
      if (mode) modes.add(mode);
    }
    return [
      { value: "ALL", label: "Delivery: All" },
      ...[...modes].map((m) => ({ value: m, label: `Delivery: ${formatDelivery(m)}` })),
    ];
  }, [scopedAll]);

  const visibleRows = useMemo(() => {
    return scopedSearch.filter((row) => {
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
  }, [scopedSearch, deliveryFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(visibleRows.length / COURSES_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedRows = useMemo(
    () => visibleRows.slice((safePage - 1) * COURSES_PAGE_SIZE, safePage * COURSES_PAGE_SIZE),
    [visibleRows, safePage]
  );

  // KPIs follow the selected institution (never the search / delivery / status filters, as before).
  const assignedCount = scopedAll.length;
  const activeCount = useMemo(
    () => scopedAll.filter((r) => String(r.status ?? "").trim().toUpperCase() === "ACTIVE").length,
    [scopedAll]
  );
  const batchAssignmentsCount = useMemo(
    () => scopedAll.reduce((sum, r) => sum + Number(r.batchCount ?? 0), 0),
    [scopedAll]
  );

  if (!canRead) {
    return (
      <div
        role="alert"
        className="rounded-[8px] border border-[#E5E7EB] bg-white p-6 text-sm text-[#102747]"
      >
        Your account does not have access to courses.
      </div>
    );
  }

  const hasCourseFilters = Boolean(term || deliveryFilter !== "ALL" || statusFilter !== "ALL");
  const activeFilterCount = [deliveryFilter !== "ALL", statusFilter !== "ALL"].filter(
    Boolean
  ).length;

  const courseGridClass =
    pagedRows.length === 1
      ? "grid grid-cols-1 gap-4 w-full sm:max-w-[460px]"
      : pagedRows.length === 2
        ? "grid grid-cols-1 gap-4 md:grid-cols-2 items-stretch w-full"
        : "grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 min-[1600px]:grid-cols-4 items-stretch w-full";

  const clearCourseFilters = () => {
    setSearch("");
    setTerm("");
    setDeliveryFilter("ALL");
    setStatusFilter("ALL");
    setPage(1);
  };

  return (
    <div className="flex flex-col gap-3.5 pb-4">
      {/* 1. Welcome Banner (continuous #FDF3F0 background with seamless alpha-masked right photo) */}
      <div className="relative flex flex-col overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-[#FDF3F0] sm:h-[148px] sm:flex-row sm:items-center">
        {/* Right-aligned banner image with seamless left-edge alpha feather */}
        <div
          className={`pointer-events-none relative h-[120px] w-full shrink-0 sm:absolute sm:inset-y-0 sm:right-0 sm:h-auto sm:w-[48%] ${styles.heroImageMask}`}
        >
          <Image
            src="/assets/courses-banner.jpg"
            alt="Laptop, books, and graduation cap"
            fill
            sizes="(max-width: 640px) 100vw, 48vw"
            quality={95}
            className="object-cover object-[right_52%]"
            priority
          />
          <div
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-8 sm:hidden"
            style={{
              background:
                "linear-gradient(to top, #FDF3F0 0%, rgba(253, 243, 240, 0) 100%)",
            }}
          />
        </div>

        {/* Left text content never overlapped by right subject */}
        <div className="relative z-10 flex w-full flex-col justify-center gap-1 px-5 py-4 sm:w-[54%] sm:px-7 sm:py-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#64748B]">
            YOUR LEARNING WORKSPACE
          </p>
          <h1 className="text-[24px] font-semibold leading-[1.2] tracking-[-0.015em] text-[#102747] sm:text-[26px]">
            My <span className="text-[#DE896A]">Courses</span>
          </h1>
          <p className="text-[13px] font-normal leading-[1.45] text-[#64748B]">
            Manage and explore your assigned courses.
          </p>
        </div>
      </div>

      {/* 2. Compact Unified Statistics Strip (72–80px height) */}
      <section
        aria-label="Course summary metrics"
        className="grid grid-cols-1 divide-y divide-[#E5E7EB] rounded-[8px] border border-[#E5E7EB] bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0"
      >
        <div className="flex min-h-[76px] items-center gap-3.5 px-4 py-3">
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] bg-[#FDF3F0] text-[#DE896A]"
            aria-hidden="true"
          >
            <BookOpen className="h-5 w-5 stroke-[1.75]" />
          </span>
          <div className="min-w-0">
            <p className="text-[12px] font-medium leading-4 text-[#64748B]">Assigned courses</p>
            {loading && allCourses.length === 0 ? (
              <Skeleton className="mt-1 h-6 w-12" />
            ) : (
              <p className="mt-0.5 text-[24px] font-semibold leading-[28px] text-[#102747] tabular-nums">
                {assignedCount}
              </p>
            )}
          </div>
        </div>

        <div className="flex min-h-[76px] items-center gap-3.5 px-4 py-3">
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] bg-emerald-50 text-emerald-600"
            aria-hidden="true"
          >
            <Layers className="h-5 w-5 stroke-[1.75]" />
          </span>
          <div className="min-w-0">
            <p className="text-[12px] font-medium leading-4 text-[#64748B]">Active courses</p>
            {loading && allCourses.length === 0 ? (
              <Skeleton className="mt-1 h-6 w-12" />
            ) : (
              <p className="mt-0.5 text-[24px] font-semibold leading-[28px] text-[#102747] tabular-nums">
                {activeCount}
              </p>
            )}
          </div>
        </div>

        <div className="flex min-h-[76px] items-center gap-3.5 px-4 py-3">
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] bg-indigo-50 text-indigo-600"
            aria-hidden="true"
          >
            <Users className="h-5 w-5 stroke-[1.75]" />
          </span>
          <div className="min-w-0">
            <p className="text-[12px] font-medium leading-4 text-[#64748B]">Batch assignments</p>
            {loading && allCourses.length === 0 ? (
              <Skeleton className="mt-1 h-6 w-12" />
            ) : (
              <p className="mt-0.5 text-[24px] font-semibold leading-[28px] text-[#102747] tabular-nums">
                {batchAssignmentsCount}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* 3. Responsive Search, Filter & View-Switch Toolbar */}
      <div className="flex flex-col gap-2.5 rounded-[8px] border border-[#E5E7EB] bg-white p-2.5 lg:flex-row lg:items-center">
        <div className="min-w-0 lg:w-[220px] lg:shrink-0">
          <label htmlFor="courses-search" className="sr-only">
            Search courses
          </label>
          <Input
            id="courses-search"
            type="search"
            placeholder="Search courses..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 max-sm:min-h-11 rounded-[6px] text-[13px]"
          />
        </div>

        <ResponsiveFilters
          className="lg:flex-1 lg:justify-end"
          activeCount={activeFilterCount}
          trailing={
            <div className="flex items-center gap-2 shrink-0">
              {/* Grid / List View Switch */}
              <div
                role="group"
                aria-label="Course view layout"
                className="flex h-9 items-center rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] p-0.5"
              >
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={() => setViewMode("grid")}
                      aria-pressed={viewMode === "grid"}
                      aria-label="Grid view"
                      className={`inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[4px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] motion-reduce:transition-none ${
                        viewMode === "grid"
                          ? "bg-white text-[#DE896A] shadow-xs"
                          : "text-[#64748B] hover:text-[#102747]"
                      }`}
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
                      className={`inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[4px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] motion-reduce:transition-none ${
                        viewMode === "list"
                          ? "bg-white text-[#DE896A] shadow-xs"
                          : "text-[#64748B] hover:text-[#102747]"
                      }`}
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
                    className="h-9 w-[34px] max-sm:h-11 max-sm:w-11 shrink-0 rounded-[6px]"
                  >
                    <RefreshCw
                      className={`h-4 w-4 text-[#64748B] ${
                        loading ? "animate-spin motion-reduce:animate-none text-[#DE896A]" : ""
                      }`}
                      aria-hidden="true"
                    />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Refresh courses</TooltipContent>
              </Tooltip>
            </div>
          }
        >
          {institutions.length > 0 && (
            <div className="w-full sm:w-[230px]" title={institutions.find((i) => i.id === institutionFilter)?.name}>
              <DropdownSelect
                aria-label="Filter by institution"
                value={institutionFilter}
                onValueChange={(val) => {
                  if (!val) return;
                  setInstitutionPick(val);
                  setPage(1);
                }}
                options={institutions.map((i) => ({ value: i.id, label: i.name }))}
                className="h-9 max-sm:min-h-11 rounded-[6px] text-[13px]"
              />
            </div>
          )}
          <div className="w-full sm:w-[164px]">
            <DropdownSelect
              aria-label="Filter by delivery mode"
              value={deliveryFilter}
              onValueChange={(val) => {
                setDeliveryFilter(val);
                setPage(1);
              }}
              options={deliveryOptions}
              className="h-9 max-sm:min-h-11 rounded-[6px] text-[13px]"
            />
          </div>
          <div className="w-full sm:w-[144px]">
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
                { value: "INACTIVE", label: "Status: Inactive" },
              ]}
              className="h-9 max-sm:min-h-11 rounded-[6px] text-[13px]"
            />
          </div>
        </ResponsiveFilters>
      </div>

      {/* 4. Courses Grid / List / States */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 min-[1600px]:grid-cols-4">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white"
            >
              <div className="flex h-[68px] items-center justify-between border-b border-[#F1F5F9] bg-[#FDF3F0] px-4">
                <Skeleton className="h-9 w-9 rounded-[8px]" />
                <Skeleton className="h-[22px] w-16 rounded-[6px]" />
              </div>
              <div className="space-y-3 p-4">
                <div className="space-y-1.5">
                  <Skeleton className="h-5 w-4/5" />
                  <Skeleton className="h-3.5 w-1/3" />
                </div>
                <Skeleton className="h-5 w-2/3" />
              </div>
            </div>
          ))}
        </div>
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
        <div className="flex min-h-[200px] flex-col items-center justify-center rounded-[8px] border border-[#E5E7EB] bg-white px-6 py-8 text-center">
          <span className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-[8px] bg-[#FDF3F0] text-[#DE896A]">
            <BookOpen className="h-5 w-5 stroke-[1.75]" aria-hidden="true" />
          </span>
          <p className="text-[15px] font-semibold text-[#102747]">
            {hasCourseFilters ? "No matching courses" : "No courses assigned"}
          </p>
          <p className="mt-1 max-w-md text-[13px] font-normal text-[#64748B]">
            {hasCourseFilters
              ? "Try adjusting your search or clearing the active filters."
              : "Courses appear here when one of your batches is linked to them."}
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
        <div className={courseGridClass}>
          {pagedRows.map((row, index) => {
            const name = String(row.name ?? "Untitled Course");
            const code = String(row.code ?? "");
            const status = String(row.status ?? "ACTIVE").toUpperCase();
            const moduleCount = Number(row.moduleCount ?? 0);
            const batchCount = Number(row.batchCount ?? 0);
            const cover = courseVisual(name, index);
            const Icon = cover.Icon;

            return (
              <article
                key={String(row.id)}
                style={{ animationDelay: `${Math.min(index, 8) * 35}ms` }}
                className={`${styles.cardEnter} group flex h-full w-full min-w-0 flex-col overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white transition-all duration-200 hover:border-[#DE896A]/35 hover:shadow-sm hover:shadow-black/[0.04] motion-reduce:transition-none`}
              >
                {/* Compact Course Cover */}
                <div
                  className={`relative flex h-[64px] shrink-0 items-center justify-between overflow-hidden border-b border-[#F1F5F9] px-4 ${cover.coverBg}`}
                >
                  {/* Subtle abstract radial dot pattern */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 opacity-80"
                    style={{
                      backgroundImage: `radial-gradient(${cover.patternColor} 1.25px, transparent 1.25px)`,
                      backgroundSize: "14px 14px",
                      maskImage: "linear-gradient(135deg, transparent 25%, black 100%)",
                      WebkitMaskImage: "linear-gradient(135deg, transparent 25%, black 100%)",
                    }}
                  />
                  <span
                    aria-hidden="true"
                    className={`relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border shadow-xs ${cover.iconBoxClass}`}
                  >
                    <Icon className="h-[18px] w-[18px] stroke-[1.75]" />
                  </span>
                  <div className="relative z-10">
                    <StatusBadge status={status} showDot />
                  </div>
                </div>

                {/* Card Body */}
                <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <h3 className="line-clamp-2 break-words text-[15px] font-semibold leading-[21px] text-[#102747]">
                      {name}
                    </h3>
                    {code && (
                      <p className="mt-0.5 truncate text-[12px] font-medium leading-4 text-[#64748B] tabular-nums">
                        {code}
                      </p>
                    )}
                  </div>

                  {/* Clean Inline Metadata */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12.5px] text-[#475569]">
                    <Badge
                      tone="neutral"
                      className="h-[22px] rounded-[6px] px-2 text-[11.5px] font-medium"
                    >
                      {formatDelivery(row.deliveryMode)}
                    </Badge>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Layers className="h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
                      <span>
                        {moduleCount} {moduleCount === 1 ? "module" : "modules"}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Users className="h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
                      <span>
                        {batchCount} {batchCount === 1 ? "batch" : "batches"}
                      </span>
                    </span>
                  </div>
                </div>

                {/* Course Action */}
                <div className="flex shrink-0 items-center justify-end border-t border-[#F1F5F9] px-4 py-2.5">
                  <Link
                    href={`/trainer/courses/${encodeURIComponent(String(row.id))}`}
                    className="group/link inline-flex h-7 items-center gap-1.5 rounded-[6px] px-2 text-[13px] font-medium text-[#8C4438] transition-colors duration-150 hover:bg-[#FDF3F0] hover:text-[#3F1C16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
                  >
                    <span>View course</span>
                    <ArrowRight
                      className="h-[15px] w-[15px] transition-transform duration-150 group-hover/link:translate-x-1 motion-reduce:transform-none"
                      aria-hidden="true"
                    />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        /* Functional List View */
        <div className="overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse">
              <thead className="border-b border-[#E5E7EB] bg-[#F6F7F9]">
                <tr className="h-[42px]">
                  <th
                    scope="col"
                    className="whitespace-nowrap px-4 text-left text-[13px] font-medium text-[#475569]"
                  >
                    Course
                  </th>
                  <th
                    scope="col"
                    className="whitespace-nowrap px-3 text-left text-[13px] font-medium text-[#475569]"
                  >
                    Delivery
                  </th>
                  <th
                    scope="col"
                    className="whitespace-nowrap px-3 text-center text-[13px] font-medium text-[#475569]"
                  >
                    Modules
                  </th>
                  <th
                    scope="col"
                    className="whitespace-nowrap px-3 text-center text-[13px] font-medium text-[#475569]"
                  >
                    Batches
                  </th>
                  <th
                    scope="col"
                    className="whitespace-nowrap px-3 text-left text-[13px] font-medium text-[#475569]"
                  >
                    Status
                  </th>
                  <th
                    scope="col"
                    className="whitespace-nowrap px-4 text-right text-[13px] font-medium text-[#475569]"
                  >
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {pagedRows.map((row, index) => {
                  const name = String(row.name ?? "Untitled Course");
                  const code = String(row.code ?? "");
                  const status = String(row.status ?? "ACTIVE").toUpperCase();
                  const cover = courseVisual(name, index);
                  const Icon = cover.Icon;

                  return (
                    <tr
                      key={String(row.id)}
                      className="transition-colors duration-150 hover:bg-[#FDF3F0] motion-reduce:transition-none"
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
                            <p className="truncate text-[13px] font-semibold text-[#102747]">
                              {name}
                            </p>
                            {code && (
                              <p className="truncate text-[12px] text-[#64748B] tabular-nums">
                                {code}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 align-middle">
                        <Badge
                          tone="neutral"
                          className="h-[22px] rounded-[6px] px-2 text-[11.5px] font-medium"
                        >
                          {formatDelivery(row.deliveryMode)}
                        </Badge>
                      </td>
                      <td className="px-3 py-3 text-center align-middle text-[13px] font-medium text-[#102747] tabular-nums">
                        {Number(row.moduleCount ?? 0)}
                      </td>
                      <td className="px-3 py-3 text-center align-middle text-[13px] font-medium text-[#102747] tabular-nums">
                        {Number(row.batchCount ?? 0)}
                      </td>
                      <td className="px-3 py-3 align-middle">
                        <StatusBadge status={status} showDot />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right align-middle">
                        <Link
                          href={`/trainer/courses/${encodeURIComponent(String(row.id))}`}
                          className="group/link inline-flex h-7 items-center gap-1.5 rounded-[6px] px-2 text-[13px] font-medium text-[#8C4438] transition-colors duration-150 hover:bg-[#FDF3F0] hover:text-[#3F1C16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
                        >
                          <span>View course</span>
                          <ArrowRight
                            className="h-[15px] w-[15px] transition-transform duration-150 group-hover/link:translate-x-1 motion-reduce:transform-none"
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

      {/* Pagination when dataset spans multiple pages */}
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
