"use client";
import { useEffect, useState, type ComponentType } from "react";
import Link from "next/link";
import { Award, FileCheck2, UserCheck, Users } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogBody } from "@/components/ui/Dialog";
import { DataTable, type Column } from "@/components/data/DataTable";
import { StatusBadge } from "@/components/data/StatusBadge";
import { col, formatPercent } from "@/features/detail/columns";
import { useListQuery } from "@/hooks/useListQuery";
import { useAppSelector } from "@/store/hooks";
import { formatDateOnly } from "@/lib/dateOnly";
import type { Row } from "@/features/workspace/resources";
import SubmissionReview from "@/features/workspace/SubmissionReview";
import CertificateRecommendations from "./CertificateRecommendations";

const personName = (row: Row) => [row.firstName, row.lastName].filter(Boolean).join(" ") || String(row.traineeName ?? row.email ?? "Trainee");

function useSearch() {
  const [value, setValue] = useState("");
  const [term, setTerm] = useState("");
  useEffect(() => {
    const id = setTimeout(() => { const next = value.trim(); setTerm(next.length >= 2 ? next : ""); }, 400);
    return () => clearTimeout(id);
  }, [value]);
  return { value, setValue, term };
}

/** A paged table bound to one backend list, with optional search and row actions. */
function ReportTable({ caption, path, params, columns, emptyTitle, emptyHint, emptyIcon, searchLabel, actions, enabled = true }: {
  caption: string; path: string; params?: Record<string, string>; columns: Column[]; emptyTitle: string; emptyHint: string;
  emptyIcon?: ComponentType<{ className?: string }>; searchLabel?: string; actions?: (row: Row) => React.ReactNode; enabled?: boolean;
}) {
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const search = useSearch();
  const list = useListQuery(path, { ...(params ?? {}), search: searchLabel ? search.term || undefined : undefined }, page, size, enabled);
  return (
    <div className="space-y-3">
      {searchLabel && (
        <div className="max-w-sm">
          <label htmlFor={`${path}-search`} className="sr-only">{searchLabel}</label>
          <Input id={`${path}-search`} type="search" placeholder={searchLabel} value={search.value} onChange={(event) => { search.setValue(event.target.value); setPage(1); }} />
        </div>
      )}
      <DataTable caption={caption} columns={columns} rows={list.rows} rowKey={(row) => String(row.id)} loading={list.loading} error={list.error} onRetry={list.reload}
        emptyTitle={search.term ? "Nothing matches your search" : emptyTitle} emptyHint={search.term ? "Try a different word." : emptyHint} emptyIcon={emptyIcon}
        page={page} totalPages={list.totalPages} totalRecords={list.totalRecords} onPage={setPage} pageSize={size} onPageSize={(next) => { setSize(next); setPage(1); }} actions={actions} />
    </div>
  );
}

