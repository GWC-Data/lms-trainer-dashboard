// Run with: npm run test:paths   (Node >= 22.18 runs the .ts helper directly; the repo has no test runner)
import assert from "node:assert/strict";

globalThis.window = { location: { origin: "https://app.example.com" } };
const { safeInternalPath } = await import("./safeInternalPath.ts");

const P = ["/trainer/projects"];
const cases = [
  // valid
  ["/trainer/projects", P, "/trainer/projects"],
  ["/trainer/projects/", P, "/trainer/projects/"],
  ["/trainer/projects?tab=submissions&batch=3", P, "/trainer/projects?tab=submissions&batch=3"],
  ["/trainer/projects/42?x=1#frag", P, "/trainer/projects/42?x=1"], // hash dropped
  ["https://app.example.com/trainer/projects?tab=a", P, "/trainer/projects?tab=a"], // same origin
  ["/trainer/courses/7", ["/trainer/courses", "/trainer/content/modules"], "/trainer/courses/7"],
  // rejected
  ["//evil.com", P, null],
  ["//evil.com/trainer/projects", P, null],
  ["https://evil.com", P, null],
  ["https://evil.com/trainer/projects", P, null],
  ["javascript:alert(1)", P, null],
  ["JaVaScRiPt:alert(1)", P, null],
  ["data:text/html,<script>alert(1)</script>", P, null],
  ["/\evil", P, null],
  ["/trainer/projects\..\..", P, null],
  ["\\evil.com", P, null],
  ["/\t/evil.com", P, null],
  ["/trainer/projectsX", P, null],
  ["/trainer/projectsX/1", P, null],
  ["/trainer/projects/../../evil", P, null],
  ["/trainer/projects/%2e%2e/%2e%2e/evil", P, null],
  ["/trainer", P, null],
  ["/", P, null],
  ["projects", P, null],
  ["", P, null],
  [null, P, null],
  [undefined, P, null],
  ["/trainer/projects", [], null],
];

let failed = 0;
for (const [input, prefixes, expected] of cases) {
  const actual = safeInternalPath(input, prefixes);
  try {
    assert.equal(actual, expected);
  } catch {
    failed += 1;
    console.error(`FAIL ${JSON.stringify(input)} -> ${JSON.stringify(actual)} (expected ${JSON.stringify(expected)})`);
  }
}
// SSR (no window): same results.
delete globalThis.window;
assert.equal(safeInternalPath("/trainer/projects?a=1", P), "/trainer/projects?a=1");
assert.equal(safeInternalPath("https://evil.com/trainer/projects", P), null);

if (failed) process.exit(1);
console.log(`safeInternalPath: ${cases.length} cases passed`);
