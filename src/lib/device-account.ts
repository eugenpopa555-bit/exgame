// Remembers the last Free Fire ID on this device (never the password).
// Android also keeps a server-side, one-way-device-keyed hint so the ID survives reinstalling.
// Old accounts created with a device-held random secret still sign in silently.
import { Capacitor, registerPlugin } from "@capacitor/core";
import { supabase } from "@/integrations/supabase/client";

const KEY = "exg-device-account";
const ID_KEY = "exg-last-uid";
type Saved = { email: string; secret: string };
type DeviceAccountPlugin = { getKey(): Promise<{ key: string }> };
const DeviceAccount = registerPlugin<DeviceAccountPlugin>("DeviceAccount");
const validUid = (value: unknown): value is string => typeof value === "string" && /^\d{5,20}$/.test(value);

export const playerEmail = (uid: string) => `ff${uid}@players.exgaming.app`;

export function getSavedUid(): string | null {
  try {
    const uid = localStorage.getItem(ID_KEY);
    return validUid(uid) ? uid : null;
  } catch {
    return null;
  }
}

export function saveUid(uid: string) {
  if (!validUid(uid)) return;
  try { localStorage.setItem(ID_KEY, uid); } catch { /* The account still works without local storage. */ }
}

async function deviceLoginKey(): Promise<string | null> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== "android" || !Capacitor.isPluginAvailable("DeviceAccount")) return null;
  try {
    const { key } = await DeviceAccount.getKey();
    return /^[0-9a-f]{64}$/.test(key) ? key : null;
  } catch {
    return null;
  }
}

/** Restores the local ID, or the ID previously confirmed on this Android phone after a reinstall. */
export async function restoreSavedUid(): Promise<string | null> {
  const local = getSavedUid();
  if (local) return local;
  const key = await deviceLoginKey();
  if (!key) return null;
  try {
    const { data, error } = await supabase.rpc("read_device_login_hint", { _device_key: key });
    if (error || !validUid(data)) return null;
    saveUid(data);
    return data;
  } catch {
    return null;
  }
}

/** Called only after the authenticated profile has supplied its verified Free Fire ID. */
export async function rememberUid(uid: string): Promise<void> {
  if (!validUid(uid)) return;
  saveUid(uid);
  const key = await deviceLoginKey();
  if (!key) return;
  try { await supabase.rpc("remember_device_login", { _device_key: key }); } catch { /* Login is never blocked by a hint failure. */ }
}

export async function forgetUid(): Promise<void> {
  try { localStorage.removeItem(ID_KEY); } catch { /* Nothing else to clear locally. */ }
  const key = await deviceLoginKey();
  if (!key) return;
  try { await supabase.rpc("forget_device_login_hint", { _device_key: key }); } catch { /* The visible ID is already cleared. */ }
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
