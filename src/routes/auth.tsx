import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { PageHeader } from "@/components/exg/AppFrame";

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>) => ({ next: typeof s.next === "string" && s.next.startsWith("/") ? s.next : undefined }),
  head: () => ({
    meta: [
      { title: "Conectare — EX GAMING" },
      { name: "description", content: "Conectează-te sau creează un cont EX GAMING." },
      { property: "og:title", content: "Conectare — EX GAMING" },
      { property: "og:description", content: "Conectează-te sau creează un cont EX GAMING." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

export const field = "w-full rounded-xl border border-border bg-card px-4 py-3 text-sm outline-none focus:border-primary";
export const btn = "w-full rounded-full bg-primary py-3 text-sm font-semibold text-primary-foreground shadow-glow disabled:opacity-50";

function AuthPage() {
  const { t, lang } = useI18n();
  const { userId } = useAuth();
  const { next } = Route.useSearch();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"in" | "up" | "forgot">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (userId) navigate({ to: next ?? "/profil", replace: true });
  }, [userId, next, navigate]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "in") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) toast.error(error.message);
      } else if (mode === "up") {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin + (next ?? "/profil"), data: { lang } },
        });
        if (error) toast.error(error.message);
        else {
          toast.success(t("checkEmail"));
          setMode("in");
        }
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + "/reset-password" });
        if (error) toast.error(error.message);
        else toast.success(t("resetSent"));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader />
      <main className="px-4">
        <form onSubmit={submit} className="glass-card space-y-3 p-5">
          <h1 className="text-xl">{mode === "up" ? t("signUp") : mode === "forgot" ? t("forgot") : t("signIn")}</h1>
          <input className={field} type="email" required autoComplete="email" placeholder={t("email")} value={email} onChange={(e) => setEmail(e.target.value)} />
          {mode !== "forgot" && (
            <input
              className={field}
              type="password"
              required
              minLength={8}
              autoComplete={mode === "up" ? "new-password" : "current-password"}
              placeholder={t("password")}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          )}
          <button className={btn} disabled={busy}>
            {mode === "up" ? t("signUp") : mode === "forgot" ? t("sendReset") : t("signIn")}
          </button>
          <div className="flex flex-col gap-2 pt-1 text-center text-sm text-secondary">
            <button type="button" onClick={() => setMode(mode === "up" ? "in" : "up")}>
              {mode === "up" ? t("haveAccount") : t("noAccount")}
            </button>
            {mode === "in" && (
              <button type="button" onClick={() => setMode("forgot")}>
                {t("forgot")}
              </button>
            )}
          </div>
          <p className="text-center text-xs text-muted-foreground">{t("noGarena")}</p>
        </form>
      </main>
    </>
  );
}
