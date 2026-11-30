/** Routes reachable without signing in. */
const PUBLIC_PATHS = ["/login", "/signup", "/auth"];

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
}

/**
 * Only allow same-site relative redirect targets (prevents open redirects
 * via ?next=https://evil.example).
 */
export function safeRedirectPath(next: string | null | undefined, fallback = "/today"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) {
    return fallback;
  }
  return next;
}
