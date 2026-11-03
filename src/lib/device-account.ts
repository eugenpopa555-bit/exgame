// The player's account secret lives only on their device; it is never shown in the UI.
import { supabase } from "@/integrations/supabase/client";

const KEY = "exg-device-account";
type Saved = { email: string; secret: string };

export function newSecret() {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

export function saveDeviceAccount(v: Saved) {
  localStorage.setItem(KEY, JSON.stringify(v));
}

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
