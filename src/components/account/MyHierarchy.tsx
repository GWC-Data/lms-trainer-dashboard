"use client";

import { useEffect, useMemo, useRef, useState, type ComponentType, type CSSProperties } from "react";
import {
  Building2,
  Check,
  ChevronsUpDown,
  Landmark,
  Layers,
  RefreshCw,
  School,
  UserCheck,
  Waypoints,
} from "lucide-react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { Button } from "@/components/ui/Button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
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

type Icon = ComponentType<{ className?: string }>;
type Tone = "platform" | "org" | "category" | "institution" | "you";

interface PathNode {
  key: string;
  level: string;
  name: string;
  meta?: string;
  icon?: Icon;
  tone: Tone;
}

const MOTION_CSS = `
@keyframes hx-rise{from{opacity:0;transform:translateY(5px)}to{opacity:1;transform:none}}
@keyframes hx-draw{from{transform:scaleX(0)}to{transform:scaleX(1)}}
@keyframes hx-grow{from{transform:scaleY(0)}to{transform:scaleY(1)}}
.hx-rise{animation:hx-rise 220ms ease-out both}
.hx-draw{transform-origin:left center;animation:hx-draw 200ms ease-out both}
.hx-grow{transform-origin:top center;animation:hx-grow 200ms ease-out both}
@media (prefers-reduced-motion: reduce){.hx-rise,.hx-draw,.hx-grow{animation:none}}
`;

const STEP = 55;
const delay = (ms: number): CSSProperties => ({ animationDelay: `${ms}ms` });

const NODE_MIN = 158;
const NODE_MAX = 224;
const LINK = 32;
const CANVAS_PAD = 20;

const buildHierarchyPath = (
  branch: HierarchyBranch,
  trainerName: string,
  platformName: string
): PathNode[] => {
  const nodes: PathNode[] = [
    { key: "platform", level: "Platform", name: platformName, tone: "platform" },
  ];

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
    nodes.push({
      key: "independent",
      level: "Branch",
      name: "Independent institutions",
      icon: Waypoints,
      tone: "org",
    });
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

  nodes.push({
    key: "you",
    level: "You are here",
    name: trainerName,
    meta: "Trainer",
    icon: UserCheck,
    tone: "you",
  });

  return nodes;
};

