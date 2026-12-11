const ALLOWED_PROTOCOLS = new Set(["http:", "https:"]);
const SCHEME_PATTERN = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//;
const LOCAL_HOST_PATTERN = /^(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i;

/**
 * Derives an Allowed Origin (`protocol://host[:port]`) from a Customer App URL.
 * Accepts full URLs with paths/queries or bare hostnames (defaulting to
 * `https://`, or `http://` for localhost / 127.0.0.1).
 */
export function deriveAllowedOrigin(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();

  if (!trimmed || /\s/.test(trimmed)) {
    return null;
  }

  const candidate = SCHEME_PATTERN.test(trimmed)
    ? trimmed
    : `${LOCAL_HOST_PATTERN.test(trimmed) ? "http://" : "https://"}${trimmed}`;

  try {
    const parsed = new URL(candidate);

    if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) {
      return null;
    }

    if (!parsed.hostname) {
      return null;
    }

    const isLocal =
      parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";

    if (!isLocal && !parsed.hostname.includes(".")) {
      return null;
    }

    return parsed.origin;
  } catch {
    return null;
  }
}
