import { Share2, Copy, Check } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/lib/i18n";
import { profileShareData } from "@/lib/profile-share";

export function ProfileShare({ uid, nickname }: { uid: string | null; nickname: string | null }) {
  const { lang } = useI18n();
  const ru = lang === "ru";
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  if (!uid || !/^\d{5,15}$/.test(uid)) return null;
  const data = profileShareData(uid, nickname, ru);
  const label = ru ? "Поделиться профилем" : "Distribuie profilul";
  const share = async () => {
    if (!navigator.share) { setOpen(true); return; }
    try { await navigator.share(data); }
    catch (e) { if (!(e instanceof Error && e.name === "AbortError")) setOpen(true); }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(`${data.text}\n${data.url}`); setCopied(true); }
    catch { toast.error(ru ? "Скопируй ссылку ниже." : "Copiază linkul de mai jos."); }
  };
  return <>
    <Button variant="ghost" className="ff-id-follow ff-id-share" title={label} aria-label={label} onClick={share}><Share2 aria-hidden /><span>{ru ? "Поделиться" : "Distribuie"}</span></Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-[320px]">
        <DialogHeader><DialogTitle>{label}</DialogTitle></DialogHeader>
        <img src={`/api/public/profile-image/${uid}`} alt={data.title} className="w-full rounded border border-border" />
        <p className="whitespace-pre-line text-sm">{data.text}</p>
        <Input readOnly value={data.url} aria-label={ru ? "Ссылка на профиль" : "Linkul profilului"} onFocus={(e) => e.currentTarget.select()} />
        <Button onClick={copy}>{copied ? <Check /> : <Copy />}{copied ? (ru ? "Скопировано" : "Copiat") : (ru ? "Копировать приглашение" : "Copiază invitația")}</Button>
      </DialogContent>
    </Dialog>
  </>;
}