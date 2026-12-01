"use client";

import { useEffect, useMemo, useRef, useState, type ComponentType, type CSSProperties } from "react";
import {
  Landmark,
  Layers,
  MapPin,
  RefreshCw,
  School,
  ShieldCheck,
  UserCheck,
  Waypoints,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { DropdownSelect } from "@/components/ui/Select";
import { Skeleton } from "@/components/ui/Skeleton";
import { apiErrorMessage } from "@/lib/apiErrors";
import { cn } from "@/lib/utils";
import {
  getMyHierarchy,
  type HierarchyBranch,
  type HierarchyCourse,
  type MyHierarchy as MyHierarchyData,
} from "@/services/api/trainerHierarchyApi";
import { TeachingAssignments } from "./TeachingAssignments";

function dedupeBranches(rawBranches: HierarchyBranch[] | undefined): HierarchyBranch[] {
  if (!Array.isArray(rawBranches) || rawBranches.length === 0) return [];

  const branchMap = new Map<
    string,
    { branch: HierarchyBranch; courses: Map<string, HierarchyCourse>; hadDuplicate: boolean }
  >();

  for (const branch of rawBranches) {
    const instId = branch?.institution?.id ? String(branch.institution.id) : "";
    if (!instId) continue;

    let entry = branchMap.get(instId);
    if (!entry) {
      entry = {
        branch,
        courses: new Map<string, HierarchyCourse>(),
        hadDuplicate: false,
      };
      branchMap.set(instId, entry);
    } else {
      entry.hadDuplicate = true;
    }

    for (const course of branch.courses ?? []) {
      const courseId = course?.id ? String(course.id) : "";
      if (!courseId) continue;

      const existingCourse = entry.courses.get(courseId);
      const seenBatches = new Map(
        (existingCourse?.batches ?? []).map((b) => [String(b.id), b])
      );
      for (const batch of course.batches ?? []) {
        const batchId = batch?.id ? String(batch.id) : "";
        if (!batchId || seenBatches.has(batchId)) continue;
        seenBatches.set(batchId, batch);
      }

      const batches = Array.from(seenBatches.values());
      const trainees = batches.reduce((sum, b) => sum + Number(b.enrolled ?? 0), 0);
      entry.courses.set(courseId, {
        ...course,
        batches,
        trainees,
      });
    }
  }

  return Array.from(branchMap.values()).map(({ branch, courses, hadDuplicate }) => {
    const courseList = Array.from(courses.values());
    const batchCount = courseList.reduce((sum, c) => sum + c.batches.length, 0);
    if (
      !hadDuplicate &&
      courseList.length === (branch.courses?.length ?? 0) &&
      batchCount === branch.totals?.batches
    ) {
      return { ...branch, courses: courseList };
    }
    const traineeCount = courseList.reduce((sum, c) => sum + c.trainees, 0);
    return {
      ...branch,
      courses: courseList,
      totals: {
        courses: courseList.length,
        batches: batchCount,
        trainees: traineeCount,
      },
    };
  });
}

/**
 * "My organisational hierarchy" (Account Settings -> Hierarchy), drawn from GET /hierarchy/mine.
 *
 * One node list feeds a horizontal workflow, or a vertical flow when the horizontal one cannot fit. The layout is
 * chosen automatically from the real width of the content area (ResizeObserver), so it is right with the sidebar open
 * or collapsed. Switching institution never refetches: every institution branch arrives in one response.
 * Organisational ancestry (solid connectors) is kept apart from the trainer's teaching assignments (dashed, labelled):
 * a trainer is assigned to batches and does not own courses or batches.
 *
 * Motion: short CSS-only reveals (opacity + 6px rise, stroke/line draw) in hierarchy order, defined below and switched
 * off under prefers-reduced-motion. No animation library.
 */

type Icon = ComponentType<{ className?: string }>;
type Tone = "platform" | "org" | "category" | "institution" | "you";

interface PathNode {
  key: string;
  level: string;
  name: string;
  meta?: string;
  icon: Icon;
  tone: Tone;
}

const MOTION_CSS = `
@keyframes hx-rise{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
@keyframes hx-pop{from{opacity:0;transform:translateY(8px) scale(.97)}to{opacity:1;transform:none}}
@keyframes hx-draw{from{transform:scaleX(0)}to{transform:scaleX(1)}}
@keyframes hx-grow{from{transform:scaleY(0)}to{transform:scaleY(1)}}
@keyframes hx-fade{from{opacity:0}to{opacity:1}}
.hx-rise{animation:hx-rise 300ms ease-out both}
.hx-pop{animation:hx-pop 340ms ease-out both}
.hx-draw{transform-origin:left center;animation:hx-draw 260ms ease-out both}
.hx-grow{transform-origin:top center;animation:hx-grow 260ms ease-out both}
.hx-fade{animation:hx-fade 250ms ease-out both}
@media (prefers-reduced-motion: reduce){.hx-rise,.hx-pop,.hx-draw,.hx-grow,.hx-fade{animation:none}}
`;

const STEP = 70; // ms between nodes
const delay = (ms: number): CSSProperties => ({ animationDelay: `${ms}ms` });

const TONES: Record<Tone, { band: string; icon: string; box: string }> = {
  platform: { band: "bg-[#F1F5F9] text-[#475569]", icon: "bg-[#142B49] text-white", box: "border-[#D5DCE6]" },
  org: { band: "bg-amber-50 text-amber-800", icon: "bg-amber-100 text-amber-800", box: "border-amber-200/80" },
  category: { band: "bg-[#F1F5F9] text-[#475569]", icon: "bg-[#EEF2F6] text-[#475569]", box: "border-[#E2E8F0]" },
  institution: { band: "bg-emerald-50 text-emerald-700", icon: "bg-emerald-100 text-emerald-700", box: "border-emerald-200/80" },
  you: { band: "bg-[#DE896A] text-white", icon: "bg-[#FDE8DF] text-[#B85C3E]", box: "border-[#DE896A] shadow-[0_2px_10px_-4px_rgba(222,137,106,0.55)]" },
};

const GRID_BG: CSSProperties = {
  backgroundImage: "radial-gradient(#EDF0F4 1px, transparent 1px)",
  backgroundSize: "18px 18px",
};

// Horizontal geometry (px)
const NODE_MIN = 150;
const NODE_MAX = 204;
const LINK = 36;
const CANVAS_PAD = 28;

const pathFor = (branch: HierarchyBranch, trainerName: string, platformName: string): PathNode[] => {
  const nodes: PathNode[] = [{ key: "platform", level: "Platform", name: platformName, icon: ShieldCheck, tone: "platform" }];
  if (branch.organizations.length > 0) {
    branch.organizations.forEach((org, index) =>
      nodes.push({
        key: `org-${org.id}`,
        level: index === 0 ? "Organisation" : "Sub-organisation",
        name: org.name,
        icon: Landmark,
        tone: "org",
      })
    );
  } else {
    // No organisation record exists above an independent institution; this node names that branch, it is not a record.
    nodes.push({ key: "independent", level: "Branch", name: "Independent institutions", icon: Waypoints, tone: "org" });
  }
  branch.categories.forEach((category, index) =>
    nodes.push({
      key: `cat-${category.code}`,
      level: index === 0 ? "Category" : "Sub-category",
      name: category.name,
      icon: Layers,
      tone: "category",
    })
  );
  nodes.push({
    key: "institution",
    level: "Institution",
    name: branch.institution.name,
    meta: branch.institution.district ?? undefined,
    icon: School,
    tone: "institution",
  });
  nodes.push({ key: "you", level: "You are here", name: trainerName, meta: "Trainer", icon: UserCheck, tone: "you" });
  return nodes;
};

/** Compact node: a level band on top (the trainer's band reads "You are here"), then icon + name on one row. */
function NodeCard({ node, index }: { node: PathNode; index: number }) {
  const t = TONES[node.tone];
  const Glyph = node.icon;
  const you = node.tone === "you";
  return (
    <div
      aria-current={you ? "location" : undefined}
      style={delay(index * STEP)}
      className={cn(
        "flex w-full flex-col overflow-hidden rounded-[8px] border bg-white",
        you ? "hx-pop" : "hx-rise",
        t.box
      )}
    >
      <p className={cn("px-3 py-1 text-[11px] font-medium uppercase leading-4 tracking-wide", t.band)}>{node.level}</p>
      <div className="flex flex-1 items-center gap-2.5 px-3 py-2.5">
        <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full", t.icon)}>
          <Glyph className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className="min-w-0 text-left">
          <p className="break-words text-[13px] font-semibold leading-[17px] text-[#142B49]">{node.name}</p>
          {node.meta && <p className="break-words text-[12px] leading-4 text-[#64748B]">{node.meta}</p>}
        </div>
      </div>
    </div>
  );
}

/** Horizontal connector: connection dot, a line that draws left to right, and an arrowhead. */
function LinkH({ index }: { index: number }) {
  return (
    <li aria-hidden="true" className="flex shrink-0 items-center self-center" style={{ width: LINK }}>
      <span className="hx-fade h-1.5 w-1.5 shrink-0 rounded-full border border-[#94A3B8] bg-white" style={delay(index * STEP + 120)} />
      <span className="hx-draw h-px flex-1 bg-[#CBD5E1]" style={delay(index * STEP + 140)} />
      <span
        className="hx-fade h-0 w-0 shrink-0 border-y-[4px] border-l-[6px] border-y-transparent border-l-[#94A3B8]"
        style={delay(index * STEP + 300)}
      />
    </li>
  );
}

function LinkV({ index }: { index: number }) {
  return (
    <li aria-hidden="true" className="flex flex-col items-center">
      <span className="hx-grow h-3 w-px bg-[#CBD5E1]" style={delay(index * STEP + 120)} />
      <span
        className="hx-fade h-0 w-0 border-x-[4px] border-t-[6px] border-x-transparent border-t-[#94A3B8]"
        style={delay(index * STEP + 300)}
      />
    </li>
  );
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function MyHierarchy({ trainerName, platformName = "TeqCertify" }: { trainerName: string; platformName?: string }) {
  const [state, setState] = useState<{ data: MyHierarchyData | null; error: string; loading: boolean }>({
    data: null,
    error: "",
    loading: true,
  });
  const [tick, setTick] = useState(0);
  const [selected, setSelected] = useState("");
  const [width, setWidth] = useState(0);
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    setState((s) => ({ ...s, error: "", loading: true }));
    getMyHierarchy(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setState({ data, error: "", loading: false });
      })
      .catch((cause) => {
        if (!controller.signal.aborted) {
          setState({ data: null, error: apiErrorMessage(cause, "Your organisational hierarchy could not be loaded."), loading: false });
        }
      });
    return () => controller.abort();
  }, [tick]);

  // Real content width (not the viewport): correct whether the sidebar is open or collapsed.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const observer = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // One branch per institution, deduplicated strictly by institutionId, courseId and batchId.
  // Automatically selects the first valid institution when no selection is active.
  const branches = useMemo(() => dedupeBranches(state.data?.branches), [state.data?.branches]);
  const active = branches.find((b) => b.institution.id === selected) ?? branches[0];
  const nodes = useMemo(() => (active ? pathFor(active, trainerName, platformName) : []), [active, trainerName, platformName]);

  // Horizontal when every node fits at NODE_MIN or wider; otherwise vertical, automatically.
  const innerWidth = Math.max(0, width - 2 * CANVAS_PAD - 2);
  const nodeWidth = nodes.length > 0 ? Math.floor((innerWidth - (nodes.length - 1) * LINK) / nodes.length) : 0;
  const horizontal = nodes.length > 0 && width > 0 && nodeWidth >= NODE_MIN;
  const nodeW = Math.min(NODE_MAX, Math.max(NODE_MIN, nodeWidth));

  const institutionPicker = active ? (
    <div className="flex items-center gap-2">
      <span className="hidden text-[12px] text-[#64748B] md:inline">Assigned institution</span>
      {branches.length > 1 ? (
        <div className="w-[220px] sm:w-[280px]" title={active.institution.name}>
          <DropdownSelect
            aria-label="Assigned institution"
            value={active.institution.id}
            onValueChange={(val) => val && setSelected(val)}
            options={branches.map((b) => ({ value: b.institution.id, label: b.institution.name }))}
            className="h-9 rounded-[6px] text-[13px]"
          />
        </div>
      ) : (
        <div
          className="flex h-9 max-w-[280px] items-center gap-1.5 rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-[13px] text-[#142B49]"
          title={active.institution.name}
        >
          <MapPin className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" aria-hidden="true" />
          <span className="truncate">{active.institution.name}</span>
        </div>
      )}
    </div>
  ) : null;

  return (
    <section ref={root} aria-labelledby="my-hierarchy-title" className="min-w-0">
      <style>{MOTION_CSS}</style>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="my-hierarchy-title" className="text-[16px] font-semibold leading-[22px] text-[#142B49]">
            My organisational hierarchy
          </h2>
          <p className="mt-0.5 text-[12.5px] text-[#64748B]">
            Where you sit in the organisation, based on your current batch assignments. Read-only.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {institutionPicker}
          {!state.loading && (
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-9 w-9 shrink-0"
              onClick={() => setTick((n) => n + 1)}
              aria-label="Refresh hierarchy"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
            </Button>
          )}
        </div>
      </div>

      <div className="mt-3">
        {state.loading ? (
          <div className="space-y-2 rounded-[8px] border border-[#E5E7EB] bg-white p-4" role="status" aria-label="Loading hierarchy">
            <Skeleton className="h-20 w-full rounded-[8px]" />
            <Skeleton className="h-32 w-full rounded-[8px]" />
          </div>
        ) : state.error ? (
          <div role="alert" className="flex flex-col items-start gap-2 rounded-[8px] border border-[#E5E7EB] bg-white p-4">
            <p className="text-[13px] text-destructive">{state.error}</p>
            <Button type="button" variant="outline" size="sm" onClick={() => setTick((n) => n + 1)}>
              Try again
            </Button>
          </div>
        ) : !active ? (
          <div className="flex flex-col items-center rounded-[8px] border border-[#E5E7EB] bg-white px-4 py-8 text-center">
            <Waypoints className="mb-2 h-6 w-6 text-[#DE896A]" aria-hidden="true" />
            <p className="text-[14px] font-medium text-[#142B49]">No batch assignments yet</p>
            <p className="mt-1 max-w-md text-[12.5px] text-[#64748B]">
              Your place in the organisation appears here once you are assigned to a batch.
            </p>
          </div>
        ) : (
          // Re-keyed per institution so only that institution's path and assignments are ever rendered (no stale
          // data from the previous selection) and the reveal replays. Everything is already loaded: no refetch.
          <div key={active.institution.id} className="space-y-4">
            <div
              className="rounded-[8px] border border-[#E5E7EB] bg-[#FCFCFD] px-4 pb-6 pt-6 sm:px-7"
              style={GRID_BG}
            >
              {horizontal ? (
                <ol aria-label={`Organisational path to ${active.institution.name}`} className="flex items-stretch justify-center">
                  {nodes.flatMap((node, index) => {
                    const item = (
                      <li key={node.key} style={{ width: nodeW }} className="flex">
                        <NodeCard node={node} index={index} />
                      </li>
                    );
                    return index === 0 ? [item] : [<LinkH key={`l-${node.key}`} index={index - 1} />, item];
                  })}
                </ol>
              ) : (
                <ol aria-label={`Organisational path to ${active.institution.name}`} className="mx-auto flex w-full max-w-[320px] flex-col items-stretch">
                  {nodes.flatMap((node, index) => {
                    const item = (
                      <li key={node.key} className="flex">
                        <NodeCard node={node} index={index} />
                      </li>
                    );
                    return index === 0 ? [item] : [<LinkV key={`l-${node.key}`} index={index - 1} />, item];
                  })}
                </ol>
              )}
            </div>

            <TeachingAssignments branch={active} />
          </div>
        )}
      </div>
    </section>
  );
}
