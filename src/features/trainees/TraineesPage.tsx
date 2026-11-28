"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Users } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { DataTable, type Column } from "@/components/data/DataTable";
import { StatusBadge } from "@/components/data/StatusBadge";
import { useListQuery } from "@/hooks/useListQuery";
import { formatPercent } from "@/features/detail/columns";
import { listAll } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { useAppSelector } from "@/store/hooks";

export const traineeName = (row: Row): string => [row.firstName, row.lastName].filter(Boolean).join(" ") || String(row.email ?? "Trainee");

const batchesOf = (row: Row): { batchName: string; courseName: string }[] =>
  Array.isArray(row.assignedBatches) ? (row.assignedBatches as { batchName: string; courseName: string }[]) : [];

export default function TraineesPage() {
  const permissions = useAppSelector((state) => state.auth.user?.permissions ?? []);
  const canRead = permissions.includes("trainee:read");
  const initialBatch = useSearchParams().get("batchId") ?? "";

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [batchId, setBatchId] = useState(initialBatch);
  const [status, setStatus] = useState("");
  const [batches, setBatches] = useState<Row[]>([]);

  useEffect(() => {
    const id = setTimeout(() => { const next = search.trim(); setTerm(next.length >= 2 ? next : ""); setPage(1); }, 400);
    return () => clearTimeout(id);
  }, [search]);

  useEffect(() => {
    if (!permissions.includes("batch:read")) return;
    let cancelled = false;
    listAll("/batches").then((rows) => { if (!cancelled) setBatches(rows); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [permissions]);

  const list = useListQuery("/trainees", { search: term || undefined, batchId: batchId || undefined, accountStatus: status || undefined }, page, pageSize, canRead);

  if (!canRead) return <div role="alert" className="rounded-xl border border-border bg-card p-6 text-sm">Your account does not have access to trainees.</div>;

  const columns: Column[] = [
    { key: "name", header: "Trainee", cell: (row) => (
      <div className="min-w-[10rem]"><p className="font-medium text-foreground">{traineeName(row)}</p><p className="text-helper text-muted-foreground">{String(row.email ?? "")}</p></div>
    ) },
    { key: "registrationNumber", header: "Reg. no.", cell: (row) => <span className="whitespace-nowrap tabular-nums">{String(row.registrationNumber ?? "—")}</span> },
    { key: "rollNumber", header: "Roll no.", cell: (row) => <span className="tabular-nums">{String(row.rollNumber ?? "—")}</span> },
    { key: "batch", header: "Batch", cell: (row) => { const b = batchesOf(row); return b.length ? <div><p>{b.map((x) => x.batchName).join(", ")}</p><p className="text-helper text-muted-foreground">{b.map((x) => x.courseName).join(", ")}</p></div> : <span className="text-muted-foreground">Not enrolled</span>; } },
    { key: "attendancePct", header: "Attendance", align: "right", cell: (row) => <span>{formatPercent(row.attendancePct) || "—"}</span> },
    { key: "overallProgressPct", header: "Progress", align: "right", cell: (row) => <span>{formatPercent(row.overallProgressPct) || "—"}</span> },
    { key: "status", header: "Status", cell: (row) => <StatusBadge status={row.status} /> },
  ];

  const filtered = Boolean(term || batchId || status);
  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-page-title">Trainees</h1>
        <p className="mt-1 text-sm text-muted-foreground">Trainees enrolled in your batches.</p>
      </header>

      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-56 flex-1 sm:max-w-xs">
          <label htmlFor="t-search" className="mb-1.5 block text-xs font-medium text-muted-foreground">Search</label>
          <Input id="t-search" type="search" placeholder="Name, email, registration no." value={search} onChange={(event) => setSearch(event.target.value)} />
        </div>
        {batches.length > 0 && (
          <div>
            <label htmlFor="t-batch" className="mb-1.5 block text-xs font-medium text-muted-foreground">Batch</label>
            <select id="t-batch" className="h-control min-w-44 rounded-xl border border-[#F1E4DC] bg-white px-3 text-control text-[#1E293B] focus-visible:outline-none focus-visible:border-[#EA580C] focus-visible:ring-2 focus-visible:ring-[#EA580C]/15" value={batchId} onChange={(event) => { setBatchId(event.target.value); setPage(1); }}>
              <option value="">All batches</option>
              {batches.map((batch) => <option key={String(batch.id)} value={String(batch.id)}>{String(batch.code)} · {String(batch.name)}</option>)}
            </select>
          </div>
        )}
        <div>
          <label htmlFor="t-status" className="mb-1.5 block text-xs font-medium text-muted-foreground">Account status</label>
          <select id="t-status" className="h-control rounded-xl border border-[#F1E4DC] bg-white px-3 text-control text-[#1E293B] focus-visible:outline-none focus-visible:border-[#EA580C] focus-visible:ring-2 focus-visible:ring-[#EA580C]/15" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
            <option value="">Any</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </select>
        </div>
        {filtered && <Button variant="ghost" size="sm" onClick={() => { setSearch(""); setTerm(""); setBatchId(""); setStatus(""); setPage(1); }}>Clear filters</Button>}
      </div>

      <DataTable
        caption="Trainees"
        columns={columns}
        rows={list.rows}
        rowKey={(row) => String(row.id)}
        loading={list.loading}
        error={list.error}
        onRetry={list.reload}
        emptyTitle={filtered ? "No trainees match these filters" : "No trainees found"}
        emptyHint={filtered ? "Change or clear the filters." : "Trainees appear here once they are enrolled in one of your batches."}
        emptyIcon={Users}
        page={page}
        totalPages={list.totalPages}
        totalRecords={list.totalRecords}
        onPage={setPage}
        pageSize={pageSize}
        onPageSize={(size) => { setPageSize(size); setPage(1); }}
        actions={(row) => <Button asChild variant="outline" size="sm"><Link href={`/trainer/trainees/${encodeURIComponent(String(row.id))}`} aria-label={`View profile of ${traineeName(row)}`}>View profile</Link></Button>}
      />
    </div>
  );
}
