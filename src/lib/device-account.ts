// Remembers the last Free Fire ID on this device (never the password).
// Old accounts created with a device-held random secret still sign in silently.
import { supabase } from "@/integrations/supabase/client";

const KEY = "exg-device-account";
const ID_KEY = "exg-last-uid";
type Saved = { email: string; secret: string };

export const playerEmail = (uid: string) => `ff${uid}@players.exgaming.app`;

export function getSavedUid(): string | null {
  try {
    return localStorage.getItem(ID_KEY);
  } catch {
    return null;
  }
}
export function saveUid(uid: string) {
  localStorage.setItem(ID_KEY, uid);
}
export function forgetUid() {
  localStorage.removeItem(ID_KEY);
}

export async function signInWithId(uid: string, password: string) {
  const { error } = await supabase.auth.signInWithPassword({ email: playerEmail(uid), password });
  if (!error) saveUid(uid);
  return !error;
}

/** Legacy: accounts made before passwords existed. */
export async function signInFromDevice(): Promise<boolean> {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return false;
    const v = JSON.parse(raw) as Saved;
    const { error } = await supabase.auth.signInWithPassword({ email: v.email, password: v.secret });
    return !error;
  } catch {
    return false;
  }
}
