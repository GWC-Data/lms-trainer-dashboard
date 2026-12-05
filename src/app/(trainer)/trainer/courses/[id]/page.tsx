"use client";

import { Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { StatusBadge } from "@/components/data/StatusBadge";
import RecordDetail from "@/features/detail/RecordDetail";
import RelatedList from "@/features/detail/RelatedList";
import { col, linkCol } from "@/features/detail/columns";
import { assessmentHref, batchHref, materialHref, moduleHref } from "@/features/detail/rowLinks";
import { resolveBatchStatus } from "@/lib/batchStatus";

function CourseDetailInner() {
  const id = String(useParams<{ id: string }>().id);
  const institutionId = useSearchParams().get("institutionId")?.trim() || "";
  const backHref = institutionId
    ? `/trainer/courses?institutionId=${encodeURIComponent(institutionId)}`
    : "/trainer/courses";

  // Modules remember this page so their Back link returns here instead of the modules list.
  const selfHref = `/trainer/courses/${encodeURIComponent(id)}${institutionId ? `?institutionId=${encodeURIComponent(institutionId)}` : ""}`;
  const openModule = (row: Record<string, unknown>) => moduleHref(row, selfHref);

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
              params={institutionId ? { institutionId } : undefined}
              rowHref={openModule}
              columns={[
                col("sequence", "Order", "number"),
                linkCol("title", "Module", openModule),
                {
                  key: "batchName",
                  header: "Scope",
                  minWidth: 170,
                  cell: (row) => {
                    // Shared (admin) modules apply to every batch; a batch's own module says which batch and institution.
                    if (!row.batchId) return <span className="text-[13px] text-[#64748B]">Shared · All batches</span>;
                    const where = [row.batchName, row.institutionName].filter(Boolean).map(String).join(" · ");
                    return <span className="block min-w-0 truncate text-[13px] text-[#142B49]" title={where}>{where || "Batch"}</span>;
                  },
                },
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
              params={institutionId ? { courseId: id, scopeInstitutionId: institutionId } : { courseId: id }}
              rowHref={materialHref}
              columns={[
                linkCol("title", "Title", materialHref),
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
              rowHref={batchHref}
              columns={[
                col("code", "Code"),
                linkCol("name", "Batch", batchHref),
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
              rowHref={assessmentHref}
              columns={[
                linkCol("title", "Title", assessmentHref),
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
