/** Wait for saved-session restoration (and the visitor setting) before choosing the first screen. */
export function appEntryState(ready: boolean, userId: string | null, visitorAuthRequired: boolean | null = true) {
  if (!ready) return "loading";
  if (userId) return "app";
  if (visitorAuthRequired === null) return "loading";
  return visitorAuthRequired ? "login" : "guest";
}

/** Missing or unreadable setting fails closed: sign-in stays required. */
export function visitorAuthRequired(settings: { visitor_auth_required?: boolean } | null | undefined) {
  return settings?.visitor_auth_required !== false;
}
