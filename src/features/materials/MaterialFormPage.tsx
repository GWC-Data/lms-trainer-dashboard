"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { StatusBadge } from "@/components/data/StatusBadge";
import { PageHeader } from "@/components/layouts/PageHeader";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import type { Envelope } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { parseApiError } from "@/lib/apiErrors";
import { confirmDiscardChanges, useSweetLinkGuard } from "@/lib/confirmDiscard";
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
}: {
  title: string;
  subtitle: string;
  badge?: React.ReactNode;
  children: React.ReactNode;
  onBack: () => void;
  actionsRef?: (node: HTMLDivElement | null) => void;
}) {
  return (
    <div className="flex w-full min-w-0 flex-col gap-3">
      {/* Compact sticky header keeps Cancel / Add material reachable while the form scrolls */}
      <div className="sticky top-0 z-20 -mx-1 bg-[#FDF1EE] px-1 pb-2 pt-1">
        <PageHeader
          title={
            <span className="flex min-w-0 flex-wrap items-center gap-2">
              <Link
                href={LIST_PATH}
                aria-label="Back to materials"
                title="Back to materials"
                onClick={(event) => {
                  event.preventDefault();
                  onBack();
                }}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] text-[#64748B] transition-colors duration-150 hover:bg-white hover:text-[#142B49] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </Link>
              <span className="min-w-0 break-words text-[22px] font-semibold leading-[28px] tracking-[-0.015em] text-[#142B49]">
                {title}
              </span>
              {badge}
            </span>
          }
          subtitle={<span className="text-[13px] leading-5 text-[#64748B]">{subtitle}</span>}
          action={<div ref={actionsRef} className="flex w-full shrink-0 flex-wrap items-center gap-2.5 sm:w-auto sm:flex-nowrap" />}
        />
      </div>
      {children}
    </div>
  );
}

function useMaterialFormNavigation() {
  const router = useRouter();
  const dirtyRef = useRef(false);
  const leavingRef = useRef(false);

  const onDirtyChange = useCallback((dirty: boolean) => {
    dirtyRef.current = dirty;
  }, []);

  useSweetLinkGuard(dirtyRef);

  const leave = useCallback(async () => {
    if (leavingRef.current) return;
    if (dirtyRef.current) {
      leavingRef.current = true;
      try {
        const confirmed = await confirmDiscardChanges();
        if (!confirmed) return;
      } finally {
        leavingRef.current = false;
      }
    }
    dirtyRef.current = false;
    flagListRestore();
    router.push(LIST_PATH);
  }, [router]);

  const done = useCallback(() => {
    dirtyRef.current = false;
    flagListRestore();
    router.push(LIST_PATH);
  }, [router]);

  return { onDirtyChange, leave, done };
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

  const subtitle = "Update material details, module mapping or status.";

  if (loading) {
    return (
      <MaterialFormShell title="Edit learning material" subtitle={subtitle} onBack={() => void leave()}>
        <div
          role="status"
          aria-label="Loading material"
          className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,11fr)_minmax(0,9fr)] lg:items-start"
        >
          <Skeleton className="h-[340px] w-full rounded-[8px]" />
          <Skeleton className="h-[280px] w-full rounded-[8px]" />
        </div>
      </MaterialFormShell>
    );
  }

  if (error || !material) {
    return (
      <MaterialFormShell title="Edit learning material" subtitle={subtitle} onBack={() => void leave()}>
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
