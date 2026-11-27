"use client";
import { useState } from "react";
import { Plus, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import ListPage from "@/components/data/ListPage";
import { col } from "@/features/detail/columns";
import { useAppSelector } from "@/store/hooks";
import { mutate } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { parseApiError } from "@/lib/apiErrors";
import MaterialForm from "./MaterialForm";

export default function MaterialsPage() {
  const permissions = useAppSelector((state) => state.auth.user?.permissions ?? []);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Row | null>(null);
  const [busy, setBusy] = useState("");
  const canCreate = permissions.includes("material:create");
  const canUpdate = permissions.includes("material:update");
  const canArchive = permissions.includes("material:delete");

  // DELETE /materials/:id is the backend's archive action (sets status ARCHIVED; nothing is removed).
  const archive = async (row: Row) => {
    if (!window.confirm(`Archive "${String(row.title)}"? Trainees will no longer see it.`)) return;
    setBusy(String(row.id));
    try {
      await mutate("delete", `/materials/${encodeURIComponent(String(row.id))}`);
      toast.success("Material archived.");
    } catch (cause) {
      toast.error(parseApiError(cause, "Unable to archive this material.").message);
    } finally { setBusy(""); }
  };

  return (
    <>
      <ListPage
        title="Learning materials" subtitle="Links shared with your batches." permission="material:read" path="/materials"
        searchPlaceholder="Search materials (2+ characters)"
        columns={[
          { key: "title", header: "Material", cell: (row) => <div className="min-w-[10rem]"><p className="font-medium text-foreground">{String(row.title)}</p>{row.description ? <p className="line-clamp-1 text-helper text-muted-foreground">{String(row.description)}</p> : null}</div> },
          col("type", "Type", "enum"), col("courseName", "Course"), col("batchName", "Batch"), col("status", "Status", "status"),
        ]}
        emptyTitle="No learning materials yet" emptyHint="Add a link for one of your batches. File upload and download are not available in the current backend."
        headerAction={canCreate ? <Button onClick={() => { setEditing(null); setOpen(true); }}><Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />Add link material</Button> : <p className="text-helper text-muted-foreground">Your role cannot add materials.</p>}
        actions={(row) => (
          <>
            {typeof row.externalUrl === "string" && /^https?:\/\//i.test(row.externalUrl) && <Button asChild variant="ghost" size="sm"><a href={row.externalUrl} target="_blank" rel="noopener noreferrer" aria-label={`Open ${String(row.title)} in a new tab`}><ExternalLink className="mr-1 h-3.5 w-3.5" aria-hidden="true" />Open</a></Button>}
            {canUpdate && <Button variant="ghost" size="sm" onClick={() => { setEditing(row); setOpen(true); }}>Edit</Button>}
            {canArchive && row.status !== "ARCHIVED" && <Button variant="ghost" size="sm" disabled={busy === String(row.id)} onClick={() => archive(row)}>Archive</Button>}
          </>
        )}
      />
      <MaterialForm row={editing} open={open} onClose={() => setOpen(false)} />
    </>
  );
}
