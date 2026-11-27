import * as React from "react";

/**
 * Organization view in the style of a company directory: compact people/unit cards joined by connector lines, the
 * signed-in user highlighted. It draws whatever tree it is given; the relationships come from real API data
 * (institutions, batches, trainers), never from this file. Course and batch links are LEARNING relationships, not
 * reporting lines, so those cards are labelled by what they are.
 */
export interface OrgNode {
  id: string;
  title: string;
  subtitle?: string;
  /** Short label for the kind of node, e.g. "Institution", "Primary trainer", "You". */
  tag: string;
  /** Initials are shown in the avatar; units use a square avatar, people a round one. */
  person?: boolean;
  current?: boolean;
  children?: OrgNode[];
  /** Shown under a node whose relationship has nothing to list (e.g. no trainer assigned). */
  emptyChildrenText?: string;
}

const initialsOf = (name: string): string =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "?";

function Card({ node }: { node: OrgNode }) {
  return (
    <div
      className={`flex min-w-0 items-center gap-3 rounded-xl border px-3 py-2.5 ${
        node.current ? "border-primary bg-accent shadow-sm ring-1 ring-primary/30" : "border-border bg-card"
      }`}
      aria-current={node.current ? "true" : undefined}
    >
      <span
        aria-hidden="true"
        className={`flex h-9 w-9 shrink-0 items-center justify-center text-[12px] font-semibold ${
          node.person ? "rounded-full" : "rounded-lg"
        } ${node.current ? "bg-primary text-primary-foreground" : "bg-secondary text-foreground"}`}
      >
        {initialsOf(node.title)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-semibold leading-tight text-foreground" title={node.title}>{node.title}</p>
        {node.subtitle && <p className="truncate text-[12px] leading-tight text-muted-foreground" title={node.subtitle}>{node.subtitle}</p>}
      </div>
      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${node.current ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground"}`}>{node.tag}</span>
    </div>
  );
}

function Branch({ nodes, depth }: { nodes: OrgNode[]; depth: number }) {
  return (
    <ul
      className={`space-y-2.5 ${depth > 0 ? "relative ml-4 border-l border-border pl-5 pt-2.5 sm:ml-5 sm:pl-6" : ""}`}
      role={depth === 0 ? "tree" : "group"}
    >
      {nodes.map((node) => (
        <li key={node.id} className="relative" role="treeitem" aria-expanded={node.children?.length ? true : undefined}>
          {depth > 0 && <span aria-hidden="true" className="absolute -left-5 top-[22px] h-px w-5 bg-border sm:-left-6 sm:w-6" />}
          <Card node={node} />
          {node.children && node.children.length > 0 ? (
            <Branch nodes={node.children} depth={depth + 1} />
          ) : node.emptyChildrenText ? (
            <p className="relative ml-4 mt-2.5 border-l border-border pl-5 text-[12px] text-muted-foreground sm:ml-5 sm:pl-6">{node.emptyChildrenText}</p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export function OrgTree({ nodes, label }: { nodes: OrgNode[]; label: string }) {
  return (
    <nav aria-label={label}>
      <Branch nodes={nodes} depth={0} />
    </nav>
  );
}
