import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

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
  output: "standalone",
  distDir: process.env.NODE_ENV === "production" ? ".next-build" : ".next",
  async rewrites() {
    return [{ source: "/api/v1/:path*", destination: `${BACKEND_URL}/api/v1/:path*` }];
  },
  experimental: {
    proxyTimeout: 300_000,
  },
};

export default nextConfig;
