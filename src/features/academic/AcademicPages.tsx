"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Boxes,
  BrainCircuit,
  Calendar,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  Layers,
  RefreshCw,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { DropdownSelect } from "@/components/ui/Select";
import ListPage from "@/components/data/ListPage";
import { col } from "@/features/detail/columns";
import { listAll } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { onDataChanged } from "@/lib/dataEvents";
import { parseApiError } from "@/lib/apiErrors";
import { useAppSelector } from "@/store/hooks";

const COURSES_PAGE_SIZE = 12;

const openLink = (base: string, row: Row, label: string) => (
  <Button asChild variant="outline" size="sm"><Link href={`${base}/${encodeURIComponent(String(row.id))}`} aria-label={`Open ${label}`}>Open</Link></Button>
);

const formatDelivery = (value: unknown) => {
  const raw = String(value ?? "").trim();
  if (!raw) return "—";
  return raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
};

const courseIcon = (name: string) => {
  const lower = name.toLowerCase();
  if (lower.includes("generative") || lower.includes("ml") || lower.includes("neural")) return BrainCircuit;
  if (lower.includes("ai") || lower.includes("data")) return GraduationCap;
  return BookOpen;
};

export function CoursesPage() {
  const canRead = useAppSelector((state) => Boolean(state.auth.user?.permissions?.includes("course:read")));
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [deliveryFilter, setDeliveryFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [allCourses, setAllCourses] = useState<Row[]>([]);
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
      ? Promise.all([listAll("/courses"), listAll("/courses", { search: term })])
      : listAll("/courses").then((rows) => [rows, rows] as const);

    load
      .then(([full, matched]) => {
        if (cancelled) return;
        setAllCourses(full);
        setSearchRows(matched);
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

  const deliveryOptions = useMemo(() => {
    const modes = new Set<string>();
    for (const row of allCourses) {
      const mode = String(row.deliveryMode ?? "").trim().toUpperCase();
      if (mode) modes.add(mode);
    }
    return [
      { value: "ALL", label: "Delivery: All" },
      ...[...modes].map((m) => ({ value: m, label: `Delivery: ${formatDelivery(m)}` })),
    ];
  }, [allCourses]);

  const visibleRows = useMemo(() => {
    return searchRows.filter((row) => {
      if (deliveryFilter !== "ALL" && String(row.deliveryMode ?? "").trim().toUpperCase() !== deliveryFilter) {
        return false;
      }
      if (statusFilter !== "ALL" && String(row.status ?? "").trim().toUpperCase() !== statusFilter) {
        return false;
      }
      return true;
    });
  }, [searchRows, deliveryFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(visibleRows.length / COURSES_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedRows = useMemo(
    () => visibleRows.slice((safePage - 1) * COURSES_PAGE_SIZE, safePage * COURSES_PAGE_SIZE),
    [visibleRows, safePage]
  );

  const assignedCount = allCourses.length;
  const activeCount = useMemo(
    () => allCourses.filter((r) => String(r.status ?? "").trim().toUpperCase() === "ACTIVE").length,
    [allCourses]
  );
  const batchAssignmentsCount = useMemo(
    () => allCourses.reduce((sum, r) => sum + Number(r.batchCount ?? 0), 0),
    [allCourses]
  );

  if (!canRead) {
    return (
      <div role="alert" className="rounded-2xl border border-[#F3E3D9] bg-white p-6 text-sm text-[#102747]">
        Your account does not have access to courses.
      </div>
    );
  }

  const statCardClass =
    "flex items-center gap-4 rounded-[16px] border border-slate-300 bg-white px-5 py-4 shadow-md hover:shadow-lg hover:border-orange-400 transition-all";
  const filterControlClass =
    "border border-slate-300 hover:border-orange-400 focus:ring-2 focus:ring-orange-200 focus-visible:ring-2 focus-visible:ring-orange-200";

  return (
    <div className="space-y-5 pb-6">
      {/* A. Hero Banner */}
      <div className="relative flex items-center overflow-hidden rounded-[18px] border border-orange-200 bg-gradient-to-r from-white via-orange-50 to-orange-100/60 min-h-[144px] sm:min-h-[152px] shadow-md">
        <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-[50%] sm:block">
          <Image
            src="/assets/courses-banner.jpg"
            alt="Course management"
            fill
            className="object-cover object-[70%_48%]"
            priority
          />
          <div className="absolute inset-y-0 left-0 w-[55%] bg-gradient-to-r from-orange-50 via-orange-50/85 to-transparent" />
        </div>
        <div className="relative z-10 flex flex-col justify-center gap-1.5 px-6 py-5 sm:max-w-[58%] md:px-8">
          <div className="flex items-center gap-2.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-600">
            <span>COURSE MANAGEMENT</span>
            <span className="h-1 w-12 rounded-full bg-[#FF6500]" />
          </div>
          <h1 className="page-title !text-slate-900 !font-extrabold">
            My Courses
          </h1>
          <p className="page-subtitle !text-slate-600">
            Manage and explore your assigned courses.
          </p>
        </div>
      </div>

      {/* B. Three KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className={statCardClass}>
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-orange-100 text-orange-600">
            <BookOpen className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-2xl font-bold leading-tight text-slate-900 tabular-nums">{assignedCount}</p>
            <p className="text-xs font-medium text-slate-600 mt-0.5">Assigned courses</p>
          </div>
        </div>
        <div className={statCardClass}>
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-orange-100 text-orange-600">
            <Layers className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-2xl font-bold leading-tight text-slate-900 tabular-nums">{activeCount}</p>
            <p className="text-xs font-medium text-slate-600 mt-0.5">Active courses</p>
          </div>
        </div>
        <div className={statCardClass}>
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-orange-100 text-orange-600">
            <Users className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-2xl font-bold leading-tight text-slate-900 tabular-nums">{batchAssignmentsCount}</p>
            <p className="text-xs font-medium text-slate-600 mt-0.5">Batch assignments</p>
          </div>
        </div>
      </div>

      {/* C. Search and Filter Toolbar */}
      <div className="flex flex-col gap-3 rounded-[16px] border border-slate-300 bg-white px-3.5 py-2.5 shadow-md md:flex-row md:items-center md:justify-between">
        <div className="w-full md:max-w-[380px]">
          <label htmlFor="courses-search" className="sr-only">Search courses</label>
          <Input
            id="courses-search"
            type="search"
            placeholder="Search courses (2+ characters)"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={`h-10 rounded-xl ${filterControlClass}`}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="min-w-[148px] flex-1 sm:flex-initial">
            <DropdownSelect
              aria-label="Filter by delivery mode"
              value={deliveryFilter}
              onValueChange={(val) => { setDeliveryFilter(val); setPage(1); }}
              options={deliveryOptions}
              className={filterControlClass}
            />
          </div>
          <div className="min-w-[140px] flex-1 sm:flex-initial">
            <DropdownSelect
              aria-label="Filter by status"
              value={statusFilter}
              onValueChange={(val) => { setStatusFilter(val); setPage(1); }}
              className={filterControlClass}
              options={[
                { value: "ALL", label: "Status: All" },
                { value: "ACTIVE", label: "Status: Active" },
                { value: "INACTIVE", label: "Status: Inactive" },
              ]}
            />
          </div>
          <button
            type="button"
            onClick={reload}
            disabled={loading}
            aria-label="Refresh courses"
            title="Refresh courses"
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#102747] shadow-xs transition-colors hover:bg-[#FFF0E6] hover:text-[#FF6500] focus:outline-none disabled:opacity-50 cursor-pointer ${filterControlClass}`}
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin text-[#FF6500]" : ""}`} />
          </button>
        </div>
      </div>

      {/* D. Section Heading */}
      <div className="flex items-center gap-2.5 pt-1">
        <span className="h-5 w-1 rounded-full bg-[#FF6500]" aria-hidden="true" />
        <h2 className="section-heading !text-slate-900 !font-bold">Your Assigned Courses</h2>
      </div>

      {/* E. Course Cards Grid / States */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-56 rounded-[16px] border border-slate-300 bg-white p-5 shadow-md animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div role="alert" className="flex flex-col items-center gap-3 rounded-2xl border border-slate-300 bg-white px-6 py-12 text-center shadow-md">
          <p className="text-sm text-destructive">{error}</p>
          <Button variant="outline" size="sm" onClick={reload}>Try again</Button>
        </div>
      ) : visibleRows.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-slate-300 bg-white px-6 py-12 text-center shadow-md">
          <span className="mb-3.5 flex h-16 w-16 items-center justify-center rounded-2xl bg-orange-100 text-orange-600">
            <BookOpen className="h-8 w-8 stroke-[1.75]" aria-hidden="true" />
          </span>
          <p className="text-[16px] font-bold text-slate-900">
            {term || deliveryFilter !== "ALL" || statusFilter !== "ALL"
              ? "No courses match these filters"
              : "No courses assigned"}
          </p>
          <p className="mt-1 max-w-md text-xs text-slate-600">
            {term || deliveryFilter !== "ALL" || statusFilter !== "ALL"
              ? "Change or clear your search and filter selections."
              : "Courses appear here when one of your batches is linked to them."}
          </p>
        </div>
      ) : (
        <div
          className={
            pagedRows.length === 2
              ? "grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch w-full"
              : "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch w-full"
          }
        >
          {pagedRows.map((row) => {
            const name = String(row.name ?? "Untitled Course");
            const code = String(row.code ?? "");
            const status = String(row.status ?? "ACTIVE").toUpperCase();
            const isActive = status === "ACTIVE";
            const Icon = courseIcon(name);

            return (
              <div
                key={String(row.id)}
                className="flex h-full w-full min-w-0 flex-col justify-between rounded-[16px] border border-slate-300 bg-white p-5 shadow-md hover:shadow-lg hover:border-orange-400 hover:-translate-y-0.5 transition-all duration-200"
              >
                {/* Top section */}
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-orange-100 text-orange-600">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="truncate text-[17px] font-bold text-slate-900" title={name}>
                          {name}
                        </h3>
                        {code && (
                          <p className="truncate text-xs font-medium text-slate-500 mt-0.5">{code}</p>
                        )}
                      </div>
                    </div>

                    <span
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                        isActive
                          ? "border border-green-300 bg-[#ECFDF5] text-[#059669]"
                          : "border border-slate-300 bg-slate-100 text-slate-600"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          isActive ? "bg-[#10B981]" : "bg-slate-400"
                        }`}
                      />
                      {formatDelivery(status)}
                    </span>
                  </div>

                  {/* Divider */}
                  <div className="my-4 border-t border-slate-200" />

                  {/* Middle section: 3 aligned metric columns */}
                  <div className="grid grid-cols-3 gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-1 text-xs font-medium text-slate-600">
                        <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">Delivery</span>
                      </div>
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {formatDelivery(row.deliveryMode)}
                      </p>
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-1 text-xs font-medium text-slate-600">
                        <Layers className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">Modules</span>
                      </div>
                      <p className="text-sm font-semibold text-slate-900 tabular-nums">
                        {Number(row.moduleCount ?? 0)}
                      </p>
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-1 text-xs font-medium text-slate-600">
                        <Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">Batches</span>
                      </div>
                      <p className="text-sm font-semibold text-slate-900 tabular-nums">
                        {Number(row.batchCount ?? 0)}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Bottom section: Full-width Open Course action */}
                <Link
                  href={`/trainer/courses/${encodeURIComponent(String(row.id))}`}
                  className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl border border-orange-200 bg-orange-100 py-2.5 text-sm font-semibold text-orange-700 transition-colors hover:bg-orange-500 hover:text-white"
                >
                  <span>Open Course</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination when dataset spans multiple pages */}
      {!error && totalPages > 1 && (
        <div className="flex items-center justify-between rounded-2xl border border-slate-300 bg-white px-4 py-3 text-xs text-slate-600 shadow-md">
          <span className="tabular-nums">
            {visibleRows.length} {visibleRows.length === 1 ? "course" : "courses"} · Page {safePage} of {totalPages}
          </span>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setPage(safePage - 1)} disabled={safePage <= 1 || loading}>
              <ChevronLeft className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
              Previous
            </Button>
            <Button variant="outline" size="sm" onClick={() => setPage(safePage + 1)} disabled={safePage >= totalPages || loading}>
              Next
              <ChevronRight className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export function BatchesPage() {
  const canReadCourses = useAppSelector((state) => Boolean(state.auth.user?.permissions?.includes("course:read")));
  const [courses, setCourses] = useState<Row[]>([]);
  const [coursesError, setCoursesError] = useState("");
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    if (!canReadCourses) return;
    let cancelled = false;
    setCoursesError("");
    listAll("/courses")
      .then((rows) => { if (!cancelled) setCourses(rows); })
      .catch((cause) => { if (!cancelled) setCoursesError(parseApiError(cause, "Unable to load course filter options.").message); });
    return () => { cancelled = true; };
  }, [canReadCourses, reloadNonce]);

  return (
    <ListPage
      title="Batches" subtitle="Batches assigned to you." permission="batch:read" path="/batches"
      searchPlaceholder="Search batches (2+ characters)"
      filters={[{ key: "courseId", label: "Course", allLabel: "All courses", options: courses.map((c) => ({ value: String(c.id), label: String(c.name) })) }]}
      columns={[
        { key: "name", header: "Batch", cell: (row) => <div className="min-w-[10rem]"><p className="font-medium text-[#102747]">{String(row.name)}</p><p className="text-helper text-[#64748B]">{String(row.code ?? "")}</p></div> },
        col("courseName", "Course"), col("institutionName", "Institution"), col("startDate", "Starts", "date"), col("endDate", "Ends", "date"),
        col("enrolledCount", "Trainees", "number"), col("status", "Status", "status"),
      ]}
      emptyTitle="No batches assigned" emptyHint="You will see a batch once an administrator assigns you to it." emptyIcon={Layers}
      actions={(row) => openLink("/trainer/batches", row, String(row.name))}
    >
      {coursesError && (
        <p role="alert" className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-destructive">
          <span>{coursesError}</span>
          <button type="button" onClick={() => setReloadNonce((n) => n + 1)} className="font-semibold underline">Retry</button>
        </p>
      )}
    </ListPage>
  );
}

export function ModulesPage() {
  const canReadCourses = useAppSelector((state) => Boolean(state.auth.user?.permissions?.includes("course:read")));
  const [courses, setCourses] = useState<Row[]>([]);
  const [courseId, setCourseId] = useState("");
  const [coursesLoading, setCoursesLoading] = useState(false);
  const [coursesError, setCoursesError] = useState("");
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    if (!canReadCourses) return;
    let cancelled = false;
    setCoursesLoading(true);
    setCoursesError("");
    listAll("/courses")
      .then((rows) => {
        if (cancelled) return;
        setCourses(rows);
        setCourseId((current) => current || (rows.length === 1 ? String(rows[0].id) : ""));
      })
      .catch((cause) => {
        if (!cancelled) setCoursesError(parseApiError(cause, "Unable to load courses.").message);
      })
      .finally(() => {
        if (!cancelled) setCoursesLoading(false);
      });
    return () => { cancelled = true; };
  }, [canReadCourses, reloadNonce]);

  return (
    <ListPage
      title="Course modules" subtitle="The modules of a course, in teaching order." permission="module:read"
      path={`/courses/${encodeURIComponent(courseId)}/modules`} enabled={Boolean(courseId)}
      columns={[col("sequence", "Order", "number"), col("title", "Module"), col("description", "Description"), col("durationHours", "Hours", "number")]}
      caption="Course modules"
      emptyTitle={courseId ? "No modules for this course" : "Select a course"}
      emptyHint={courseId ? "Modules are created by your administrator and will appear here once published." : "Choose a course to see its modules."}
      emptyIcon={Boxes}
    >
      <div className="max-w-xs space-y-1.5">
        <label htmlFor="m-course-select" className="block text-xs font-medium text-[#64748B]">Course</label>
        <DropdownSelect
          id="m-course-select"
          value={courseId}
          onValueChange={setCourseId}
          disabled={coursesLoading && courses.length === 0}
          placeholder={coursesLoading ? "Loading courses…" : "Select a course"}
          options={[
            { value: "", label: coursesLoading ? "Loading courses…" : "Select a course" },
            ...courses.map((c) => ({ value: String(c.id), label: String(c.name) })),
          ]}
        />
        {coursesError ? (
          <p role="alert" className="flex items-center gap-2 text-xs text-destructive">
            <span>{coursesError}</span>
            <button type="button" onClick={() => setReloadNonce((n) => n + 1)} className="font-semibold underline hover:text-[#FF6500]">Retry</button>
          </p>
        ) : (
          <p className="text-helper text-[#64748B]">Trainers can view modules; an administrator creates and edits them.</p>
        )}
      </div>
    </ListPage>
  );
}
