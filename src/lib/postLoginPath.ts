import { safeInternalPath } from "./safeInternalPath";

export const SIGNED_IN_HOME = "/trainer/dashboard";

export const postLoginPath = (next: unknown): string =>
  (typeof next === "string" ? safeInternalPath(next, ["/trainer"]) : null) ?? SIGNED_IN_HOME;
