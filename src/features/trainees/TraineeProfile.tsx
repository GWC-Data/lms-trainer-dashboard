"use client";
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { apiClient as api } from "@/services/api/apiClient";
import { parseApiError } from "@/lib/apiErrors";
import { usePublishCrumbTitle } from "@/lib/crumbTitles";
import { formatDateOnly } from "@/lib/dateOnly";
import { Button } from "@/components/ui/Button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StatusBadge, humanize } from "@/components/data/StatusBadge";
import { formatPercent, col } from "@/features/detail/columns";
import RelatedList from "@/features/detail/RelatedList";
import type { Envelope } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { useAppSelector } from "@/store/hooks";
import { traineeName } from "./TraineesPage";

const Item = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="min-w-0"><dt className="text-xs font-medium text-muted-foreground">{label}</dt><dd className="mt-1 break-words text-sm font-medium text-foreground">{children}</dd></div>
);
const Group = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="rounded-xl border border-border bg-card p-5 shadow-xs"><h2 className="mb-4 text-sm font-semibold text-foreground">{title}</h2><dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">{children}</dl></section>
);
const text = (value: unknown): ReactNode => (value == null || value === "" ? <span className="font-normal text-muted-foreground">Not provided</span> : String(value));

/**
 * Trainee profile (GET /trainees/:id, scoped to the trainer's batches by the backend). Only fields that apply
 * to the trainee type are shown: students get roll number/department/year, employees get employer details.
 */
export default function TraineeProfile({ id }: { id: string }) {
  const permissions = useAppSelector((state) => state.auth.user?.permissions ?? []);
  const [row, setRow] = useState<Row | null>(null);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setRow(null); setError("");
    api.get<Envelope<Row>>(`/trainees/${encodeURIComponent(id)}`)
      .then((response) => { if (!cancelled) setRow(response.data.data); })
      .catch((cause) => { if (!cancelled) setError(parseApiError(cause, "Unable to load this trainee.").message); });
    return () => { cancelled = true; };
  }, [id, tick]);

  usePublishCrumbTitle(id, row ? traineeName(row) : undefined);

  const back = <Link href="/trainer/trainees" className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />All trainees</Link>;
  if (error) return <div className="space-y-4">{back}<div role="alert" className="flex flex-col items-start gap-3 rounded-xl border border-border bg-card p-5"><p className="text-sm text-destructive">{error}</p><Button variant="outline" size="sm" onClick={() => setTick((v) => v + 1)}>Try again</Button></div></div>;
  if (!row) return <div className="space-y-4" role="status" aria-label="Loading"><div className="h-4 w-24 animate-pulse rounded bg-secondary" /><div className="h-7 w-64 animate-pulse rounded bg-secondary" /><div className="h-40 animate-pulse rounded-xl bg-secondary" /></div>;

  const isEmployee = row.traineeType === "EMPLOYEE";
  const batches = Array.isArray(row.assignedBatches) ? (row.assignedBatches as { batchId: string; batchName: string; courseName: string }[]) : [];
  const stats = [
    { label: "Attendance", value: formatPercent(row.attendancePct) || "—" },
    { label: "Progress", value: formatPercent(row.overallProgressPct) || "—" },
    { label: "Active enrollments", value: String(Number(row.activeEnrollmentCount ?? 0)) },
  ];
  return (
    <div className="space-y-5">
      {back}
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-page-title">{traineeName(row)}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{[row.registrationNumber, row.institutionName].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="flex items-center gap-2">{row.traineeType != null && <span className="text-helper text-muted-foreground">{humanize(String(row.traineeType))}</span>}<StatusBadge status={row.status} /></div>
      </header>

      <div className="grid gap-3 sm:grid-cols-3">
        {stats.map((stat) => (
          <div key={stat.label} className="rounded-xl border border-border bg-card px-4 py-3 shadow-xs"><p className="text-xs font-medium text-muted-foreground">{stat.label}</p><p className="mt-1 text-xl font-semibold tabular-nums text-foreground">{stat.value}</p></div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Group title="Personal information">
          <Item label="Full name">{traineeName(row)}</Item>
          <Item label="Email">{text(row.email)}</Item>
          <Item label="Phone">{text(row.phone)}</Item>
          <Item label="Date of birth">{row.dateOfBirth ? formatDateOnly(row.dateOfBirth) : text(null)}</Item>
          <Item label="Gender">{row.gender ? humanize(String(row.gender)) : text(null)}</Item>
        </Group>

        <Group title={isEmployee ? "Employment information" : "Academic information"}>
          <Item label="Registration number">{text(row.registrationNumber)}</Item>
          <Item label="Institution">{text(row.institutionName)}</Item>
          {isEmployee ? (
            <>
              <Item label="Employer">{text(row.employerName)}</Item>
              <Item label="Employee code">{text(row.employeeCode)}</Item>
              <Item label="Designation">{text(row.designation)}</Item>
            </>
          ) : (
            <>
              <Item label="Roll number">{text(row.rollNumber)}</Item>
              <Item label="Department">{text(row.department)}</Item>
              <Item label="Year of study">{text(row.yearOfStudy)}</Item>
            </>
          )}
          <Item label="Qualification">{text(row.qualification)}</Item>
        </Group>
      </div>

      <Group title="Training">
        {batches.length === 0 ? <Item label="Assigned batches">Not enrolled in any of your batches</Item> : batches.map((batch) => (
          <Item key={batch.batchId} label={batch.courseName}><Link href={`/trainer/batches/${encodeURIComponent(batch.batchId)}`} className="text-primary hover:underline">{batch.batchName}</Link></Item>
        ))}
      </Group>

      <Tabs defaultValue="attendance">
        <TabsList aria-label="Trainee records">
          {permissions.includes("attendance:read") && <TabsTrigger value="attendance">Attendance</TabsTrigger>}
          {permissions.includes("assessment:read") && <TabsTrigger value="assessments">Assessments</TabsTrigger>}
          {permissions.includes("certificate:read") && <TabsTrigger value="certificates">Certificates</TabsTrigger>}
        </TabsList>
        {permissions.includes("attendance:read") && (
          <TabsContent value="attendance"><RelatedList label="Attendance" path="/attendance/records" params={{ traineeId: id }} columns={[col("sessionDate", "Date", "date"), col("topic", "Session"), col("batchName", "Batch"), col("status", "Attendance", "status")]} emptyTitle="No attendance recorded yet" emptyHint="Attendance appears after a class session is marked." /></TabsContent>
        )}
        {permissions.includes("assessment:read") && (
          <TabsContent value="assessments"><RelatedList label="Assessment submissions" path="/assessment-submissions" params={{ traineeId: id }} columns={[col("assessmentTitle", "Assessment"), col("attemptNumber", "Attempt", "number"), col("obtainedMarks", "Marks", "number"), col("percentage", "Score", "percent"), col("status", "Status", "status")]} emptyTitle="No submissions yet" emptyHint="Submissions appear after the trainee attempts an assessment." /></TabsContent>
        )}
        {permissions.includes("certificate:read") && (
          <TabsContent value="certificates"><RelatedList label="Certificates" path="/certificates" params={{ traineeId: id }} columns={[col("certificateNumber", "Certificate no."), col("courseName", "Course"), col("issuedAt", "Issued", "date"), col("status", "Status", "status")]} emptyTitle="No certificates yet" emptyHint="Certificates are issued by an administrator after approval." /></TabsContent>
        )}
      </Tabs>
    </div>
  );
}
