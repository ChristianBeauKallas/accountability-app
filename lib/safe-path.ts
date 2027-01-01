// Returns `next` only if it is a plain same-site path, otherwise the fallback.
// Browsers treat "//host" and "/\host" as absolute URLs and strip control
// characters while parsing, so all of those are rejected.
export function safeNextPath(next: string | null, fallback = "/feed"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//")) return fallback;
  if (/[\\\u0000-\u001f\u007f]/.test(next)) return fallback;
  return next;
}