/** Compact node card with consistent height, alignment, brand highlight on current trainer node, and TeqCertify logo on Platform node. */
function NodeCard({ node, index }: { node: PathNode; index: number }) {
  const isYou = node.tone === "you";
  const isPlatform = node.tone === "platform";
  const Glyph = node.icon;

  return (
    <div
      aria-current={isYou ? "location" : undefined}
      style={delay(index * STEP)}
      className={cn(
        "hx-rise flex w-full flex-col overflow-hidden rounded-[8px] border bg-white",
        isYou ? "border-[#DE896A] bg-[#FFFCFB] ring-4 ring-[#DE896A]/10" : "border-[#E5E7EB]"
      )}
    >
      <div
        className={cn(
          "border-b px-3 py-1.5 text-[11px] font-medium uppercase leading-4 tracking-[0.04em]",
          isYou
            ? "border-[#DE896A]/25 bg-[#FDF3F0] text-[#8C4438]"
            : "border-[#F1F5F9] bg-[#F8FAFC] text-[#64748B]"
        )}
      >
        {node.level}
      </div>

      <div className="flex flex-1 items-center gap-2.5 px-3 py-3">
        {isPlatform ? (
          <div className="flex min-w-0 flex-1 items-center">
            <BrandLogo height={22} />
            <span className="sr-only">{node.name}</span>
          </div>
        ) : (
          <>
            {Glyph && (
              <span
                className={cn(
                  "flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px]",
                  isYou ? "bg-[#FDF3F0] text-[#DE896A]" : "bg-[#F1F5F9] text-[#475569]"
                )}
              >
                <Glyph className="h-4 w-4" aria-hidden="true" />
              </span>
            )}
            <div className="min-w-0 flex-1 text-left">
              <p className="break-words text-[13px] font-semibold leading-[18px] text-[#142B49]">
                {node.name}
              </p>
              {node.meta && (
                <p className="mt-0.5 break-words text-[12px] font-normal leading-4 text-[#64748B]">
                  {node.meta}
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function LinkH({ index }: { index: number }) {
  return (
    <li aria-hidden="true" className="flex shrink-0 items-center self-center" style={{ width: LINK }}>
      <span className="hx-draw h-px flex-1 bg-[#CBD5E1]" style={delay(index * STEP + 90)} />
      <span className="h-0 w-0 shrink-0 border-y-[4px] border-l-[5px] border-y-transparent border-l-[#94A3B8]" />
    </li>
  );
}

function LinkV({ index }: { index: number }) {
  return (
    <li aria-hidden="true" className="flex flex-col items-center">
      <span className="hx-grow h-3.5 w-px bg-[#CBD5E1]" style={delay(index * STEP + 90)} />
      <span className="h-0 w-0 border-x-[4px] border-t-[5px] border-x-transparent border-t-[#94A3B8]" />
    </li>
  );
}

function InstitutionSelector({
  branches,
  active,
  onSelect,
}: {
  branches: HierarchyBranch[];
  active: HierarchyBranch;
  onSelect: (institutionId: string) => void;
}) {
  const [open, setOpen] = useState(false);

  if (branches.length <= 1) {
    return (
      <div
        className="flex min-h-9 max-w-full items-center gap-2 rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-1.5 text-[13px] font-medium text-[#142B49] sm:max-w-[400px]"
        title={active.institution.name}
      >
        <Building2 className="h-3.5 w-3.5 shrink-0 text-[#64748B]" aria-hidden="true" />
        <span className="break-words leading-[18px]">{active.institution.name}</span>
      </div>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-label="Select assigned institution"
          className="h-9 min-w-[240px] max-w-full justify-between gap-2 rounded-[6px] border-[#E5E7EB] bg-white px-3 text-[13px] font-medium text-[#142B49] hover:bg-[#F8FAFC] sm:max-w-[340px]"
        >
          <span className="flex min-w-0 items-center gap-2">
            <Building2 className="h-3.5 w-3.5 shrink-0 text-[#64748B]" aria-hidden="true" />
            <span className="truncate">{active.institution.name}</span>
          </span>
          <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-[#64748B]" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[340px] p-0">
        <Command>
          <CommandInput placeholder="Search institutions..." />
          <CommandList>
            <CommandEmpty>No institution found.</CommandEmpty>
            <CommandGroup>
              {branches.map((branch) => {
                const isSelected = branch.institution.id === active.institution.id;
                const label = branch.institution.district
                  ? `${branch.institution.name} ${branch.institution.district}`
                  : branch.institution.name;
                return (
                  <CommandItem
                    key={branch.institution.id}
                    value={label}
                    onSelect={() => {
                      onSelect(branch.institution.id);
                      setOpen(false);
                    }}
                    className="flex items-start justify-between gap-2 px-3 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-[13px] font-medium leading-[18px] text-[#142B49]">
                        {branch.institution.name}
                      </p>
                      {branch.institution.district && (
                        <p className="text-[11.5px] text-[#64748B]">{branch.institution.district}</p>
                      )}
                    </div>
                    <Check
                      className={cn(
                        "mt-0.5 h-4 w-4 shrink-0 text-[#DE896A]",
                        isSelected ? "opacity-100" : "opacity-0"
                      )}
                      aria-hidden="true"
                    />
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

export function MyHierarchy({
  trainerName,
  platformName = "TeqCertify",
}: {
  trainerName: string;
  platformName?: string;
}) {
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
          setState({
            data: null,
            error: apiErrorMessage(cause, "Your organisational hierarchy could not be loaded."),
            loading: false,
          });
        }
      });
    return () => controller.abort();
  }, [tick]);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const observer = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const branches = useMemo(() => dedupeBranches(state.data?.branches), [state.data?.branches]);
  const active = branches.find((b) => b.institution.id === selected) ?? branches[0];
  const nodes = useMemo(
    () => (active ? buildHierarchyPath(active, trainerName, platformName) : []),
    [active, trainerName, platformName]
  );

  const innerWidth = Math.max(0, width - 2 * CANVAS_PAD - 2);
  const nodeWidth =
    nodes.length > 0 ? Math.floor((innerWidth - (nodes.length - 1) * LINK) / nodes.length) : 0;
  const horizontal = nodes.length > 0 && width >= 640 && nodeWidth >= NODE_MIN;
  const nodeW = Math.min(NODE_MAX, Math.max(NODE_MIN, nodeWidth));

  return (
    <section ref={root} aria-labelledby="my-hierarchy-title" className="min-w-0 space-y-5">
      <style>{MOTION_CSS}</style>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 id="my-hierarchy-title" className="text-[16px] font-semibold leading-[22px] text-[#142B49]">
            My organisational hierarchy
          </h2>
          <p className="mt-0.5 text-[13px] leading-5 text-[#64748B]">
            Reporting path derived from your active batch assignments.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
          {active && (
            <InstitutionSelector
              branches={branches}
              active={active}
              onSelect={(id) => setSelected(id)}
            />
          )}
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-9 w-9 shrink-0 rounded-[6px] border-[#E5E7EB] max-sm:h-11 max-sm:w-11"
            onClick={() => setTick((n) => n + 1)}
            disabled={state.loading}
            aria-label="Refresh hierarchy"
          >
            <RefreshCw
              className={cn("h-4 w-4", state.loading ? "animate-spin text-[#DE896A] motion-reduce:animate-none" : "text-[#475569]")}
              aria-hidden="true"
            />
          </Button>
        </div>
      </div>

      {state.loading ? (
        <div
          className="space-y-3 rounded-[8px] border border-[#E5E7EB] bg-white p-4"
          role="status"
          aria-label="Loading hierarchy"
        >
          <Skeleton className="h-24 w-full rounded-[8px]" />
          <Skeleton className="h-32 w-full rounded-[8px]" />
        </div>
      ) : state.error ? (
        <div
          role="alert"
          className="flex flex-col items-start gap-2 rounded-[8px] border border-[#E5E7EB] bg-white p-4"
        >
          <p className="text-[13px] text-destructive">{state.error}</p>
          <Button type="button" variant="outline" size="sm" onClick={() => setTick((n) => n + 1)}>
            Try again
          </Button>
        </div>
      ) : !active ? (
        <div className="flex flex-col items-center rounded-[8px] border border-[#E5E7EB] bg-white px-4 py-8 text-center">
          <span className="mb-2 flex h-10 w-10 items-center justify-center rounded-[8px] bg-[#FDF3F0] text-[#DE896A]">
            <Waypoints className="h-5 w-5" aria-hidden="true" />
          </span>
          <p className="text-[14px] font-semibold text-[#142B49]">No batch assignments yet</p>
          <p className="mt-1 max-w-md text-[12.5px] text-[#64748B]">
            Your organisational path appears once you are assigned to a batch.
          </p>
        </div>
      ) : (
        <div key={active.institution.id} className="space-y-5">
          {/* Dotted-grid canvas */}
          <div className="rounded-[8px] border border-[#E5E7EB] bg-white p-4 [background-image:radial-gradient(#D5DBE3_1px,transparent_1px)] [background-size:16px_16px] sm:p-5">
            {horizontal ? (
              <ol
                aria-label={`Organisational path to ${active.institution.name}`}
                className="flex items-stretch justify-center"
              >
                {nodes.flatMap((node, index) => {
                  const item = (
                    <li key={node.key} style={{ width: nodeW }} className="flex min-w-0">
                      <NodeCard node={node} index={index} />
                    </li>
                  );
                  return index === 0 ? [item] : [<LinkH key={`l-${node.key}`} index={index - 1} />, item];
                })}
              </ol>
            ) : (
              <ol
                aria-label={`Organisational path to ${active.institution.name}`}
                className="relative ml-2 space-y-3 border-l border-[#CBD5E1] pl-5"
              >
                {nodes.map((node, index) => (
                  <li key={node.key} className="relative flex min-w-0">
                    <span
                      aria-hidden="true"
                      className={cn(
                        "hx-rise absolute -left-[26px] top-5 h-2.5 w-2.5 rounded-full border-2 bg-white",
                        node.tone === "you" ? "border-[#DE896A] bg-[#DE896A]" : "border-[#94A3B8]"
                      )}
                      style={delay(index * STEP)}
                    />
                    <NodeCard node={node} index={index} />
                  </li>
                ))}
              </ol>
            )}
          </div>

          <TeachingAssignments branch={active} />
        </div>
      )}
    </section>
  );
}
