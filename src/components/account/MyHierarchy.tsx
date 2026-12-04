"use client";

import { useEffect, useMemo, useState, type ComponentType, type CSSProperties } from "react";
import {
  Building2,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  GraduationCap,
  Landmark,
  Layers,
  Network,
  RefreshCw,
  User,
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
.hx-rise{animation:hx-rise 220ms ease-out both}
@media (prefers-reduced-motion: reduce){.hx-rise{animation:none}}
`;

const STEP = 55;
const delay = (ms: number): CSSProperties => ({ animationDelay: `${ms}ms` });



const buildHierarchyPath = (
  branch: HierarchyBranch,
  trainerName: string,
  platformName: string
): PathNode[] => {
  const nodes: PathNode[] = [
    { key: "platform", level: "Platform", name: platformName, icon: Layers, tone: "platform" },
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
      icon: GraduationCap,
      tone: "category",
    })
  );

  nodes.push({
    key: "institution",
    level: "Institution",
    name: branch.institution.name,
    meta: branch.institution.district ?? undefined,
    icon: Landmark,
    tone: "institution",
  });

  nodes.push({
    key: "you",
    level: "You are here",
    name: trainerName,
    meta: "Trainer",
    icon: User,
    tone: "you",
  });

  return nodes;
};

/** Soft tint per level: card surface and border, icon colour. */
const TONES: Record<Tone, { card: string; icon: string }> = {
  platform: { card: "border-[#F8DECF] bg-[#FFF8F4]", icon: "text-[#DE896A]" },
  org: { card: "border-[#D8E5FF] bg-[#EEF4FF]", icon: "text-[#2F5BD3]" },
  category: { card: "border-[#E3DCFF] bg-[#F4F1FF]", icon: "text-[#6D4ED8]" },
  institution: { card: "border-[#F6CFBC] bg-[#FFF5EF]", icon: "text-[#D9674A]" },
  you: { card: "border-[1.5px] border-[#F0A585] bg-[#FFF3EC]", icon: "text-[#DE896A]" },
};

function PathCard({ node, delayMs }: { node: PathNode; delayMs: number }) {
  const tone = TONES[node.tone];
  const Glyph = node.icon;
  const isYou = node.tone === "you";
  const isInstitution = node.tone === "institution";
  // The institution's city is not on the card; it is part of the tooltip.
  const tooltip = isYou ? undefined : [node.name, node.meta].filter(Boolean).join(" · ");

  return (
    <div
      style={delay(delayMs)}
      title={tooltip}
      className={cn(
        "hx-rise flex min-h-[76px] min-w-0 flex-1 flex-col justify-center rounded-[14px] border px-4 py-3",
        "shadow-[0_1px_2px_rgba(0,0,0,0.04),0_4px_12px_rgba(0,0,0,0.04)]",
        tone.card
      )}
    >
      <div className="flex items-center gap-2">
        {Glyph && <Glyph className={cn("h-4 w-4 shrink-0", tone.icon)} aria-hidden="true" />}
        {isYou ? (
          <span className="rounded-full bg-[#FFE4D6] px-2.5 py-0.5 text-[12px] font-medium leading-4 text-[#C4532F]">
            You are here
          </span>
        ) : (
          <span className="text-[12px] font-medium leading-4 text-[#64748B]">{node.level}</span>
        )}
      </div>
      {node.tone === "platform" ? (
        <div className="mt-1.5">
          <span className="inline-flex rounded-[10px] border border-[#F8DECF] bg-white px-3 py-1.5">
            <BrandLogo height={20} />
          </span>
          <span className="sr-only">{node.name}</span>
        </div>
      ) : (
        <p
          className={cn(
            "mt-1 line-clamp-2 break-words text-[15px] font-semibold leading-[20px] text-[#142B49] [overflow-wrap:anywhere]",
            isInstitution && "font-bold uppercase"
          )}
        >
          {node.name}
        </p>
      )}
      {isYou && node.meta && <p className="text-[13px] leading-[18px] text-[#64748B]">{node.meta}</p>}
    </div>
  );
}

/** Decorative link between two cards: a thin line with a round chevron button; a down chevron when stacked. */
function PathConnector() {
  return (
    <span aria-hidden="true" className="relative flex h-9 shrink-0 items-center justify-center sm:h-auto sm:w-9">
      <span className="absolute inset-y-0 left-1/2 w-px bg-[#F3D6C8] sm:inset-x-0 sm:inset-y-auto sm:left-auto sm:top-1/2 sm:h-px sm:w-auto" />
      <span className="relative flex h-7 w-7 items-center justify-center rounded-full border border-[#F6CFBC] bg-[#FFEDE4]">
        <ChevronDown className="h-3.5 w-3.5 text-[#DE896A] sm:hidden" />
        <ChevronRight className="hidden h-3.5 w-3.5 text-[#DE896A] sm:block" />
      </span>
    </span>
  );
}

/**
 * The reporting path. A single row when it fits; from 640px the same row scrolls horizontally with faded edges when the
 * cards would drop below their minimum width; under 640px the cards stack with down connectors.
 */
function ReportingPath({ nodes, label }: { nodes: PathNode[]; label: string }) {
  return (
    <div
      className={cn(
        "sm:-mx-3 sm:snap-x sm:overflow-x-auto sm:px-3 sm:py-2",
        "sm:[mask-image:linear-gradient(to_right,transparent,#000_12px,#000_calc(100%-12px),transparent)]",
        "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      )}
    >
      <ol aria-label={label} className="flex flex-col sm:w-full sm:min-w-[994px] sm:flex-row sm:items-stretch">
        {nodes.map((node, index) => (
          <li
            key={node.key}
            aria-current={index === nodes.length - 1 ? "step" : undefined}
            className="flex min-w-0 flex-1 flex-col sm:snap-start sm:flex-row sm:items-stretch"
          >
            {index > 0 && <PathConnector />}
            <PathCard node={node} delayMs={index * STEP} />
          </li>
        ))}
      </ol>
    </div>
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
  /** Accepted for compatibility; the reporting path no longer shows an avatar. */
  photoSrc?: string;
}) {
  const [state, setState] = useState<{ data: MyHierarchyData | null; error: string; loading: boolean }>({
    data: null,
    error: "",
    loading: true,
  });
  const [tick, setTick] = useState(0);
  const [selected, setSelected] = useState("");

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

  const pathLabel = active ? `Organisational path to ${active.institution.name}` : "Organisational path";

  return (
    <section aria-label="Organisational hierarchy and teaching assignments" className="min-w-0 space-y-4">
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
              <h3
                id="my-hierarchy-title"
                className="mb-3 flex items-center gap-2 text-[16px] font-semibold leading-6 text-[#142B49]"
              >
                <Network className="h-[18px] w-[18px] text-[#DE896A]" aria-hidden="true" />
                Reporting path
              </h3>
              <ReportingPath key={pathSignature} nodes={nodes} label={pathLabel} />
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
