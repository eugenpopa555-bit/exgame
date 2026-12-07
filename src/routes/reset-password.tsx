import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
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
  const { t } = useI18n();
  const navigate = useNavigate();
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <>
      <PageHeader />
      <main className="px-4">
        <form
          className="glass-card space-y-3 p-5"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            const { error } = await supabase.auth.updateUser({ password: pw });
            setBusy(false);
            if (error) { toast.error(error.message); return; }
            toast.success(t("passwordSaved"));
            navigate({ to: "/profil" });
          }}
        >
          <h1 className="text-xl">{t("newPassword")}</h1>
          <input className={field} type="password" minLength={8} required value={pw} onChange={(e) => setPw(e.target.value)} placeholder={t("newPassword")} />
          <button className={btn} disabled={busy}>
            {t("savePassword")}
          </button>
        </form>
      </main>
    </>
  );
}
