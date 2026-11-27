"use client";
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { apiClient as api } from "@/services/api/apiClient";
import { parseApiError } from "@/lib/apiErrors";
import { usePublishCrumbTitle } from "@/lib/crumbTitles";
import type { Envelope } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { useAppSelector } from "@/store/hooks";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/Button";
import { StatusBadge } from "@/components/data/StatusBadge";
import { formatValue, type ColumnKind } from "./columns";

export interface SummaryField { key: string; label: string; kind?: ColumnKind; suffix?: string }
export interface DetailTab { id: string; label: string; permission?: string; content: ReactNode }

/**
 * Shared detail shell: loads one record (GET {path}/{id}), publishes its name for the breadcrumb, shows a
 * grouped summary and the related-record tabs the user may read. Ids stay in the URL and requests only.
 */
export default function RecordDetail({ path, id, backHref, backLabel, titleKey, subtitleKeys, fields, tabs }: {
  path: string; id: string; backHref: string; backLabel: string; titleKey: string; subtitleKeys?: string[];
  fields: SummaryField[]; tabs: DetailTab[];
}) {
  const permissions = useAppSelector((state) => state.auth.user?.permissions ?? []);
  const [row, setRow] = useState<Row | null>(null);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setRow(null); setError("");
    api.get<Envelope<Row>>(`${path}/${encodeURIComponent(id)}`)
      .then((response) => { if (!cancelled) setRow(response.data.data); })
      .catch((cause) => { if (!cancelled) setError(parseApiError(cause, "Unable to load this record.").message); });
    return () => { cancelled = true; };
  }, [path, id, tick]);

  usePublishCrumbTitle(id, row ? String(row[titleKey] ?? "") : undefined);

  const back = <Link href={backHref} className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />{backLabel}</Link>;
  if (error) return <div className="space-y-4">{back}<div role="alert" className="flex flex-col items-start gap-3 rounded-xl border border-border bg-card p-5"><p className="text-sm text-destructive">{error}</p><Button variant="outline" size="sm" onClick={() => setTick((v) => v + 1)}>Try again</Button></div></div>;
  if (!row) return <div className="space-y-4" role="status" aria-label="Loading"><div className="h-4 w-24 animate-pulse rounded bg-secondary" /><div className="h-7 w-72 animate-pulse rounded bg-secondary" /><div className="h-28 animate-pulse rounded-xl bg-secondary" /></div>;

  const visibleTabs = tabs.filter((tab) => !tab.permission || permissions.includes(tab.permission));
  const subtitle = (subtitleKeys ?? []).map((key) => row[key]).filter(Boolean).join(" · ");
  const shown = fields.filter((field) => row[field.key] != null && row[field.key] !== "");
  return (
    <div className="space-y-5">
      {back}
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-page-title">{String(row[titleKey] ?? "—")}</h1>
          {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
        </div>
        {row.status != null && <StatusBadge status={row.status} />}
      </header>

      {shown.length > 0 && (
        <dl className="grid gap-x-6 gap-y-4 rounded-xl border border-border bg-card p-5 shadow-xs sm:grid-cols-2 lg:grid-cols-4">
          {shown.map((field) => (
            <div key={field.key} className="min-w-0">
              <dt className="text-xs font-medium text-muted-foreground">{field.label}</dt>
              <dd className="mt-1 break-words text-sm font-medium tabular-nums text-foreground">{formatValue(field.kind ?? "text", row, field.key)}{field.suffix ?? ""}</dd>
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
