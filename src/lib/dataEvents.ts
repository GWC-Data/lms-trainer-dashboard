const EVENT = "lms:data-changed";

export const resourceRoot = (path: string): string => {
  const root = path.split("?")[0].split("/").filter(Boolean)[0] ?? "";
  return root.startsWith("assessment") ? "assessments" : root;
};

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
