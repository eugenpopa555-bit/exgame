import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { registerPlayer } from "@/lib/exg.functions";
import { newSecret, saveDeviceAccount, signInFromDevice } from "@/lib/device-account";
import { PageHeader } from "@/components/exg/AppFrame";
import { btn, field } from "@/components/exg/ui";

const REGIONS = ["EU", "IND", "BR", "SG", "RU", "ID", "TW", "US", "VN", "TH", "ME", "PK", "CIS", "BD", "NA", "SAC"];

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>) => ({ next: typeof s["next"] === "string" && s["next"].startsWith("/") ? s["next"] : undefined }),
  head: () => ({
    meta: [
      { title: "Intră cu ID Free Fire — EX GAMING" },
      { name: "description", content: "Intră în EX GAMING cu ID-ul Free Fire și numele din joc." },
      { property: "og:title", content: "Intră cu ID Free Fire — EX GAMING" },
      { property: "og:description", content: "Intră în EX GAMING cu ID-ul Free Fire și numele din joc." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const { t } = useI18n();
  const { userId } = useAuth();
  const { next } = Route.useSearch();
  const navigate = useNavigate();
  const register = useServerFn(registerPlayer);
  const [mode, setMode] = useState<"member" | "leader">("member");
  const [region, setRegion] = useState("EU");
  const [uid, setUid] = useState("");
  const [nickname, setNickname] = useState("");
  const [clanName, setClanName] = useState("");
  const [guildId, setGuildId] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (userId) navigate({ to: next ?? "/profil", replace: true });
  }, [userId, next, navigate]);

  useEffect(() => {
    signInFromDevice();
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const secret = newSecret();
      const r = await register({ data: { uid, nickname, region, secret, clanName: mode === "leader" ? clanName : "", guildId: mode === "leader" ? guildId : "" } });
      if (!r.ok) {
        toast.error(r.error === "uid_taken" ? t("idUsed") : r.error === "clan_exists" ? t("clanExists") : t("invalid"));
        return;
      }
      saveDeviceAccount({ email: r.email, secret });
      const { error } = await supabase.auth.signInWithPassword({ email: r.email, password: secret });
      if (error) toast.error(t("error"));
    } catch {
      toast.error(t("error"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader />
      <main className="px-4">
        <form onSubmit={submit} className="glass-card space-y-3 p-5">
          <h1 className="text-xl">{t("ffIdLogin")}</h1>
          <div className="grid grid-cols-2 rounded-full border border-border bg-card p-1 text-sm font-semibold">
            {(["member", "leader"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`rounded-full py-2 transition-colors ${mode === m ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
              >
                {m === "member" ? t("asPlayer") : t("asLeader")}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-2">
            <select className={field} value={region} onChange={(e) => setRegion(e.target.value)} aria-label={t("region")}>
              {REGIONS.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
            <input className={`${field} col-span-2`} inputMode="numeric" required minLength={5} placeholder={t("ffId")} value={uid} onChange={(e) => setUid(e.target.value.replace(/\D/g, ""))} />
          </div>
          <input className={field} required minLength={2} maxLength={30} placeholder={t("gameName")} value={nickname} onChange={(e) => setNickname(e.target.value)} />
          {mode === "leader" && (
            <>
              <input className={field} required minLength={2} maxLength={40} placeholder={t("clanName")} value={clanName} onChange={(e) => setClanName(e.target.value)} />
              <input className={field} inputMode="numeric" placeholder={t("gameClanId")} value={guildId} onChange={(e) => setGuildId(e.target.value.replace(/\D/g, ""))} />
            </>
          )}
          <button className={btn} disabled={busy}>
            {busy ? t("loading") : t("enter")}
          </button>
          <p className="text-center text-xs text-muted-foreground">{t("deviceNote")}</p>
          <p className="text-center text-xs text-muted-foreground">{t("noGarena")}</p>
        </form>
      </main>
    </>
  );
}
