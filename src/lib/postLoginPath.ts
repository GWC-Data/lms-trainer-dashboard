import { safeInternalPath } from "./safeInternalPath";

/** Where a signed-in trainer starts. */
export const SIGNED_IN_HOME = "/trainer/dashboard";

/**
 * Where a sign-in lands: the trainer page the visitor was sent to the login page from (`?next=`, added by the
 * middleware) when it is one, else the dashboard. Anything that is not a same-origin `/trainer` path is ignored.
 */
export const postLoginPath = (next: unknown): string =>
  (typeof next === "string" ? safeInternalPath(next, ["/trainer"]) : null) ?? SIGNED_IN_HOME;
