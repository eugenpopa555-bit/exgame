import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { PageHeader } from "@/components/exg/AppFrame";
import { btn, field } from "@/components/exg/ui";

export const Route = createFileRoute("/reset-password")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { name: "robots", content: "noindex" },
      { title: "Resetare parolă — EX GAMING" },
      { name: "description", content: "Setează o parolă nouă pentru contul EX GAMING." },
      { property: "og:title", content: "Resetare parolă — EX GAMING" },
      { property: "og:description", content: "Setează o parolă nouă pentru contul EX GAMING." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Reset,
});

function Reset() {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [recovery, setRecovery] = useState(false);
  useEffect(() => {
    const isRecovery = new URLSearchParams(window.location.hash.slice(1)).get("type") === "recovery";
    if (!isRecovery) return;
    let alive = true;
    void supabase.auth.getSession().then(({ data, error }) => {
      if (alive) setRecovery(!error && !!data.session);
    });
    return () => { alive = false; };
  }, []);
  return (
    <>
      <PageHeader />
      <main className="px-4">
        <form
          className="glass-card space-y-3 p-5"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!recovery || busy) return;
            setBusy(true);
            try {
              const { error } = await supabase.auth.updateUser({ password: pw });
              if (error) { toast.error(error.message); return; }
              toast.success(t("passwordSaved"));
              navigate({ to: "/profil" });
            } catch { toast.error(t("error")); }
            finally { setBusy(false); }
          }}
        >
          <h1 className="text-xl">{t("newPassword")}</h1>
          {!recovery && <p role="alert" className="text-sm text-muted-foreground">{lang === "ru" ? "Откройте действующую ссылку восстановления. Если вы вошли с временным паролем, вернитесь ко входу." : "Deschide un link valid de recuperare. Dacă ai intrat cu o parolă temporară, revino la intrare."}</p>}
          <input className={field} type="password" minLength={8} required value={pw} onChange={(e) => setPw(e.target.value)} placeholder={t("newPassword")} />
          <button className={btn} disabled={busy || !recovery}>
            {t("savePassword")}
          </button>
        </form>
      </main>
    </>
  );
}
