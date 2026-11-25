import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { SOCIALS, SOCIAL_LABEL, socialUrl, type Social } from "@/lib/sponsor-links";
import { siFacebook, siInstagram, siTelegram, siTiktok, siVk } from "simple-icons";
import { getPlayerSocial, setMySocial } from "@/lib/player-social.functions";
import { ReadFailure } from './ReadFailure';

const LOGOS: Record<Social, { path: string; hex: string }> = { tiktok: siTiktok, instagram: siInstagram, facebook: siFacebook, telegram: siTelegram, vk: siVk };

/** Official brand mark, drawn in the brand's own color on a white disc. */
export function SocialLogo({ kind, size = 22 }: { kind: Social; size?: number }) {
  const logo = LOGOS[kind];
  return <span className="ff-social-logo" style={{ width: size, height: size }} aria-hidden>
    <svg viewBox="0 0 24 24" width={size * 0.62} height={size * 0.62} fill={`#${logo.hex}`}><path d={logo.path} /></svg>
  </span>;
}

export function PlayerSocial({ uid, userId }: { uid: string | null; userId?: string | null | undefined }) {
  const { userId: viewer } = useAuth();
  const { lang } = useI18n();
  const ru = lang === "ru";
  const load = useServerFn(getPlayerSocial);
  const save = useServerFn(setMySocial);
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [platform, setPlatform] = useState<Social>("tiktok");
  const [handle, setHandle] = useState("");
  const state = useQuery({
    queryKey: ["player-social", viewer, userId, uid],
    enabled: !!viewer && (!!userId || !!uid),
    queryFn: () => load({ data: { userId, uid } }),
  });
  const mutation = useMutation({
    mutationFn: save,
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: ["player-social"] }); setOpen(false); },
    onError: () => toast.error(ru ? "Проверь имя аккаунта." : "Verifică numele contului."),
  });
  const p = state.data;
  if (viewer && state.isError && !p) return <ReadFailure onRetry={() => state.refetch()}/>;
  if (!viewer || !p) return null;
  const kind = (SOCIALS as readonly string[]).includes(p.platform ?? "") ? (p.platform as Social) : null;
  const url = kind ? socialUrl(kind, p.handle) : null;
  const name = p.handle ? "@" + p.handle.replace(/^@/, "").replace(/^https?:\/\/[^/]+\/@?/i, "").replace(/\/$/, "") : "";
  if (!url && !p.self) return null;
  const edit = () => { setPlatform(kind ?? "tiktok"); setHandle(p.handle ?? ""); setOpen(true); };
  const valid = !handle.trim() || !!socialUrl(platform, handle);
  return <div className="ff-id-sociallink">
    {state.isError && <ReadFailure onRetry={() => state.refetch()}/>}
    {url && kind && <a href={url} target="_blank" rel="noopener noreferrer" className={`ff-social-chip ff-social-${kind}`} aria-label={`${SOCIAL_LABEL[kind]} ${name}`}>
      <SocialLogo kind={kind} size={26} /><span className="ff-social-name">{SOCIAL_LABEL[kind].toUpperCase()}</span>
    </a>}
    {p.self && <Button variant="ghost" className="ff-id-follow" onClick={edit} aria-label={ru ? "Соцсеть" : "Rețea socială"}>
      {url ? <Pencil aria-hidden /> : <><Plus aria-hidden />{ru ? "Соцсеть" : "Rețea socială"}</>}
    </Button>}
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-[320px]">
        <DialogHeader><DialogTitle>{ru ? "Твоя соцсеть" : "Rețeaua ta socială"}</DialogTitle></DialogHeader>
        <p className="text-xs text-muted-foreground">{ru ? "Можно выбрать только одну." : "Poți alege doar una."}</p>
        <div className="grid grid-cols-3 gap-2" role="radiogroup">
          {SOCIALS.map((s) => <Button key={s} type="button" role="radio" aria-checked={platform === s} variant={platform === s ? "default" : "outline"} size="sm" onClick={() => setPlatform(s)} className="gap-1 px-1"><SocialLogo kind={s} size={18} />{SOCIAL_LABEL[s]}</Button>)}
        </div>
        <Input value={handle} onChange={(e) => setHandle(e.target.value)} placeholder={ru ? "@имя_аккаунта" : "@nume_cont"} aria-invalid={!valid} />
        {!valid && <p className="text-xs text-destructive">{ru ? "Неверное имя или ссылка." : "Nume sau link invalid."}</p>}
        <div className="flex gap-2">
          {p.handle && <Button variant="outline" className="flex-1" disabled={mutation.isPending} onClick={() => mutation.mutate({ data: { platform, handle: "" } })}>{ru ? "Удалить" : "Șterge"}</Button>}
          <Button className="flex-1" disabled={!valid || !handle.trim() || mutation.isPending} onClick={() => mutation.mutate({ data: { platform, handle } })}>{ru ? "Сохранить" : "Salvează"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  </div>;
}
