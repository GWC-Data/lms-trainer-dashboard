import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  outputFileTracingRoot: __dirname,
  // `next dev` writes to .next; `next build` / `next start` (NODE_ENV=production) use .next-build. A production build
  // therefore can no longer overwrite the running dev server's output (that overwrite made /_next/static/* answer 404).
  distDir: process.env.NODE_ENV === "production" ? ".next-build" : ".next",
};

export default nextConfig;
