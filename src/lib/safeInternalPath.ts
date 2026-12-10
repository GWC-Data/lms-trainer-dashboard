export function safeInternalPath(value: string | null | undefined, allowedPrefixes: readonly string[]): string | null {
  if (typeof value !== "string" || value === "") return null;
  if (value.startsWith("//") || value.includes("\\") || /[\u0000-\u001f\u007f]/.test(value)) return null;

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
