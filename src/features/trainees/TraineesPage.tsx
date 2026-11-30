"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Users } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { DropdownSelect } from "@/components/ui/Select";
import { PageHeader } from "@/components/layouts/PageHeader";
import { DataTable, type Column } from "@/components/data/DataTable";
import { StatusBadge } from "@/components/data/StatusBadge";
import { useListQuery } from "@/hooks/useListQuery";
import { formatPercent } from "@/features/detail/columns";
import { listAll } from "@/features/workspace/api";
import { parseApiError } from "@/lib/apiErrors";
import type { Row } from "@/features/workspace/resources";
import { useAppSelector } from "@/store/hooks";

export const traineeName = (row: Row): string => [row.firstName, row.lastName].filter(Boolean).join(" ") || String(row.email ?? "Trainee");

const batchesOf = (row: Row): { batchName: string; courseName: string }[] =>
  Array.isArray(row.assignedBatches) ? (row.assignedBatches as { batchName: string; courseName: string }[]) : [];

export default function TraineesPage() {
  const permissions = useAppSelector((state) => state.auth.user?.permissions ?? []);
  const canRead = permissions.includes("trainee:read");
  const canReadBatches = permissions.includes("batch:read");
  const initialBatch = useSearchParams().get("batchId") ?? "";

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [batchId, setBatchId] = useState(initialBatch);
  const [status, setStatus] = useState("");
  const [batches, setBatches] = useState<Row[]>([]);
  const [batchesError, setBatchesError] = useState("");
  const [batchesTick, setBatchesTick] = useState(0);

  const reloadBatches = useCallback(() => setBatchesTick((n) => n + 1), []);

  useEffect(() => {
    const next = search.trim();
    const resolved = next.length >= 2 ? next : "";
    if (resolved === term) return;
    const id = setTimeout(() => { setTerm(resolved); setPage(1); }, 400);
    return () => clearTimeout(id);
  }, [search, term]);

  useEffect(() => {
    if (!canReadBatches) return;
    let cancelled = false;
    setBatchesError("");
    listAll("/batches")
      .then((rows) => { if (!cancelled) setBatches(rows); })
      .catch((cause) => { if (!cancelled) setBatchesError(parseApiError(cause, "Unable to load batch filter options.").message); });
    return () => { cancelled = true; };
  }, [canReadBatches, batchesTick]);

  const list = useListQuery("/trainees", { search: term || undefined, batchId: batchId || undefined, accountStatus: status || undefined }, page, pageSize, canRead);

  if (!canRead) return <div role="alert" className="rounded-2xl border border-[#F3E3D9] bg-white p-6 text-sm text-[#102747]">Your account does not have access to trainees.</div>;

  const columns: Column[] = [
    { key: "name", header: "Trainee", cell: (row) => (
      <div className="min-w-[10rem]"><p className="font-medium text-[#102747]">{traineeName(row)}</p><p className="text-helper text-[#64748B]">{String(row.email ?? "")}</p></div>
    ) },
    { key: "registrationNumber", header: "Reg. no.", cell: (row) => <span className="whitespace-nowrap tabular-nums">{String(row.registrationNumber ?? "—")}</span> },
    { key: "rollNumber", header: "Roll no.", cell: (row) => <span className="tabular-nums">{String(row.rollNumber ?? "—")}</span> },
    { key: "batch", header: "Batch", cell: (row) => { const b = batchesOf(row); return b.length ? <div><p>{b.map((x) => x.batchName).join(", ")}</p><p className="text-helper text-[#64748B]">{b.map((x) => x.courseName).join(", ")}</p></div> : <span className="text-[#64748B]">Not enrolled</span>; } },
    { key: "attendancePct", header: "Attendance", align: "right", cell: (row) => <span>{formatPercent(row.attendancePct) || "—"}</span> },
    { key: "overallProgressPct", header: "Progress", align: "right", cell: (row) => <span>{formatPercent(row.overallProgressPct) || "—"}</span> },
    { key: "status", header: "Status", cell: (row) => <StatusBadge status={row.status} /> },
  ];

  const filtered = Boolean(term || batchId || status);
  return (
    <div className="space-y-5">
      <PageHeader
        title="Trainees"
        subtitle="Trainees enrolled in your batches."
      />

      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-56 flex-1 sm:max-w-xs">
          <label htmlFor="t-search" className="mb-1.5 block text-xs font-medium text-[#64748B]">Search</label>
          <Input id="t-search" type="search" placeholder="Name, email, registration no." value={search} onChange={(event) => setSearch(event.target.value)} />
        </div>
        {batches.length > 0 && (
          <div className="min-w-44">
            <label htmlFor="t-batch" className="mb-1.5 block text-xs font-medium text-[#64748B]">Batch</label>
            <DropdownSelect
              id="t-batch"
              value={batchId}
              onValueChange={(val) => { setBatchId(val); setPage(1); }}
              placeholder="All batches"
              options={[
                { value: "", label: "All batches" },
                ...batches.map((batch) => ({ value: String(batch.id), label: `${String(batch.code)} · ${String(batch.name)}` })),
              ]}
            />
          </div>
        )}
        <div className="min-w-36">
          <label htmlFor="t-status" className="mb-1.5 block text-xs font-medium text-[#64748B]">Account status</label>
          <DropdownSelect
            id="t-status"
            value={status}
            onValueChange={(val) => { setStatus(val); setPage(1); }}
            placeholder="Any"
            options={[
              { value: "", label: "Any" },
              { value: "ACTIVE", label: "Active" },
              { value: "INACTIVE", label: "Inactive" },
            ]}
          />
        </div>
        {filtered && <Button variant="ghost" size="sm" onClick={() => { setSearch(""); setTerm(""); setBatchId(""); setStatus(""); setPage(1); }}>Clear filters</Button>}
      </div>
      {batchesError && (
        <p role="alert" className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-destructive">
          <span>{batchesError}</span>
          <button type="button" onClick={reloadBatches} className="font-semibold underline">Retry</button>
        </p>
      )}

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
