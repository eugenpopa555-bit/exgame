/** Restore the session before choosing sign-in or the app. */
export function appEntryState(ready: boolean, userId: string | null) {
  if (!ready) return "loading";
  if (userId) return "app";
  return "login";
}
