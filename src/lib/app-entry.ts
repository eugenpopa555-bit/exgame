/** Wait for saved-session restoration before choosing the first screen. */
export function appEntryState(ready: boolean, userId: string | null) {
  if (!ready) return "loading";
  return userId ? "app" : "login";
}