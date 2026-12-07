"use client";
import { useEffect, useSyncExternalStore } from "react";

/**
 * Detail pages route by id but must show a name in the breadcrumb. A page publishes
 * its record name here; the top bar swaps any id-looking path segment for it.
 */
let titles: Record<string, string> = {};
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => { listeners.add(listener); return () => listeners.delete(listener); };
const snapshot = () => titles;
const serverSnapshot = () => titles;

export const useCrumbTitles = (): Record<string, string> => useSyncExternalStore(subscribe, snapshot, serverSnapshot);

export const usePublishCrumbTitle = (id: string | undefined, title: string | undefined): void => {
  useEffect(() => {
    if (!id || !title || titles[id] === title) return;
    titles = { ...titles, [id]: title };
    listeners.forEach((listener) => listener());
  }, [id, title]);
};

export const UUID_SEGMENT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A page can replace the whole breadcrumb trail of its own path (e.g. an attempt review shows Quizzes > <quiz> > <trainee>). */
export interface CrumbTrailItem {
  label: string;
  /** Only ever a route that has a page; leave out for plain text. */
  href?: string;
}
let trails: Record<string, CrumbTrailItem[]> = {};
const trailListeners = new Set<() => void>();
const trailSubscribe = (listener: () => void) => { trailListeners.add(listener); return () => trailListeners.delete(listener); };
const trailSnapshot = () => trails;
export const useCrumbTrails = (): Record<string, CrumbTrailItem[]> => useSyncExternalStore(trailSubscribe, trailSnapshot, trailSnapshot);

export const usePublishCrumbTrail = (path: string | undefined, trail: CrumbTrailItem[] | undefined): void => {
  const signature = trail ? JSON.stringify(trail) : "";
  useEffect(() => {
    if (!path || !signature) return;
    trails = { ...trails, [path]: JSON.parse(signature) as CrumbTrailItem[] };
    trailListeners.forEach((listener) => listener());
  }, [path, signature]);
};
