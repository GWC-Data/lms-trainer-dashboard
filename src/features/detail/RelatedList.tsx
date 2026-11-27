"use client";
import { useState } from "react";
import { DataTable, type Column } from "@/components/data/DataTable";
import { useListQuery } from "@/hooks/useListQuery";

/** Paged, read-only list of records related to a course or batch, straight from a backend list endpoint. */
export default function RelatedList({ path, params, columns, emptyTitle, emptyHint, label }: {
  path: string; params?: Record<string, string>; columns: Column[]; emptyTitle: string; emptyHint: string; label: string;
}) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const list = useListQuery(path, params ?? {}, page, pageSize);
  return (
    <DataTable
      caption={label}
      columns={columns}
      rows={list.rows}
      rowKey={(row) => String(row.id)}
      loading={list.loading}
      error={list.error}
      onRetry={list.reload}
      emptyTitle={emptyTitle}
      emptyHint={emptyHint}
      page={page}
      totalPages={list.totalPages}
      totalRecords={list.totalRecords}
      onPage={setPage}
      pageSize={pageSize}
      onPageSize={(size) => { setPageSize(size); setPage(1); }}
    />
  );
}
