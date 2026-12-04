"use client";

import { Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { StatusBadge } from "@/components/data/StatusBadge";
import RecordDetail from "@/features/detail/RecordDetail";
import RelatedList from "@/features/detail/RelatedList";
import { col } from "@/features/detail/columns";
import { resolveBatchStatus } from "@/lib/batchStatus";

function CourseDetailInner() {
  const id = String(useParams<{ id: string }>().id);
  const institutionId = useSearchParams().get("institutionId")?.trim() || "";
  const backHref = institutionId
    ? `/trainer/courses?institutionId=${encodeURIComponent(institutionId)}`
    : "/trainer/courses";

  return (
    <RecordDetail
      path="/courses"
      id={id}
      resourceLabel="course"
      titleKey="name"
      subtitleKeys={["code", "categoryName"]}
      backHref={backHref}
      backLabel="All courses"
      fields={[
        { key: "deliveryMode", label: "Delivery mode", kind: "enum" },
        { key: "durationHours", label: "Duration", kind: "number", suffix: " hours" },
        { key: "minAttendancePct", label: "Minimum attendance", kind: "percent" },
        { key: "minScorePct", label: "Minimum score", kind: "percent" },
        { key: "description", label: "Description" },
      ]}
      tabs={[
        {
          id: "modules",
          label: "Modules",
          permission: "module:read",
          content: (
            <RelatedList
              label="Modules"
              path={`/courses/${id}/modules`}
              columns={[
                col("sequence", "Order", "number"),
                col("title", "Module"),
                col("durationHours", "Hours", "number"),
              ]}
              emptyTitle="No modules yet"
              emptyHint="Modules for this course are created by your administrator."
            />
          ),
        },
        {
          id: "materials",
          label: "Learning materials",
          permission: "material:read",
          content: (
            <RelatedList
              label="Learning materials"
              path="/materials"
              params={{ courseId: id }}
              columns={[
                col("title", "Title"),
                col("type", "Type", "enum"),
                col("batchName", "Batch"),
                col("status", "Status", "status"),
              ]}
              emptyTitle="No learning materials yet"
              emptyHint="Link materials added for this course will appear here."
            />
          ),
        },
        {
          id: "batches",
          label: "Batches",
          permission: "batch:read",
          content: (
            <RelatedList
              label="Batches"
              path="/batches"
              params={institutionId ? { courseId: id, institutionId } : { courseId: id }}
              columns={[
                col("code", "Code"),
                col("name", "Batch"),
                col("institutionName", "Institution"),
                col("startDate", "Starts", "date"),
                col("endDate", "Ends", "date"),
                {
                  key: "effectiveStatus",
                  header: "Status",
                  cell: (row) => <StatusBadge status={resolveBatchStatus(row)} />,
                },
              ]}
              emptyTitle="No batches"
              emptyHint="You are not assigned to a batch of this course."
            />
          ),
        },
        {
          id: "assessments",
          label: "Assessments",
          permission: "assessment:read",
          content: (
            <RelatedList
              label="Assessments"
              path="/assessments"
              params={institutionId ? { courseId: id, institutionId } : { courseId: id }}
              columns={[
                col("title", "Title"),
                col("type", "Type", "enum"),
                col("batchName", "Batch"),
                col("totalMarks", "Marks", "number"),
                col("status", "Status", "status"),
              ]}
              emptyTitle="No assessments yet"
              emptyHint="Quizzes and assignments for this course will appear here."
            />
          ),
        },
      ]}
    />
  );
}

export default function CourseDetailPage() {
  return (
    <Suspense fallback={null}>
      <CourseDetailInner />
    </Suspense>
  );
}
