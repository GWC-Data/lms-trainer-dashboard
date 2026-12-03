"use client";

import { useCallback, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/layouts/PageHeader";
import { Button } from "@/components/ui/Button";
import { confirmDiscardChanges, useSweetLinkGuard } from "@/lib/confirmDiscard";
import { useAppSelector } from "@/store/hooks";
import ModuleForm from "./ModuleForm";

const LIST_PATH = "/trainer/content/modules";

function ModuleFormShell({
  title,
  subtitle,
  onBack,
  actionsRef,
  children,
}: {
  title: string;
  subtitle: string;
  onBack: () => void;
  actionsRef?: (node: HTMLDivElement | null) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="flex w-full min-w-0 flex-col gap-3">
      {/* Compact sticky header keeps Cancel / Create module reachable while the form scrolls */}
      <div className="sticky top-0 z-20 -mx-1 bg-[#FDF1EE] px-1 pb-2 pt-1">
        <PageHeader
          title={
            <span className="flex min-w-0 items-center gap-2">
              <Link
                href={LIST_PATH}
                aria-label="Back to modules"
                title="Back to modules"
                onClick={(event) => {
                  event.preventDefault();
                  onBack();
                }}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] text-[#64748B] transition-colors duration-150 hover:bg-white hover:text-[#142B49] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </Link>
              <span className="min-w-0 break-words text-[22px] font-semibold leading-[28px] tracking-[-0.015em] text-[#0F172A]">
                {title}
              </span>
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

/** Dedicated `/trainer/content/modules/create` page with SweetAlert2 discard confirmation. */
export function ModuleCreatePage({
  institutionId,
  courseId,
  batchId,
}: {
  institutionId?: string;
  courseId?: string;
  batchId?: string;
}) {
  const router = useRouter();
  const permissions = useAppSelector((state) => state.auth.user?.permissions ?? []);
  const canCreate = permissions.includes("module:create") && permissions.includes("batch:read");
  const [actions, setActions] = useState<HTMLElement | null>(null);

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
    router.push(LIST_PATH);
  }, [router]);

  const saved = useCallback(() => {
    dirtyRef.current = false;
    router.push(LIST_PATH);
    router.refresh();
  }, [router]);

  if (!canCreate) {
    return (
      <ModuleFormShell
        title="Add module"
        subtitle="Create a course module and optionally attach a learning file."
        onBack={() => void leave()}
      >
        <div
          role="alert"
          className="flex flex-col items-center gap-3 rounded-[8px] border border-[#E5E7EB] bg-white px-6 py-12 text-center"
        >
          <p className="text-[15px] font-semibold text-[#142B49]">You do not have permission to add modules</p>
          <p className="max-w-md text-[13px] text-[#64748B]">
            Contact your administrator if you need access to create course modules.
          </p>
          <Button type="button" variant="outline" size="sm" onClick={() => void leave()}>
            Back to modules
          </Button>
        </div>
      </ModuleFormShell>
    );
  }

  return (
    <ModuleFormShell
      title="Add module"
      subtitle="Create learning content and assign it to your batches."
      onBack={() => void leave()}
      actionsRef={setActions}
    >
      <ModuleForm
        defaultInstitutionId={institutionId}
        defaultCourseId={courseId}
        defaultBatchId={batchId}
        onCancel={() => void leave()}
        onSaved={saved}
        onDirtyChange={onDirtyChange}
        actionsContainer={actions}
      />
    </ModuleFormShell>
  );
}
