"use client";
import { useEffect, useState } from "react";
import { ClipboardList, PencilLine, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input } from "@/components/ui/Input";
import { PageHeader } from "@/components/layouts/PageHeader";
import { DataTable, type Column } from "@/components/data/DataTable";
import { StatusBadge } from "@/components/data/StatusBadge";
import { useListQuery } from "@/hooks/useListQuery";
import { useAppSelector } from "@/store/hooks";
import { mutate } from "@/features/workspace/api";
import ResourceWorkspace from "@/features/workspace/ResourceWorkspace";
import type { Row } from "@/features/workspace/resources";
import { formatDateOnly } from "@/lib/dateOnly";
import { parseApiError } from "@/lib/apiErrors";
import AssessmentForm, { type AssessmentKind } from "./AssessmentForm";

const COPY = {
  QUIZ: { title: "Quizzes", noun: "quiz", subtitle: "Create quizzes for your batches, add questions, then publish.", empty: "No quizzes yet", hint: "Create a quiz for one of your batches, add its questions, then publish it so trainees can attempt it." },
  ASSIGNMENT: { title: "Assignments", noun: "assignment", subtitle: "Create assignments, add their questions, then publish for trainees.", empty: "No assignments yet", hint: "Create an assignment for one of your batches. Add its questions and marks, then publish it." },
} as const;

const num = (value: unknown) => Number(value ?? 0);

/** Window of availability as whole days, e.g. "25 Nov 2026 – 30 Nov 2026". */
const windowText = (row: Row) => {
  const from = formatDateOnly(row.scheduledStart);
  const to = formatDateOnly(row.scheduledEnd);
  if (from && to) return `${from} – ${to}`;
  if (from) return `From ${from}`;
  if (to) return `Until ${to}`;
  return "Always open once published";
};

