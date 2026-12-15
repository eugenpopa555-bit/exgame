import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { refreshMyFf } from "@/lib/exg.functions";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { useI18n } from "./i18n";
import { disconnectPhone } from "./native-push";
import { rememberUid } from "./device-account";
import { Button } from '@/components/ui/button';

export type Profile = Database["public"]["Tables"]["profiles"]["Row"];
export type Clan = Database["public"]["Tables"]["clans"]["Row"];
export type Membership = { clan_id: string; role: string; status: string; last_read_at: string; clan: Clan | null };

type AuthState = {
  ready: boolean;
  session: Session | null;
  userId: string | null;
  profile: Profile | null;
  membership: Membership | null;
  ledClan: Clan | null;
  isAdmin: boolean;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
};

const Ctx = createContext<AuthState>({
  ready: false,
  session: null,
  userId: null,
  profile: null,
  membership: null,
  ledClan: null,
  isAdmin: false,
  refresh: async () => {},
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const { lang, setLang } = useI18n();
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [membership, setMembership] = useState<Membership | null>(null);
  const [ledClan, setLedClan] = useState<Clan | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const loadedFor = useRef<string | null>(null);

  const load = useCallback(async (uid: string | null) => {
    if (loadedFor.current !== uid) {
      loadedFor.current = uid;
      setProfile(null); setMembership(null); setLedClan(null); setIsAdmin(false); setLoadFailed(false);
    }
    if (!uid) {
      setProfile(null);
      setMembership(null);
      setLedClan(null);
      setIsAdmin(false);
      setLoadFailed(false);
      return;
    }
    try {
    const [p, m, l, r] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", uid).maybeSingle(),
      supabase.from("clan_members").select("clan_id, role, status, last_read_at").eq("user_id", uid).in("status", ["active", "pending"]).order("created_at", { ascending: false }),
      supabase.from("clans").select("*").eq("leader_id", uid).eq("captain_match", true).order("created_at", { ascending: false }).limit(1).maybeSingle(),
      supabase.rpc("has_role", { _user_id: uid, _role: "superadmin" }),
    ]);
    if (p.error || m.error || l.error || r.error) throw new Error('Account read unavailable');
    const mem = (m.data ?? []).find((x) => x.status === "active") ?? m.data?.[0] ?? null;
    let nextMembership: Membership | null = null;
    if (mem) {
      const { data: clan, error } = await supabase.from("clans").select("*").eq("id", mem.clan_id).maybeSingle();
      if (error) throw error;
      nextMembership = clan?.status === 'approved' && p.data?.ff_guild_id === clan.guild_id && !p.data?.banned ? { ...mem, clan } : null;
    }
    if (loadedFor.current !== uid) return;
    setProfile(p.data ?? null);
    if (p.data && (p.data.lang === 'ro' || p.data.lang === 'ru')) setLang(p.data.lang);
    setMembership(nextMembership);
    setLedClan(l.data?.captain_match === true && l.data.captain_id === p.data?.ff_uid && l.data.guild_id === p.data?.ff_guild_id && !p.data?.banned ? l.data : null);
    setIsAdmin(!!r.data);
    setLoadFailed(false);
    } catch {
      if (loadedFor.current !== uid) return;
      // Keep this account's last confirmed identity/clan; never retain a failed role check.
      setIsAdmin(false);
      setLoadFailed(true);
    }
  }, [setLang]);

  const restore = useCallback(async () => {
    setRestoring(true);
    try {
      const { data, error } = await supabase.auth.getSession();
      if (error) throw error;
      setSession(data.session);
      await load(data.session?.user.id ?? null);
    } catch { setLoadFailed(true); setIsAdmin(false); }
    finally { setReady(true); setRestoring(false); }
  }, [load]);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
        setTimeout(() => load(s?.user.id ?? null), 0);
      }
    });
    void restore();
    return () => sub.subscription.unsubscribe();
  }, [load, restore]);

  // Lightweight access readback and leased game refresh; no work while backgrounded.
  const syncedFor = useRef<string | null>(null);
  useEffect(() => {
    const uid = session?.user.id;
    if (!uid || !profile?.ff_uid || syncedFor.current === uid) return;
    syncedFor.current = uid;
    void rememberUid(profile.ff_uid);
    let running = false;
    const sync = () => {
      if (running || document.visibilityState !== 'visible') return;
      running = true;
      void refreshMyFf({ data: {} })
      .then((r) => { if (r.ok) void load(uid); })
      .catch(() => {}).finally(() => { running = false; });
    };
    sync();
    const timer = setInterval(sync, 60_000);
    document.addEventListener('visibilitychange', sync);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', sync); syncedFor.current = null; };
  }, [session?.user.id, profile?.ff_uid, load]);

  // Persist language choice to the account.
  useEffect(() => {
    if (profile && profile.lang !== lang) {
      supabase.from("profiles").update({ lang }).eq("id", profile.id).then(() => setProfile({ ...profile, lang }));
    }
  }, [lang, profile]);

  const value = useMemo<AuthState>(() => ({
    ready,
    session,
    userId: session?.user.id ?? null,
    profile,
    membership,
    ledClan,
    isAdmin,
    refresh: () => load(session?.user.id ?? null),
    signOut: async () => {
      await disconnectPhone();
      await supabase.auth.signOut();
    },
  }), [ready, session, profile, membership, ledClan, isAdmin, load]);
  return <Ctx.Provider value={value}>{loadFailed && !profile ? <main role="alert" className="fixed inset-0 z-[90] flex flex-col items-center justify-center gap-4 bg-background p-6 text-center text-foreground"><p>{lang === 'ru' ? 'Данные аккаунта временно недоступны.' : 'Datele contului sunt temporar indisponibile.'}</p><Button disabled={restoring} onClick={() => void restore()}>{lang === 'ru' ? 'Повторить' : 'Reîncearcă'}</Button></main> : children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);
