"use client";

import { useEffect, useState } from "react";
import { StatusBadge } from "@/components/data/StatusBadge";
import { FormPageHeader } from "@/components/layouts/FormPageHeader";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import type { Envelope } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { parseApiError } from "@/lib/apiErrors";
import { useLeaveGuard } from "@/lib/confirmDiscard";
import { usePublishCrumbTitle } from "@/lib/crumbTitles";
import { deduplicatedGet } from "@/services/api/apiClient";
import MaterialForm from "./MaterialForm";

const LIST_PATH = "/trainer/content/documents";
const RESTORE_FLAG = "trainer.materials.restore";

/** The Materials list restores its filters and page when this flag is set (see MaterialsPage). */
const flagListRestore = () => {
  try {
    sessionStorage.setItem(RESTORE_FLAG, "1");
  } catch {
    /* storage unavailable: list opens with defaults */
  }
};

function MaterialFormShell({
  title,
  subtitle,
  badge,
  children,
  onBack,
  actionsRef,
  card = false,
}: {
  title: string;
  subtitle: string;
  badge?: React.ReactNode;
  children: React.ReactNode;
  onBack: () => void;
  actionsRef?: (node: HTMLDivElement | null) => void;
  /** Edit layout: compact white header card on a light neutral surface. */
  card?: boolean;
}) {
  return (
    <div className={card ? "flex w-full min-w-0 flex-col gap-4 rounded-[12px] bg-[#F8F9FB] p-3 sm:p-4" : "flex w-full min-w-0 flex-col gap-4"}>
      <FormPageHeader
        backHref={LIST_PATH}
        backLabel="Back to Learning Materials"
        title={title}
        subtitle={subtitle}
        badge={badge}
        onBack={onBack}
        actionsRef={actionsRef}
        card={card}
      />
      {children}
    </div>
  );
}

/** Shared SweetAlert2 leave guard; the Materials list restores its filters when leaving through this page's own controls. */
function useMaterialFormNavigation() {
  const { setDirty, leave, leaveClean } = useLeaveGuard();
  return {
    onDirtyChange: setDirty,
    leave: () => leave(LIST_PATH, flagListRestore),
    done: () => {
      flagListRestore();
      leaveClean(LIST_PATH);
    },
  };
}

/** /trainer/content/documents/create */
export function MaterialCreatePage({ institutionId }: { institutionId?: string }) {
  const { onDirtyChange, leave, done } = useMaterialFormNavigation();
  const [actions, setActions] = useState<HTMLElement | null>(null);
  return (
    <MaterialFormShell
      actionsRef={setActions}
      title="Add learning material"
      subtitle="Share a learning resource across your authorized batches."
      onBack={() => void leave()}
    >
      <MaterialForm
        institutionId={institutionId}
        onCancel={() => void leave()}
        onSaved={done}
        onDirtyChange={onDirtyChange}
        actionsContainer={actions}
      />
    </MaterialFormShell>
  );
}

/** /trainer/content/documents/[materialId]/edit */
export function MaterialEditPage({ materialId }: { materialId: string }) {
  const { onDirtyChange, leave, done } = useMaterialFormNavigation();
  const [material, setMaterial] = useState<Row | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; notFound: boolean } | null>(null);
  const [tick, setTick] = useState(0);
  const [actions, setActions] = useState<HTMLElement | null>(null);

  usePublishCrumbTitle(materialId, material?.title ? String(material.title) : undefined);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    deduplicatedGet<Envelope<Row>>(`/materials/${encodeURIComponent(materialId)}`)
      .then((response) => {
        if (!cancelled) setMaterial(response.data);
      })
      .catch((cause) => {
        if (cancelled) return;
        const status = (cause as { response?: { status?: number } })?.response?.status;
        setMaterial(null);
        setError({
          message: parseApiError(cause, "The material could not be loaded.").message,
          notFound: status === 404 || status === 400,
        });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [materialId, tick]);

  const subtitle = "Update the material details, module mapping or status.";

  if (loading) {
    return (
      <MaterialFormShell card title="Edit learning material" subtitle={subtitle} onBack={() => void leave()}>
        <div
          role="status"
          aria-label="Loading material"
          className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,65fr)_minmax(0,35fr)] lg:items-start"
        >
          <Skeleton className="h-[340px] w-full rounded-[8px]" />
          <Skeleton className="h-[280px] w-full rounded-[8px]" />
        </div>
      </MaterialFormShell>
    );
  }

  if (error || !material) {
    return (
      <MaterialFormShell card title="Edit learning material" subtitle={subtitle} onBack={() => void leave()}>
        <div
          role="alert"
          className="flex flex-col items-center gap-3 rounded-[8px] border border-[#E5E7EB] bg-white px-6 py-12 text-center"
        >
          <p className="text-[15px] font-semibold text-[#142B49]">
            {error?.notFound ? "Material not found" : "The material could not be loaded"}
          </p>
          <p className="max-w-md text-[13px] text-[#64748B]">
            {error?.notFound
              ? "This material does not exist, or it is not part of a course or batch you are assigned to."
              : error?.message}
          </p>
          {!error?.notFound && (
            <Button type="button" variant="outline" size="sm" onClick={() => setTick((n) => n + 1)}>
              Try again
            </Button>
          )}
        </div>
      </MaterialFormShell>
    );
  }

  return (
    <MaterialFormShell
      card
      title="Edit learning material"
      subtitle={subtitle}
      badge={material.status != null ? <StatusBadge status={material.status} showDot /> : null}
      actionsRef={setActions}
      onBack={() => void leave()}
    >
      <MaterialForm
        key={String(material.id)}
        row={material}
        onCancel={() => void leave()}
        onSaved={done}
        onDirtyChange={onDirtyChange}
        actionsContainer={actions}
      />
    </MaterialFormShell>
  );
}
