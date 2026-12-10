"use client";

import { useState } from "react";
import { StatusBadge } from "@/components/data/StatusBadge";
import { FormPageHeader } from "@/components/layouts/FormPageHeader";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { usePageView } from "@/hooks/usePageQuery";
import { useLeaveGuard } from "@/lib/confirmDiscard";
import { usePublishCrumbTitle } from "@/lib/crumbTitles";
import { MATERIALS_PAGE, type MaterialEditValues } from "@/services/pages/materials";
import MaterialForm from "./MaterialForm";
import { MATERIALS_PATH, materialsListHref } from "./materialsList";

function MaterialFormShell({
  title,
  subtitle,
  badge,
  children,
  onBack,
  actionsRef,
}: {
  title: string;
  subtitle: string;
  badge?: React.ReactNode;
  children: React.ReactNode;
  onBack: () => void;
  actionsRef?: (node: HTMLDivElement | null) => void;
}) {
  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      <FormPageHeader
        backHref={MATERIALS_PATH}
        backLabel="Back to Learning Materials"
        title={title}
        subtitle={subtitle}
        badge={badge}
        onBack={onBack}
        actionsRef={actionsRef}
        plain
      />
      {children}
    </div>
  );
}

function useMaterialFormNavigation() {
  const { setDirty, leave, leaveClean } = useLeaveGuard();
  return {
    onDirtyChange: setDirty,
    leave: () => leave(materialsListHref()),
    done: () => leaveClean(materialsListHref()),
  };
}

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

export function MaterialEditPage({ materialId }: { materialId: string }) {
  const { onDirtyChange, leave, done } = useMaterialFormNavigation();
  const view = usePageView<MaterialEditValues>(MATERIALS_PAGE, { view: "edit", id: materialId });
  const material = view.data;
  const notFound = view.errorStatus === 404 || view.errorStatus === 400;
  const [actions, setActions] = useState<HTMLElement | null>(null);

  usePublishCrumbTitle(materialId, material?.title || undefined);

  const subtitle = "Update the material details, module mapping or status.";

  if (!material && !view.error) {
    return (
      <MaterialFormShell title="Edit learning material" subtitle={subtitle} onBack={() => void leave()}>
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

  if (!material) {
    return (
      <MaterialFormShell title="Edit learning material" subtitle={subtitle} onBack={() => void leave()}>
        <div
          role="alert"
          className="flex flex-col items-center gap-3 rounded-[8px] border border-[#E5E7EB] bg-white px-6 py-12 text-center"
        >
          <p className="text-[15px] font-semibold text-[#142B49]">
            {notFound ? "Material not found" : "The material could not be loaded"}
          </p>
          <p className="max-w-md text-[13px] text-[#64748B]">
            {notFound
              ? "This material does not exist, or it is not part of a course or batch you are assigned to."
              : view.error}
          </p>
          {!notFound && (
            <Button type="button" variant="outline" size="sm" onClick={() => view.reload()}>
              Try again
            </Button>
          )}
        </div>
      </MaterialFormShell>
    );
  }

  return (
    <MaterialFormShell
      title="Edit learning material"
      subtitle={subtitle}
      badge={material.status != null ? <StatusBadge status={material.status} showDot /> : null}
      actionsRef={setActions}
      onBack={() => void leave()}
    >
      <MaterialForm
        key={material.id}
        row={material}
        onCancel={() => void leave()}
        onSaved={done}
        onDirtyChange={onDirtyChange}
        actionsContainer={actions}
      />
    </MaterialFormShell>
  );
}
