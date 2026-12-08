"use client";
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { deduplicatedGet } from "@/services/api/apiClient";
import { parseApiError } from "@/lib/apiErrors";
import { usePublishCrumbTitle } from "@/lib/crumbTitles";
import type { Envelope } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { useAppSelector } from "@/store/hooks";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/layouts/PageHeader";
import { StatusBadge } from "@/components/data/StatusBadge";
import { formatValue, type ColumnKind } from "./columns";

export interface SummaryField { key: string; label: string; kind?: ColumnKind; suffix?: string }
export interface DetailTab { id: string; label: string; permission?: string; content: ReactNode }

/**
 * Shared detail shell: loads one record (GET {path}/{id}), publishes its name for the breadcrumb, shows a
 * grouped summary and the related-record tabs the user may read. Ids stay in the URL and requests only.
 */
export default function RecordDetail({ path, id, backHref, backLabel, titleKey, subtitleKeys, fields, tabs, resourceLabel = "record" }: {
  path: string; id: string; backHref: string; backLabel: string; titleKey: string; subtitleKeys?: string[];
  fields: SummaryField[]; tabs: DetailTab[]; resourceLabel?: string;
}) {
  const permissions = useAppSelector((state) => state.auth.user?.permissions ?? []);
  const [row, setRow] = useState<Row | null>(null);
  const [error, setError] = useState("");
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setRow(null); setError(""); setErrorStatus(null);
    deduplicatedGet<Envelope<Row>>(`${path}/${encodeURIComponent(id)}`)
      .then((env) => { if (!cancelled) setRow(env.data); })
      .catch((cause) => {
        if (!cancelled) {
          const parsed = parseApiError(cause, `Unable to load this ${resourceLabel}.`);
          setErrorStatus(parsed.status);
          setError(
            parsed.status === 400 || parsed.status === 404
              ? `This ${resourceLabel} was not found, or you are not assigned to it.`
              : parsed.message
          );
        }
      });
    return () => { cancelled = true; };
  }, [path, id, tick, resourceLabel]);

  usePublishCrumbTitle(id, row ? String(row[titleKey] ?? "") : undefined);

  const back = <Link href={backHref} className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#8C4438] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"><ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />{backLabel}</Link>;
  if (error) {
    return (
      <div className="space-y-4">
        {back}
        <div role="alert" className="flex flex-col items-start gap-3 rounded-[8px] border border-[#E5E7EB] bg-white p-5">
          <p className="text-[13px] text-destructive">{error}</p>
          {errorStatus !== 400 && errorStatus !== 404 && (
            <Button variant="outline" size="sm" onClick={() => setTick((v) => v + 1)}>Try again</Button>
          )}
        </div>
      </div>
    );
  }
  if (!row) return <div className="space-y-4" role="status" aria-label="Loading"><div className="h-4 w-24 animate-pulse rounded-[6px] bg-secondary" /><div className="h-7 w-72 animate-pulse rounded-[6px] bg-secondary" /><div className="h-28 animate-pulse rounded-[8px] bg-secondary" /></div>;

  const visibleTabs = tabs.filter((tab) => !tab.permission || permissions.includes(tab.permission));
  const subtitle = (subtitleKeys ?? []).map((key) => row[key]).filter(Boolean).join(" · ");
  const shown = fields.filter((field) => row[field.key] != null && row[field.key] !== "");
  return (
    <div className="space-y-5">
      {back}
      <PageHeader
        title={String(row[titleKey] ?? "—")}
        subtitle={subtitle || undefined}
        action={row.status != null ? <StatusBadge status={row.status} /> : undefined}
        className="flex-row flex-wrap items-start"
      />

      {shown.length > 0 && (
        <dl className="grid gap-x-6 gap-y-4 rounded-[8px] border border-[#E5E7EB] bg-white p-5 shadow-xs sm:grid-cols-2 lg:grid-cols-4">
          {shown.map((field) => (
            <div key={field.key} className="min-w-0">
              <dt className="text-xs font-medium text-muted-foreground">{field.label}</dt>
              <dd className="mt-1 break-words text-[13px] font-medium tabular-nums text-foreground">{formatValue(field.kind ?? "text", row, field.key)}{field.suffix ?? ""}</dd>
            </div>
          ))}
        </dl>
      )}

      {visibleTabs.length > 0 && (
        <Tabs defaultValue={visibleTabs[0].id}>
          <TabsList aria-label="Related records">
            {visibleTabs.map((tab) => <TabsTrigger key={tab.id} value={tab.id}>{tab.label}</TabsTrigger>)}
          </TabsList>
          {visibleTabs.map((tab) => <TabsContent key={tab.id} value={tab.id}>{tab.content}</TabsContent>)}
        </Tabs>
      )}
    </div>
  );
}
