export const DASHBOARD_PATH = "/dashboard";
export const AFTER_SIGN_OUT_URL = "/";

export function getClerkPublishableKey(): string | null {
  const key = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim();
  return key ? key : null;
}

export function isClerkConfigured(): boolean {
  return getClerkPublishableKey() !== null;
}
