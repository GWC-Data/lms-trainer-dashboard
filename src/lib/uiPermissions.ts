/**
 * Every permission code this dashboard's UI checks — and so the only codes the browser is given.
 *
 * The signed-in user is loaded on the server (src/server/session.ts) and its `permissions` are filtered through this
 * set before they reach the client store. The server authorizes every request on its own, so this decides only which
 * buttons, tabs and pages are drawn; it keeps the rest of the account's permission list off the page.
 *
 * Add a code here when the UI starts checking it. A code missing from this set reads as "not granted" and hides the
 * control it guards.
 *
 * Sources (audited 2026-12-08):
 *  - literal checks: `permissions.includes("…")`, `has("…")`, `allowed("…")`, tab `permission: "…"` entries
 *    (RecordDetail / BatchDetailView);
 *  - ResourceWorkspace builds codes from the `resources` table (features/workspace/resources.ts):
 *    `${permission}:read` for every resource, and `createPermission ?? ${permission}:create` /
 *    `updatePermission ?? ${permission}:update` / `deletePermission ?? ${permission}:delete` for each resource that
 *    does not set noCreate / noUpdate / noDelete. All of those are listed below, grouped by resource.
 */
export const UI_PERMISSIONS = new Set<string>([
  // assessments, assignments, quizzes, question papers, submissions, reports
  "assessment:read",
  "assessment:create",
  "assessment:update",
  "assessment:delete",
  "assessment:evaluate",
  // attendance sessions and records
  "attendance:read",
  "attendance:create",
  "attendance:update",
  "attendance:correct",
  // batches
  "batch:read",
  "batch:create",
  "batch:update",
  "batch:delete",
  // certificates
  "certificate:read",
  "certificate:approve",
  // courses and course categories
  "course:read",
  "course:create",
  "course:update",
  "course:delete",
  // dashboard (trainee list KPIs)
  "dashboard:read",
  // enrollments
  "enrollment:read",
  "enrollment:create",
  "enrollment:update",
  // learning materials
  "material:read",
  "material:create",
  "material:update",
  "material:delete",
  // course modules
  "module:read",
  "module:create",
  "module:update",
  "module:delete",
  // verification remarks
  "remark:read",
  "remark:create",
  // trainees
  "trainee:read",
  "trainee:create",
  // ResourceWorkspace sections for tenancy and accounts
  "institution:read",
  "institution:create",
  "institution:update",
  "institution:delete",
  "organization:read",
  "organization:create",
  "organization:update",
  "district:read",
  "district:create",
  "district:update",
  "user:read",
  "user:update",
  "user:delete",
  "trainer:read",
  "trainer:update",
]);
