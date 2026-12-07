import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { fmtDate } from "@/lib/data";
import { prepareImage, uploadImage } from "@/lib/storage";
import { EmptyState, PageHeader } from "@/components/exg/AppFrame";
import { PencilBadge, StoredAvatar } from "@/components/exg/Img";
import { ClanMembers } from "@/components/exg/ClanMembers";
import { Button } from "@/components/ui/button";
import { btnSm, field } from "@/components/exg/ui";

export const Route = createFileRoute("/clan/$id")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Pagina clanului — EX GAMING" },
      { name: "description", content: "Pagina clanului Free Fire pe EX GAMING: liderul real, membri și anunțuri." },
      { property: "og:title", content: "Pagina clanului — EX GAMING" },
      { property: "og:description", content: "Pagina clanului Free Fire pe EX GAMING: liderul real, membri și anunțuri." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ClanPage,
});

function ClanPage() {
  const { id } = Route.useParams();
  const { t, lang } = useI18n();
  const { userId, profile, refresh, membership } = useAuth();
  const logoRef = useRef<HTMLInputElement>(null);
  const clanQ = useQuery({
    queryKey: ["clan", id, userId],
    enabled: !!userId,
    refetchInterval: 60_000,
    queryFn: async () => (await supabase.from("clans").select("*").eq("id", id).maybeSingle()).data,
  });
  const clan = clanQ.data;
  const isLeader = !!clan && clan.leader_id === userId && clan.status === "approved" && clan.captain_match === true && clan.captain_id === profile?.ff_uid && clan.guild_id === profile?.ff_guild_id;
  const [ann, setAnn] = useState<string | null>(null);

  if (clanQ.isLoading) return <PageHeader />;
  if (!clan)
    return (
      <>
        <PageHeader />
        <main className="px-4">
          <EmptyState title={t("noClans")} />
        </main>
      </>
    );

  const updateClan = async (patch: { logo_url?: string; slogan?: string | null; announcement?: string }) => {
    const { error } = await supabase.from("clans").update(patch).eq("id", id);
    if (error) { toast.error(t("error")); return; }
    toast.success(t("saved"));
    clanQ.refetch();
    refresh();
  };

  return (
    <>
      <PageHeader />
      <main className="space-y-5 px-4">
        <section className="glass-card flex flex-col items-center p-6 text-center">
          <Button variant="ghost" className="group relative h-auto p-0" disabled={!isLeader} onClick={() => logoRef.current?.click()} aria-label={t("logo")}>
            <StoredAvatar bucket="clan-logos" path={clan.logo_url} fallback={clan.name ?? "CL"} className="h-24 w-24 border-2 border-primary text-2xl shadow-glow" />
            {isLeader && <PencilBadge />}
          </Button>
          <input
            ref={logoRef}
            type="file"
            accept="image/*"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const blob = await prepareImage(f, 3, 512);
              if (!blob) { toast.error(t("photoTooBig")); return; }
              const path = await uploadImage("clan-logos", id, blob);
              if (!path) { toast.error(t("error")); return; }
              updateClan({ logo_url: path });
            }}
          />
          <h1 className="mt-3 break-all text-xl">{clan.name ?? t("unnamed")}</h1>
          <SloganEditor slogan={clan.slogan} canEdit={isLeader} onSave={(v) => updateClan({ slogan: v || null })} />
          <p className="text-sm text-muted-foreground">
            Guild ID {clan.guild_id} · {clan.region}
            {clan.level != null && ` · ${t("level")} ${clan.level}`}
            {clan.member_num != null && ` · ${clan.member_num}/${clan.capacity ?? "—"}`}
          </p>
          <p className="mt-2 text-sm">
            {clan.points_status === "verified" && clan.points != null ? (
              <span className="text-gold">
                {clan.points.toLocaleString()} {t("points")} · {t("updated")} {fmtDate(clan.points_updated_at, lang)}
              </span>
            ) : (
              <span className="text-muted-foreground">{t("pointsUnavailable")}</span>
            )}
          </p>
          {clan.status !== "approved" && <p className="mt-2 text-xs text-gold">{t(`status_${clan.status}` as "status_pending")}</p>}
        </section>

        {(clan.announcement || isLeader) && (
          <section className="glass-card space-y-2 p-5">
            <h2 className="text-base">📌 {t("announcement")}</h2>
            {isLeader ? (
              <>
                <textarea className={field} rows={3} value={ann ?? clan.announcement ?? ""} onChange={(e) => setAnn(e.target.value)} maxLength={500} />
                <button className={btnSm} onClick={() => updateClan({ announcement: ann ?? "" })}>
                  {t("save")}
                </button>
              </>
            ) : (
              <p className="whitespace-pre-wrap text-sm">{clan.announcement}</p>
            )}
          </section>
        )}

        <section className="py-3">
          <ClanMembers clanId={id} clanName={clan.name} />
          {membership?.clan_id === id && membership.status === "active" && <Link to="/mesaje" className="block pt-2 text-sm text-secondary">{t("openChat")} ›</Link>}
        </section>
      </main>
    </>
  );
}

function SloganEditor({ slogan, canEdit, onSave }: { slogan: string | null; canEdit: boolean; onSave: (v: string) => void }) {
  const { lang } = useI18n();
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState(slogan ?? "");
  const L = lang === "ru"
    ? { add: "Добавить слоган клана", save: "Сохранить", cancel: "Отмена", hint: "символов" }
    : { add: "Adaugă sloganul clanului", save: "Salvează", cancel: "Anulează", hint: "caractere" };
  if (editing)
    return (
      <form className="mt-2 w-full max-w-xs space-y-2" onSubmit={(e) => { e.preventDefault(); onSave(val.trim()); setEditing(false); }}>
        <input autoFocus className="w-full rounded-xl border border-border bg-input px-3 py-2 text-center text-sm italic" value={val} maxLength={50} onChange={(e) => setVal(e.target.value.slice(0, 50))} />
        <div className="flex items-center justify-between text-xs">
          <span className={val.length >= 50 ? "text-destructive" : "text-muted-foreground"}>{val.length}/50 {L.hint}</span>
          <span className="flex gap-3">
            <button type="button" className="text-muted-foreground" onClick={() => { setVal(slogan ?? ""); setEditing(false); }}>{L.cancel}</button>
            <button className="font-semibold text-primary">{L.save}</button>
          </span>
        </div>
      </form>
    );
  if (slogan)
    return (
      <p className="mt-1.5 max-w-xs break-words text-sm italic text-muted-foreground">
        “{slogan}”
        {canEdit && <button className="ml-1.5 text-primary" aria-label={L.add} onClick={() => setEditing(true)}>✎</button>}
      </p>
    );
  return canEdit ? <button className="mt-1.5 text-xs font-semibold text-primary" onClick={() => setEditing(true)}>✎ {L.add}</button> : null;
}
