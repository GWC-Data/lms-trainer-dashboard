"use client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Plus, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input } from "@/components/ui/Input";
import { PageHeader } from "@/components/layouts/PageHeader";
import { DataTable } from "@/components/data/DataTable";
import { col } from "@/features/detail/columns";
import { useListQuery } from "@/hooks/useListQuery";
import { useAppSelector } from "@/store/hooks";
import { mutate } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { parseApiError } from "@/lib/apiErrors";
import MaterialForm from "./MaterialForm";

function ActionTooltip({ label, children }: { label: string; children: ReactNode }) {
  const triggerRef = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  const updatePosition = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect || rect.bottom < 0 || rect.top > window.innerHeight) {
      setVisible(false);
      return;
    }
    setPos({ top: rect.top - 8, left: rect.left + rect.width / 2 });
  }, []);

  const show = () => {
    updatePosition();
    setVisible(true);
  };

  const hide = () => setVisible(false);

  useEffect(() => {
    if (!visible) return;
    window.addEventListener("scroll", updatePosition, true);
    window.addEventListener("resize", updatePosition);
    return () => {
      window.removeEventListener("scroll", updatePosition, true);
      window.removeEventListener("resize", updatePosition);
    };
  }, [visible, updatePosition]);

  return (
    <span
      ref={triggerRef}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
      className="inline-flex"
    >
      {children}
      {typeof document !== "undefined" && pos && createPortal(
        <span
          role="tooltip"
          style={{ top: pos.top, left: pos.left }}
          className={`pointer-events-none fixed z-[9999] -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg bg-[#102747] px-2.5 py-1.5 text-xs font-medium text-white shadow-[0_6px_18px_rgba(16,39,71,0.22)] transition-opacity duration-150 ${
            visible ? "opacity-100" : "opacity-0"
          }`}
        >
          {label}
          <span className="absolute left-1/2 top-full -translate-x-1/2 border-4 border-transparent border-t-[#102747]" aria-hidden="true" />
        </span>,
        document.body
      )}
    </span>
  );
}

export default function MaterialsPage() {
  const permissions = useAppSelector((state) => state.auth.user?.permissions ?? []);
  const canRead = permissions.includes("material:read");
  const canCreate = permissions.includes("material:create");
  const canUpdate = permissions.includes("material:update");
  const canArchive = permissions.includes("material:delete");

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Row | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Row | null>(null);
  const [busy, setBusy] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");

  useEffect(() => {
    const next = search.trim();
    const resolved = next.length >= 2 ? next : "";
    if (resolved === term) return;
    const id = setTimeout(() => {
      setTerm(resolved);
      setPage(1);
    }, 400);
    return () => clearTimeout(id);
  }, [search, term]);

  const list = useListQuery("/materials", { search: term || undefined }, page, pageSize, canRead);

  // DELETE /materials/:id is the backend's archive action (sets status ARCHIVED; nothing is removed).
  const confirmArchive = async () => {
    if (!archiveTarget) return;
    const targetId = String(archiveTarget.id);
    setBusy(targetId);
    try {
      await mutate("delete", `/materials/${encodeURIComponent(targetId)}`);
      toast.success("Material archived.");
      setArchiveTarget(null);
    } catch (cause) {
      toast.error(parseApiError(cause, "Unable to archive this material.").message);
    } finally {
      setBusy("");
    }
  };

  if (!canRead) {
    return (
      <div role="alert" className="rounded-2xl border border-[#F3E3D9] bg-white p-6 text-sm text-[#102747]">
        Your account does not have access to learning materials.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Learning Materials"
        subtitle="Links and resources shared with your batches."
        action={
          canCreate ? (
            <Button
              onClick={() => { setEditing(null); setOpen(true); }}
              className="h-10 shrink-0 rounded-xl px-4"
            >
              <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Add Link Material
            </Button>
          ) : (
            <p className="text-helper text-[#64748B]">Your role cannot add materials.</p>
          )
        }
      />

      <div className="w-full sm:max-w-sm">
        <label htmlFor="materials-search" className="sr-only">Search materials</label>
        <Input
          id="materials-search"
          type="search"
          placeholder="Search materials (2+ characters)"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="h-10 rounded-xl border-[#F3E3D9] bg-white shadow-xs focus-visible:border-[#FF6500]"
        />
      </div>

      <DataTable
        caption="Learning Materials"
        columns={[
          {
            key: "title",
            header: "Material",
            cell: (row) => (
              <div className="min-w-[220px]">
                <p className="font-semibold text-[#102747]">{String(row.title)}</p>
                {row.description ? (
                  <p className="line-clamp-1 text-xs text-[#64748B] mt-0.5">{String(row.description)}</p>
                ) : null}
              </div>
            ),
          },
          col("type", "Type", "enum"),
          col("courseName", "Course"),
          col("batchName", "Batch"),
          col("status", "Status", "status"),
        ]}
        rows={list.rows}
        rowKey={(row) => String(row.id)}
        loading={list.loading}
        error={list.error}
        onRetry={list.reload}
        emptyTitle={term ? "Nothing matches these filters" : "No learning materials yet"}
        emptyHint={term ? "Change or clear the search." : "Add a link for one of your batches. File upload and download are not available in the current backend."}
        page={page}
        totalPages={list.totalPages}
        totalRecords={list.totalRecords}
        onPage={setPage}
        pageSize={pageSize}
        onPageSize={(size) => { setPageSize(size); setPage(1); }}
        actions={(row) => (
          <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
            {typeof row.externalUrl === "string" && /^https?:\/\//i.test(row.externalUrl) && (
              <ActionTooltip label="Open Material">
                <Button asChild variant="ghost" size="sm" className="h-8 rounded-lg px-2.5 text-[#102747] hover:bg-[#FFF0E6] hover:text-[#FF6500]">
                  <a href={row.externalUrl} target="_blank" rel="noopener noreferrer" aria-label={`Open ${String(row.title)} in a new tab`}>
                    <ExternalLink className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                    Open
                  </a>
                </Button>
              </ActionTooltip>
            )}
            {canUpdate && (
              <ActionTooltip label="Edit Material">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => { setEditing(row); setOpen(true); }}
                  className="h-8 rounded-lg px-2.5 text-[#102747] hover:bg-[#FFF0E6] hover:text-[#FF6500]"
                >
                  Edit
                </Button>
              </ActionTooltip>
            )}
            {canArchive && row.status !== "ARCHIVED" && (
              <ActionTooltip label="Archive Material">
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy === String(row.id)}
                  onClick={() => setArchiveTarget(row)}
                  className="h-8 rounded-lg px-2.5 text-[#102747] hover:bg-[#FFF0E6] hover:text-[#FF6500]"
                >
                  Archive
                </Button>
              </ActionTooltip>
            )}
          </div>
        )}
      />

      <MaterialForm row={editing} open={open} onClose={() => setOpen(false)} />

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onOpenChange={(next) => { if (!next) setArchiveTarget(null); }}
        title="Archive material?"
        description={`Archive "${String(archiveTarget?.title ?? "")}"? Trainees will no longer see it.`}
        confirmLabel="Archive"
        variant="destructive"
        busy={Boolean(archiveTarget && busy === String(archiveTarget.id))}
        onConfirm={confirmArchive}
      />
    </div>
  );
}
