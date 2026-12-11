/**
 * Returns the dedicated Client Key configured for the public Feetback landing
 * page embed, or `null` when none is set so the landing page never falls back
 * to a demo key.
 */
export function getLandingClientKey(): string | null {
  const configuredKey =
    process.env.NEXT_PUBLIC_FEETBACK_LANDING_CLIENT_KEY?.trim() ||
    process.env.FEETBACK_LANDING_CLIENT_KEY?.trim() ||
    "";

  return configuredKey || null;
}
