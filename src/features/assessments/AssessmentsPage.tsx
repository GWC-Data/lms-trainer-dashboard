"use client";
import { useEffect, useState } from "react";
import { ClipboardList, PencilLine, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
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
  const canCreate = permissions.includes("assessment:create");
  const canUpdate = permissions.includes("assessment:update");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Row | null>(null);
  const [questionsFor, setQuestionsFor] = useState<Row | null>(null);
  const [busyId, setBusyId] = useState("");

  useEffect(() => {
    const id = setTimeout(() => { const next = search.trim(); setTerm(next.length >= 2 ? next : ""); setPage(1); }, 400);
    return () => clearTimeout(id);
  }, [search]);

  const list = useListQuery("/assessments", { assessmentType: kind, search: term || undefined }, page, pageSize, permissions.includes("assessment:read"));

  const publish = async (row: Row) => {
    if (!window.confirm(`Publish "${String(row.title)}"? Trainees in the batch will be able to see it.`)) return;
    setBusyId(String(row.id));
    try {
      await mutate("put", `/assessments/${encodeURIComponent(String(row.id))}`, { status: "PUBLISHED" });
      toast.success(`${copy.title.slice(0, -1)} published.`);
    } catch (cause) {
      toast.error(parseApiError(cause, "Unable to publish.").message);
    } finally { setBusyId(""); }
  };

  const columns: Column[] = [
    { key: "title", header: "Title", cell: (row) => <div className="min-w-[10rem]"><p className="font-medium text-foreground">{String(row.title)}</p><p className="text-helper text-muted-foreground">{String(row.courseName ?? "")}</p></div> },
    { key: "batchName", header: "Batch", cell: (row) => <span>{String(row.batchName ?? "—")}</span> },
    { key: "window", header: "Availability", cell: (row) => <span className="whitespace-nowrap text-helper text-muted-foreground">{windowText(row)}</span> },
    { key: "questions", header: "Questions", align: "right", cell: (row) => <span>{num(row.questionCount)}</span> },
    { key: "marks", header: "Total marks", align: "right", cell: (row) => <span>{num(row.totalMarks)}</span> },
    { key: "submissions", header: "Submissions", align: "right", cell: (row) => <span>{num(row.submissionCount)}</span> },
    { key: "status", header: "Status", cell: (row) => <StatusBadge status={row.status} /> },
  ];

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-page-title">{copy.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{copy.subtitle}</p>
        </div>
        {canCreate ? (
          <Button onClick={() => { setEditing(null); setFormOpen(true); }}><Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />Create {copy.noun}</Button>
        ) : (
          <p className="text-helper text-muted-foreground">Your role cannot create {copy.noun}s.</p>
        )}
      </header>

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
          <>
            <Button variant="ghost" size="sm" onClick={() => setQuestionsFor(row)}>Questions</Button>
            {canUpdate && <Button variant="ghost" size="sm" onClick={() => { setEditing(row); setFormOpen(true); }}>Edit</Button>}
            {canUpdate && row.status === "DRAFT" && (
              <Button variant="outline" size="sm" disabled={busyId === String(row.id) || num(row.questionCount) === 0} title={num(row.questionCount) === 0 ? "Add at least one question before publishing" : undefined} onClick={() => publish(row)}>Publish</Button>
            )}
          </>
        )}
      />

      {questionsFor && (
        <section aria-label={`Questions for ${String(questionsFor.title)}`} className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-foreground">Questions · {String(questionsFor.title)}</h2>
            <Button variant="ghost" size="sm" onClick={() => setQuestionsFor(null)}>Close</Button>
          </div>
          <ResourceWorkspace initial="questions" lockSection parentId={String(questionsFor.id)} title="Question paper" subtitle={kind === "ASSIGNMENT" ? "Each question carries its own marks" : "Marks add up to the total"} createLabel="Add question" emptyTitle="No questions yet" emptyHint="Add at least one question before this can be published." />
        </section>
      )}

      <AssessmentForm kind={kind} row={editing} open={formOpen} onClose={() => setFormOpen(false)} />
    </div>
  );
}
