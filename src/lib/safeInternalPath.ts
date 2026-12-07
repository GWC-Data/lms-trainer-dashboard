/**
 * Validates a user-controlled "back / from / redirect / returnTo" value before it becomes a link or a navigation
 * target. Returns a same-origin `pathname + search` (the hash is dropped) that sits under one of `allowedPrefixes`,
 * or `null` so the caller falls back to its fixed default path.
 *
 * Rejected: another origin, any protocol other than http/https, protocol-relative ("//host") values, backslashes
 * (browsers treat "/\host" like "//host"), control characters, and paths outside the allowed prefixes. A path matches a
 * prefix when it equals it or continues with "/" ("/trainer/projects" and "/trainer/projects/1" match; "/trainer/projectsX" does not).
 */
export function safeInternalPath(value: string | null | undefined, allowedPrefixes: readonly string[]): string | null {
  if (typeof value !== "string" || value === "") return null;
  if (value.startsWith("//") || value.includes("\\") || /[\u0000-\u001f\u007f]/.test(value)) return null;

  // During SSR there is no window; the fixed base keeps the result identical to what the client computes.
  const base = typeof window !== "undefined" ? window.location.origin : "http://localhost";
  let url: URL;
  try {
    url = new URL(value, base);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.origin !== new URL(base).origin) return null;

  const path = url.pathname;
  const allowed = allowedPrefixes.some((prefix) => {
    const p = prefix.replace(/\/+$/, "");
    return p !== "" && (path === p || path.startsWith(`${p}/`));
  });
  if (!allowed) return null;

  return `${path}${url.search}`;
}
