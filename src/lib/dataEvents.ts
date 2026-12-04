/**
 * Scoped cross-component invalidation. A successful write calls emitDataChanged(path); a list that shows server
 * data subscribes with onDataChanged(handler, itsOwnPath) and reloads only when that write can have changed what it
 * shows. A write to materials therefore never reloads the attendance list, and so on.
 */
const EVENT = "lms:data-changed";

/** First path segment, with the assessment family folded together ("/assessment-questions/..." -> "assessments"). */
export const resourceRoot = (path: string): string => {
  const root = path.split("?")[0].split("/").filter(Boolean)[0] ?? "";
  return root.startsWith("assessment") ? "assessments" : root;
};

/** Resources whose lists show figures derived from another resource (e.g. trainee attendance %). */
const ALSO_AFFECTS: Record<string, string[]> = {
  attendance: ["trainees", "enrollments"],
  assessments: ["trainees"],
  certificates: ["trainees"],
  modules: ["courses"],
};

export const affects = (writeRoot: string, listRoot: string): boolean =>
  writeRoot === listRoot || (ALSO_AFFECTS[writeRoot] ?? []).includes(listRoot);

export const emitDataChanged = (path = ""): void => {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent<string>(EVENT, { detail: path ? resourceRoot(path) : "" }));
};

/** `listPath` is the path (or root) of what the subscriber shows; omit it only for a subscriber that wants every write. */
export const onDataChanged = (handler: () => void, listPath?: string): (() => void) => {
  if (typeof window === "undefined") return () => undefined;
  const listRoot = listPath ? resourceRoot(listPath) : "";
  const listener = (event: Event) => {
    const writeRoot = (event as CustomEvent<string>).detail ?? "";
    if (!listRoot || !writeRoot || affects(writeRoot, listRoot)) handler();
  };
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
};
