"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, Boxes, Layers } from "lucide-react";
import { Button } from "@/components/ui/Button";
import ListPage from "@/components/data/ListPage";
import { col } from "@/features/detail/columns";
import { listAll } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { useAppSelector } from "@/store/hooks";

const openLink = (base: string, row: Row, label: string) => (
  <Button asChild variant="outline" size="sm"><Link href={`${base}/${encodeURIComponent(String(row.id))}`} aria-label={`Open ${label}`}>Open</Link></Button>
);

export function CoursesPage() {
  return (
    <ListPage
      title="Courses" subtitle="Courses delivered to your batches." permission="course:read" path="/courses"
      searchPlaceholder="Search courses (2+ characters)"
      columns={[
        { key: "name", header: "Course", cell: (row) => <div className="min-w-[10rem]"><p className="font-medium text-foreground">{String(row.name)}</p><p className="text-helper text-muted-foreground">{String(row.code ?? "")}</p></div> },
        col("categoryName", "Category"), col("deliveryMode", "Delivery", "enum"), col("durationHours", "Hours", "number"),
        col("moduleCount", "Modules", "number"), col("batchCount", "Your batches", "number"), col("status", "Status", "status"),
      ]}
      emptyTitle="No courses assigned" emptyHint="Courses appear here when one of your batches is linked to them." emptyIcon={BookOpen}
      actions={(row) => openLink("/trainer/courses", row, String(row.name))}
    />
  );
}

export function BatchesPage() {
  const canReadCourses = useAppSelector((state) => Boolean(state.auth.user?.permissions?.includes("course:read")));
  const [courses, setCourses] = useState<Row[]>([]);
  useEffect(() => {
    if (!canReadCourses) return;
    let cancelled = false;
    listAll("/courses").then((rows) => { if (!cancelled) setCourses(rows); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [canReadCourses]);
  return (
    <ListPage
      title="Batches" subtitle="Batches assigned to you." permission="batch:read" path="/batches"
      searchPlaceholder="Search batches (2+ characters)"
      filters={[{ key: "courseId", label: "Course", allLabel: "All courses", options: courses.map((c) => ({ value: String(c.id), label: String(c.name) })) }]}
      columns={[
        { key: "name", header: "Batch", cell: (row) => <div className="min-w-[10rem]"><p className="font-medium text-foreground">{String(row.name)}</p><p className="text-helper text-muted-foreground">{String(row.code ?? "")}</p></div> },
        col("courseName", "Course"), col("institutionName", "Institution"), col("startDate", "Starts", "date"), col("endDate", "Ends", "date"),
        col("enrolledCount", "Trainees", "number"), col("status", "Status", "status"),
      ]}
      emptyTitle="No batches assigned" emptyHint="You will see a batch once an administrator assigns you to it." emptyIcon={Layers}
      actions={(row) => openLink("/trainer/batches", row, String(row.name))}
    />
  );
}

export function ModulesPage() {
  const canReadCourses = useAppSelector((state) => Boolean(state.auth.user?.permissions?.includes("course:read")));
  const [courses, setCourses] = useState<Row[]>([]);
  const [courseId, setCourseId] = useState("");
  useEffect(() => {
    if (!canReadCourses) return;
    let cancelled = false;
    listAll("/courses").then((rows) => { if (!cancelled) { setCourses(rows); setCourseId((current) => current || (rows.length === 1 ? String(rows[0].id) : "")); } }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [canReadCourses]);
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
      <div>
        <label htmlFor="m-course-select" className="mb-1.5 block text-xs font-medium text-muted-foreground">Course</label>
        <select id="m-course-select" className="h-control min-w-56 rounded-xl border border-[#F1E4DC] bg-white px-3 text-control text-[#1E293B] focus-visible:outline-none focus-visible:border-[#EA580C] focus-visible:ring-2 focus-visible:ring-[#EA580C]/15" value={courseId} onChange={(event) => setCourseId(event.target.value)}>
          <option value="">Select a course</option>
          {courses.map((c) => <option key={String(c.id)} value={String(c.id)}>{String(c.name)}</option>)}
        </select>
        <p className="mt-1.5 text-helper text-muted-foreground">Trainers can view modules; an administrator creates and edits them.</p>
      </div>
    </ListPage>
  );
}
