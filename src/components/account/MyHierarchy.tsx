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
import { Avatar, getInitials } from "@/components/ui/Avatar";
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

const CHART_NODE_MIN = 132;
const CHART_GAP = 28;

/** A compact node surface. Institution and trainer carry restrained brand emphasis; the trainer shows avatar and role. */
function ChartNode({ node, index, photoSrc }: { node: PathNode; index: number; photoSrc?: string }) {
  const isYou = node.tone === "you";
  const isPlatform = node.tone === "platform";
  const isInstitution = node.tone === "institution";
  const Glyph = node.icon;

  return (
    <div
      style={delay(index * STEP)}
      className={cn(
        "hx-rise h-full min-w-0 rounded-[8px] border px-3 py-2.5",
        isYou
          ? "border-[#DE896A] bg-[#FDF3F0]"
          : isInstitution
          ? "border-[#EBC2B2] bg-[#FFFCFB]"
          : "border-[#E5E7EB] bg-white"
      )}
    >
      {isYou ? (
        <div className="flex items-start gap-2.5">
          <Avatar
            initials={getInitials(node.name)}
            src={photoSrc}
            className="h-8 w-8 shrink-0 bg-white text-[12px] font-semibold text-[#8C4438]"
          />
          <div className="min-w-0">
            <p className="text-[12px] font-medium leading-4 text-[#8C4438]">{node.level}</p>
            <p className="break-words text-[14px] font-semibold leading-5 text-[#142B49] [overflow-wrap:anywhere]">
              {node.name}
            </p>
            {node.meta && <p className="text-[12px] leading-4 text-[#64748B]">{node.meta}</p>}
          </div>
        </div>
      ) : (
        <>
          <p
            className={cn(
              "flex items-center gap-1.5 text-[12px] font-medium leading-4",
              isInstitution ? "text-[#8C4438]" : "text-[#64748B]"
            )}
          >
            {Glyph && <Glyph className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
            {node.level}
          </p>
          {isPlatform ? (
            <div className="mt-1.5">
              <BrandLogo height={20} />
              <span className="sr-only">{node.name}</span>
            </div>
          ) : (
            <p className="mt-1 break-words text-[14px] font-semibold leading-5 text-[#142B49] [overflow-wrap:anywhere]">
              {node.name}
            </p>
          )}
          {node.meta && <p className="break-words text-[12px] leading-4 text-[#64748B]">{node.meta}</p>}
        </>
      )}
    </div>
  );
}

/** Wide layout: nodes side by side with short connectors that draw in. */
function PathDiagram({ nodes, label, photoSrc }: { nodes: PathNode[]; label: string; photoSrc?: string }) {
  return (
    <ol aria-label={label} className="flex items-stretch" style={{ gap: CHART_GAP }}>
      {nodes.map((node, index) => (
        <li
          key={node.key}
          aria-current={node.tone === "you" ? "location" : undefined}
          className="relative min-w-0 flex-1 basis-0"
          style={{ maxWidth: 230 }}
        >
          {index > 0 && (
            <span
              aria-hidden="true"
              className="absolute top-1/2 flex -translate-y-1/2 items-center"
              style={{ left: -CHART_GAP, width: CHART_GAP }}
            >
              <span className="hx-draw block h-px flex-1 bg-[#CBD5E1]" style={delay(index * STEP)} />
              <span
                className="hx-rise -ml-[5px] block h-[6px] w-[6px] rotate-45 border-r border-t border-[#94A3B8]"
                style={delay(index * STEP + 120)}
              />
            </span>
          )}
          <ChartNode node={node} index={index} photoSrc={photoSrc} />
        </li>
      ))}
    </ol>
  );
}

/** Narrow layout: the same path as a compact vertical timeline. */
function PathTimeline({ nodes, label, photoSrc }: { nodes: PathNode[]; label: string; photoSrc?: string }) {
  return (
    <ol aria-label={label}>
      {nodes.map((node, index) => {
        const isYou = node.tone === "you";
        const Glyph = node.icon;
        const last = index === nodes.length - 1;
        return (
          <li
            key={node.key}
            aria-current={isYou ? "location" : undefined}
            className="relative flex gap-3 pb-3 last:pb-0"
          >
            {!last && (
              <span
                aria-hidden="true"
                className="hx-grow absolute bottom-0.5 left-[18px] top-[40px] w-px bg-[#D5DBE3]"
                style={delay(index * STEP + 90)}
              />
            )}
            <span
              style={delay(index * STEP)}
              className={cn(
                "hx-rise flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] border",
                isYou ? "border-[#DE896A] bg-[#FDF3F0] text-[#8C4438]" : "border-[#E5E7EB] bg-white text-[#475569]"
              )}
            >
              {isYou ? (
                <Avatar
                  initials={getInitials(node.name)}
                  src={photoSrc}
                  className="h-7 w-7 bg-white text-[11px] font-semibold text-[#8C4438]"
                />
              ) : node.tone === "platform" ? (
                <BrandLogo collapsed height={20} />
              ) : (
                Glyph && <Glyph className="h-4 w-4" aria-hidden="true" />
              )}
            </span>
            <div style={delay(index * STEP)} className="hx-rise min-w-0 flex-1">
              <p className={cn("text-[12px] font-medium leading-4", isYou ? "text-[#8C4438]" : "text-[#64748B]")}>
                {node.level}
              </p>
              <p className="break-words text-[14px] font-semibold leading-5 text-[#142B49] [overflow-wrap:anywhere]">
                {node.name}
              </p>
              {node.meta && <p className="break-words text-[12px] leading-4 text-[#64748B]">{node.meta}</p>}
            </div>
          </li>
        );
      })}
    </ol>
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
  photoSrc,
}: {
  trainerName: string;
  platformName?: string;
  photoSrc?: string;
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

  // Changes only when the real path changes, so the entrance animation replays for new data but not for a no-op refresh.
  const pathSignature = nodes.map((node) => `${node.key}:${node.name}`).join("|");

  const toolbar = (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      {active && (
        <InstitutionSelector branches={branches} active={active} onSelect={(id) => setSelected(id)} />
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
  );

  // Horizontal diagram only when every node keeps a readable width inside the card (≈42px of padding and border).
  const horizontal = nodes.length > 0 && width - 42 >= nodes.length * CHART_NODE_MIN + (nodes.length - 1) * CHART_GAP;
  const pathLabel = active ? `Organisational path to ${active.institution.name}` : "Organisational path";

  return (
    <section ref={root} aria-label="Organisational hierarchy and teaching assignments" className="min-w-0 space-y-4">
      <style>{MOTION_CSS}</style>

      {/* Section header: the institution selected here scopes both the path and the assignments below */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[16px] font-semibold leading-6 text-[#142B49]">Organisational hierarchy</h2>
          <p className="text-[13px] leading-5 text-[#64748B]">
            Your reporting path and teaching assignments for the selected institution.
          </p>
        </div>
        {toolbar}
      </div>

      <div className="min-w-0 rounded-[8px] border border-[#E5E7EB] bg-white">
        {state.loading ? (
          <div className="space-y-3 p-4 sm:p-5" role="status" aria-label="Loading hierarchy">
            <Skeleton className="h-24 w-full rounded-[8px]" />
            <Skeleton className="h-32 w-full rounded-[8px]" />
          </div>
        ) : state.error ? (
          <div role="alert" className="flex flex-col items-start gap-2 p-4 sm:p-5">
            <p className="text-[13px] text-destructive">{state.error}</p>
            <Button type="button" variant="outline" size="sm" onClick={() => setTick((n) => n + 1)}>
              Try again
            </Button>
          </div>
        ) : !active ? (
          <div className="flex flex-col items-center px-4 py-8 text-center">
            <span className="mb-2 flex h-10 w-10 items-center justify-center rounded-[6px] bg-[#FDF3F0] text-[#DE896A]">
              <Waypoints className="h-5 w-5" aria-hidden="true" />
            </span>
            <p className="text-[14px] font-semibold text-[#142B49]">No batch assignments yet</p>
            <p className="mt-1 max-w-md text-[13px] text-[#64748B]">
              Your organisational path appears once you are assigned to a batch.
            </p>
          </div>
        ) : (
          <div key={active.institution.id} className="divide-y divide-[#E5E7EB]">
            <section aria-labelledby="my-hierarchy-title" className="p-4 sm:p-5">
              <h3 id="my-hierarchy-title" className="mb-3 text-[14px] font-semibold leading-5 text-[#142B49]">
                Reporting path
              </h3>
              {horizontal ? (
                <PathDiagram key={pathSignature} nodes={nodes} photoSrc={photoSrc} label={pathLabel} />
              ) : (
                <PathTimeline key={pathSignature} nodes={nodes} photoSrc={photoSrc} label={pathLabel} />
              )}
            </section>

            <section aria-labelledby="teaching-assignments-heading" className="p-4 sm:p-5">
              <h3 id="teaching-assignments-heading" className="mb-3 text-[14px] font-semibold leading-5 text-[#142B49]">
                Teaching assignments
              </h3>
              <TeachingAssignments branch={active} />
            </section>
          </div>
        )}
      </div>
    </section>
  );
}