export default function AssessmentsPage({ kind }: { kind: AssessmentKind }) {
  const copy = COPY[kind];
  const permissions = useAppSelector((state) => state.auth.user?.permissions ?? []);
  const canRead = permissions.includes("assessment:read");
  const canCreate = permissions.includes("assessment:create");
  const canUpdate = permissions.includes("assessment:update");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Row | null>(null);
  const [questionsFor, setQuestionsFor] = useState<Row | null>(null);
  const [publishTarget, setPublishTarget] = useState<Row | null>(null);
  const [busyId, setBusyId] = useState("");

  useEffect(() => {
    const next = search.trim();
    const resolved = next.length >= 2 ? next : "";
    if (resolved === term) return;
    const id = setTimeout(() => { setTerm(resolved); setPage(1); }, 400);
    return () => clearTimeout(id);
  }, [search, term]);

  const list = useListQuery("/assessments", { assessmentType: kind, search: term || undefined }, page, pageSize, canRead);

  const confirmPublish = async () => {
    if (!publishTarget) return;
    const targetId = String(publishTarget.id);
    setBusyId(targetId);
    try {
      await mutate("put", `/assessments/${encodeURIComponent(targetId)}`, { status: "PUBLISHED" });
      toast.success(`${copy.title.slice(0, -1)} published.`);
      setPublishTarget(null);
    } catch (cause) {
      toast.error(parseApiError(cause, "Unable to publish.").message);
    } finally { setBusyId(""); }
  };

  if (!canRead) {
    return (
      <div role="alert" className="rounded-2xl border border-[#F3E3D9] bg-white p-6 text-sm text-[#102747]">
        Your account does not have access to {copy.title.toLowerCase()}.
      </div>
    );
  }

  const columns: Column[] = [
    { key: "title", header: "Title", cell: (row) => <div className="min-w-[10rem]"><p className="font-medium text-[#102747]">{String(row.title)}</p><p className="text-helper text-[#64748B]">{String(row.courseName ?? "")}</p></div> },
    { key: "batchName", header: "Batch", cell: (row) => <span>{String(row.batchName ?? "—")}</span> },
    { key: "window", header: "Availability", cell: (row) => <span className="whitespace-nowrap text-helper text-[#64748B]">{windowText(row)}</span> },
    { key: "questions", header: "Questions", align: "right", cell: (row) => <span>{num(row.questionCount)}</span> },
    { key: "marks", header: "Total marks", align: "right", cell: (row) => <span>{num(row.totalMarks)}</span> },
    { key: "submissions", header: "Submissions", align: "right", cell: (row) => <span>{num(row.submissionCount)}</span> },
    { key: "status", header: "Status", cell: (row) => <StatusBadge status={row.status} /> },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title={copy.title}
        subtitle={copy.subtitle}
        action={
          canCreate ? (
            <Button onClick={() => { setEditing(null); setFormOpen(true); }}><Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />Create {copy.noun}</Button>
          ) : (
            <p className="text-helper text-[#64748B]">Your role cannot create {copy.noun}s.</p>
          )
        }
      />

      <div className="max-w-sm">
        <label htmlFor="assess-search" className="sr-only">Search {copy.title.toLowerCase()}</label>
        <Input id="assess-search" type="search" placeholder={`Search ${copy.title.toLowerCase()} (2+ characters)`} value={search} onChange={(event) => setSearch(event.target.value)} />
      </div>

      <DataTable
        caption={copy.title}
        columns={columns}
        rows={list.rows}
        rowKey={(row) => String(row.id)}
        loading={list.loading}
        error={list.error}
        onRetry={list.reload}
        emptyTitle={term ? `No ${copy.noun}s match your search` : copy.empty}
        emptyHint={term ? "Try a different word." : copy.hint}
        emptyIcon={kind === "QUIZ" ? ClipboardList : PencilLine}
        page={page}
        totalPages={list.totalPages}
        totalRecords={list.totalRecords}
        onPage={setPage}
        pageSize={pageSize}
        onPageSize={(size) => { setPageSize(size); setPage(1); }}
        actions={(row) => (
          <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
            <Button variant="ghost" size="sm" onClick={() => setQuestionsFor(row)}>Questions</Button>
            {canUpdate && <Button variant="ghost" size="sm" onClick={() => { setEditing(row); setFormOpen(true); }}>Edit</Button>}
            {canUpdate && row.status === "DRAFT" && (
              <Button variant="outline" size="sm" disabled={busyId === String(row.id) || num(row.questionCount) === 0} title={num(row.questionCount) === 0 ? "Add at least one question before publishing" : undefined} onClick={() => setPublishTarget(row)}>Publish</Button>
            )}
          </div>
        )}
      />

      {questionsFor && (
        <section aria-label={`Questions for ${String(questionsFor.title)}`} className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="section-heading">Questions · {String(questionsFor.title)}</h2>
            <Button variant="ghost" size="sm" onClick={() => setQuestionsFor(null)}>Close</Button>
          </div>
          <ResourceWorkspace initial="questions" lockSection parentId={String(questionsFor.id)} title="Question paper" subtitle={kind === "ASSIGNMENT" ? "Each question carries its own marks" : "Marks add up to the total"} createLabel="Add question" emptyTitle="No questions yet" emptyHint="Add at least one question before this can be published." />
        </section>
      )}

      <AssessmentForm kind={kind} row={editing} open={formOpen} onClose={() => setFormOpen(false)} />

      <ConfirmDialog
        open={Boolean(publishTarget)}
        onOpenChange={(next) => { if (!next) setPublishTarget(null); }}
        title={`Publish ${copy.noun}?`}
        description={`Publish "${String(publishTarget?.title ?? "")}"? Trainees in the batch will be able to see and attempt it.`}
        confirmLabel="Publish"
        busy={Boolean(publishTarget && busyId === String(publishTarget.id))}
        onConfirm={confirmPublish}
      />
    </div>
  );
}
