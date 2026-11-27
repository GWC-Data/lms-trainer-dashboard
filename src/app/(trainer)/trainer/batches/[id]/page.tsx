"use client";
import { useParams } from "next/navigation";
import RecordDetail from "@/features/detail/RecordDetail";
import RelatedList from "@/features/detail/RelatedList";
import { col } from "@/features/detail/columns";

export default function BatchDetailPage() {
  const id = String(useParams<{ id: string }>().id);
  return (
    <RecordDetail
      path="/batches" id={id} titleKey="name" subtitleKeys={["code", "courseName"]} backHref="/trainer/batches" backLabel="All batches"
      fields={[
        { key: "institutionName", label: "Institution" },
        { key: "startDate", label: "Starts", kind: "date" },
        { key: "endDate", label: "Ends", kind: "date" },
        { key: "dailyStart", label: "Daily start", kind: "time" },
        { key: "dailyEnd", label: "Daily end", kind: "time" },
        { key: "capacity", label: "Capacity", kind: "number" },
        { key: "scheduleNotes", label: "Schedule notes" },
      ]}
      tabs={[
        { id: "trainees", label: "Trainees", permission: "trainee:read", content: <RelatedList label="Trainees" path="/trainees" params={{ batchId: id }} columns={[col("name", "Trainee", "name"), col("registrationNumber", "Registration no."), col("email", "Email"), col("attendancePct", "Attendance", "percent"), col("overallProgressPct", "Progress", "percent"), col("status", "Status", "status")]} emptyTitle="No trainees" emptyHint="No trainees are enrolled in this batch." /> },
        { id: "sessions", label: "Class sessions", permission: "attendance:read", content: <RelatedList label="Class sessions" path="/attendance/sessions" params={{ batchId: id }} columns={[col("sessionDate", "Date", "date"), col("startTime", "Starts", "time"), col("endTime", "Ends", "time"), col("topic", "Topic"), col("status", "Status", "status")]} emptyTitle="No class sessions yet" emptyHint="Create sessions from the Attendance page." /> },
        { id: "attendance", label: "Attendance records", permission: "attendance:read", content: <RelatedList label="Attendance records" path="/attendance/records" params={{ batchId: id }} columns={[col("name", "Trainee", "name"), col("sessionDate", "Date", "date"), col("topic", "Session"), col("status", "Attendance", "status")]} emptyTitle="No attendance recorded yet" emptyHint="Records appear after attendance is saved." /> },
        { id: "assessments", label: "Assessments", permission: "assessment:read", content: <RelatedList label="Assessments" path="/assessments" params={{ batchId: id }} columns={[col("title", "Title"), col("type", "Type", "enum"), col("totalMarks", "Marks", "number"), col("scheduledEnd", "Deadline", "date"), col("status", "Status", "status")]} emptyTitle="No assessments yet" emptyHint="Quizzes and assignments for this batch will appear here." /> },
        { id: "materials", label: "Learning materials", permission: "material:read", content: <RelatedList label="Learning materials" path="/materials" params={{ batchId: id }} columns={[col("title", "Title"), col("type", "Type", "enum"), col("courseName", "Course"), col("status", "Status", "status")]} emptyTitle="No learning materials yet" emptyHint="Materials shared with this batch will appear here." /> },
      ]}
    />
  );
}
