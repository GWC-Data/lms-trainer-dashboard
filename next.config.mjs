import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * The TeqCertify API this dashboard's server forwards to. Resolved from the settings that already exist, so no
 * environment or deploy file has to change:
 *  1. BACKEND_URL, when set;
 *  2. otherwise the origin of NEXT_PUBLIC_API_BASE_URL — the deploy workflow and local .env files name the API there
 *     (e.g. https://…run.app/api/v1 or http://localhost:8080). The browser no longer uses that value: it always
 *     calls /api/v1 on this dashboard;
 *  3. otherwise the production API in production and http://localhost:8080 in development.
 * Keep in step with src/server/backend.ts. Rewrites are fixed at build time.
 */
const resolveBackendUrl = () => {
  if (process.env.BACKEND_URL) return process.env.BACKEND_URL;
  const publicApi = process.env.NEXT_PUBLIC_API_BASE_URL;
  if (publicApi && /^https?:\/\//i.test(publicApi)) return new URL(publicApi).origin;
  return process.env.NODE_ENV === "production"
    ? "https://teqcertify-lms-backend-91249685769.asia-south1.run.app"
    : "http://localhost:8080";
};
const BACKEND_URL = resolveBackendUrl().replace(/\/+$/, "");

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  outputFileTracingRoot: __dirname,
  // Emit a self-contained server (server.js + only the traced node_modules) so the
  // container image carries the runtime alone, not the full dependency tree. Required
  // by the Cloud Run Dockerfile; harmless for `next dev`, which ignores it.
  output: "standalone",
  // `next dev` writes to .next; `next build` / `next start` (NODE_ENV=production) use .next-build. A production build
  // therefore can no longer overwrite the running dev server's output (that overwrite made /_next/static/* answer 404).
  distDir: process.env.NODE_ENV === "production" ? ".next-build" : ".next",
  // The browser calls this dashboard's own origin only. /api/v1/auth/{login,refresh,logout,me} are route handlers
  // (src/app/api/v1/auth), which take precedence; every other /api/v1 path is forwarded to the API as it is.
  async rewrites() {
    return [{ source: "/api/v1/:path*", destination: `${BACKEND_URL}/api/v1/:path*` }];
  },
  experimental: {
    // Next's default proxy timeout (30 s) would cut off long uploads, imports and exports through the rewrite.
    proxyTimeout: 300_000,
  },
};

export default nextConfig;