export default function ReportsPage() {
  const permissions = useAppSelector((state) => state.auth.user?.permissions ?? []);
  const has = (code: string) => permissions.includes(code);
  const [reviewing, setReviewing] = useState<Row | null>(null);
  const [tab, setTab] = useState("");
  const tabs = [
    has("assessment:read") && { id: "submissions", label: "Assessment submissions" },
    has("trainee:read") && { id: "progress", label: "Trainee progress" },
    has("attendance:read") && { id: "attendance", label: "Attendance records" },
    has("certificate:recommend") && { id: "recommend", label: "Certificate recommendation" },
    has("certificate:read") && { id: "certificates", label: "Certificate status" },
  ].filter(Boolean) as { id: string; label: string }[];
  const active = tab || tabs[0]?.id || "";
  const [visited, setVisited] = useState<Record<string, boolean>>(() => (active ? { [active]: true } : {}));

  useEffect(() => {
    if (active && !visited[active]) {
      setVisited((prev) => ({ ...prev, [active]: true }));
    }
  }, [active, visited]);

  const handleTabChange = (nextTab: string) => {
    setTab(nextTab);
    setVisited((prev) => (prev[nextTab] ? prev : { ...prev, [nextTab]: true }));
  };

  if (tabs.length === 0) return <div role="alert" className="rounded-xl border border-border bg-card p-6 text-sm">Your account does not have access to reports.</div>;

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-page-title">Reports</h1>
        <p className="mt-1 text-sm text-muted-foreground">Submissions, attendance, progress and certificates for your batches.</p>
      </header>

      <Tabs value={active} onValueChange={handleTabChange}>
        <TabsList aria-label="Report sections">{tabs.map((t) => <TabsTrigger key={t.id} value={t.id}>{t.label}</TabsTrigger>)}</TabsList>

        {has("assessment:read") && (
          <TabsContent value="submissions" forceMount className="data-[state=inactive]:hidden">
            <ReportTable caption="Assessment submissions" path="/assessment-submissions" enabled={Boolean(visited.submissions)}
              columns={[
                { key: "trainee", header: "Trainee", cell: (row) => <div><p className="font-medium">{personName(row)}</p><p className="text-helper text-muted-foreground tabular-nums">{String(row.registrationNumber ?? "")}</p></div> },
                col("assessmentTitle", "Assessment"), col("attemptNumber", "Attempt", "number"),
                { key: "marks", header: "Marks", align: "right", cell: (row) => <span>{row.obtainedMarks == null ? "—" : `${Number(row.obtainedMarks)} / ${Number(row.totalMarks ?? 0)}`}</span> },
                col("percentage", "Score", "percent"), col("status", "Status", "status"),
                { key: "submittedAt", header: "Submitted", cell: (row) => <span className="whitespace-nowrap tabular-nums text-helper text-muted-foreground">{row.submittedAt ? formatDateOnly(row.submittedAt) : "—"}</span> },
              ]}
              emptyTitle="No submissions yet" emptyHint="Trainee submissions appear here once they attempt a published quiz or assignment." emptyIcon={FileCheck2}
              actions={has("assessment:evaluate") ? (row) => (row.status === "IN_PROGRESS" ? null : <Button variant="outline" size="sm" onClick={() => setReviewing(row)}>Review</Button>) : undefined} />
          </TabsContent>
        )}

        {has("trainee:read") && (
          <TabsContent value="progress" forceMount className="data-[state=inactive]:hidden">
            <ReportTable caption="Trainee progress" path="/trainees" searchLabel="Search trainees (2+ characters)" enabled={Boolean(visited.progress)}
              columns={[
                { key: "name", header: "Trainee", cell: (row) => <div><p className="font-medium">{personName(row)}</p><p className="text-helper text-muted-foreground tabular-nums">{String(row.registrationNumber ?? "")}</p></div> },
                { key: "attendancePct", header: "Attendance", align: "right", cell: (row) => <span>{formatPercent(row.attendancePct) || "—"}</span> },
                { key: "overallProgressPct", header: "Progress", align: "right", cell: (row) => <span>{formatPercent(row.overallProgressPct) || "—"}</span> },
                col("status", "Status", "status"),
              ]}
              emptyTitle="No trainees found" emptyHint="Trainees appear here once they are enrolled in one of your batches." emptyIcon={Users}
              actions={(row) => <Button asChild variant="outline" size="sm"><Link href={`/trainer/trainees/${encodeURIComponent(String(row.id))}`}>View profile</Link></Button>} />
          </TabsContent>
        )}

        {has("attendance:read") && (
          <TabsContent value="attendance" forceMount className="data-[state=inactive]:hidden">
            <ReportTable caption="Attendance records" path="/attendance/records" searchLabel="Search by trainee (2+ characters)" enabled={Boolean(visited.attendance)}
              columns={[
                { key: "name", header: "Trainee", cell: (row) => <span className="font-medium">{personName(row)}</span> },
                col("sessionDate", "Date", "date"), col("topic", "Session"), col("batchName", "Batch"), col("status", "Attendance", "status"),
              ]}
              emptyTitle="No attendance recorded yet" emptyHint="Records appear after attendance is saved for a class session." emptyIcon={UserCheck} />
          </TabsContent>
        )}

        {has("certificate:recommend") && (
          <TabsContent value="recommend" forceMount className="data-[state=inactive]:hidden">
            {visited.recommend && <CertificateRecommendations />}
          </TabsContent>
        )}

        {has("certificate:read") && (
          <TabsContent value="certificates" forceMount className="data-[state=inactive]:hidden">
            <div className="space-y-4">
              <section aria-label="Recommendations" className="space-y-2">
                <h2 className="text-[17px] font-semibold text-[#1E293B]">Recommendations and approvals</h2>
                <ReportTable caption="Certificate recommendations" path="/certificates/requests" enabled={Boolean(visited.certificates)}
                  columns={[
                    { key: "trainee", header: "Trainee", cell: (row) => <span className="font-medium">{personName(row)}</span> },
                    col("courseName", "Course"), col("attendancePct", "Attendance", "percent"), col("scorePct", "Score", "percent"), col("status", "Status", "status"),
                  ]}
                  emptyTitle="No recommendations yet" emptyHint="Recommend an eligible trainee from the Certificate recommendation tab." emptyIcon={Award} />
              </section>
              <section aria-label="Issued certificates" className="space-y-2">
                <h2 className="text-[17px] font-semibold text-[#1E293B]">Issued certificates</h2>
                <ReportTable caption="Issued certificates" path="/certificates" enabled={Boolean(visited.certificates)}
                  columns={[
                    col("certificateNumber", "Certificate no."),
                    { key: "trainee", header: "Trainee", cell: (row) => <span className="font-medium">{personName(row)}</span> },
                    col("courseName", "Course"), col("issuedAt", "Issued", "date"), col("status", "Status", "status"),
                  ]}
                  emptyTitle="No certificates issued" emptyHint="Certificates are issued by an administrator after approval." emptyIcon={Award} />
              </section>
            </div>
          </TabsContent>
        )}
      </Tabs>

      <Dialog open={Boolean(reviewing)} onOpenChange={(open) => { if (!open) setReviewing(null); }}>
        <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-[740px] p-0 flex flex-col">
          <DialogHeader>
            <DialogTitle>{reviewing ? String(reviewing.assessmentTitle) : ""}</DialogTitle>
            <DialogDescription>{reviewing ? `${personName(reviewing)} · attempt ${Number(reviewing.attemptNumber ?? 1)}` : ""}</DialogDescription>
          </DialogHeader>
          <DialogBody>
            {reviewing && <SubmissionReview id={String(reviewing.id)} canEvaluate={has("assessment:evaluate")} onSaved={() => undefined} />}
          </DialogBody>
        </DialogContent>
      </Dialog>
    </div>
  );
}
