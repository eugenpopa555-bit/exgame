import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, HelpCircle, Image, ImagePlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useI18n } from '@/lib/i18n';
import { StoredAvatar } from './Img';
import { bannerCatalog, catalogBannerUrl } from '@/lib/banner-catalog';

export function ProfileGuide({ userId, avatar, banner, onAvatar, onBanner }: {
  userId: string; avatar: string | null | undefined; banner: string | null | undefined;
  onAvatar: () => void; onBanner: () => void;
}) {
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => lang === 'ru' ? ru : ro;
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const key = `ex-profile-personalization-guide:${userId}`;
  useEffect(() => {
    setStep(0);
    try { setOpen(localStorage.getItem(key) !== 'done'); }
    catch { setOpen(true); }
  }, [key]);
  const finish = () => {
    try { localStorage.setItem(key, 'done'); } catch { /* This visit still stays dismissed. */ }
    setOpen(false);
  };
  const preview = catalogBannerUrl(banner) ?? bannerCatalog[0]?.url;
  return <>
    <div className="flex justify-end">
      <Button variant="ghost" size="icon" className="h-9 w-9 text-secondary" aria-label={L('Ghid de personalizare a profilului', 'Гид по оформлению профиля')} title={L('Ghid de personalizare a profilului', 'Гид по оформлению профиля')} onClick={() => { setStep(0); setOpen(true); }}><HelpCircle /></Button>
    </div>
    <Dialog open={open} onOpenChange={(value) => { if (!value) finish(); }}>
      <DialogContent className="w-[calc(100%-2rem)] max-w-80 gap-5 rounded-lg border-secondary/40 p-5">
        <div className="flex items-center gap-2 pr-6 text-secondary" aria-label={L(`Pasul ${step + 1} din 2`, `Шаг ${step + 1} из 2`)}>
          <ImagePlus className={step === 0 ? 'h-5 w-5' : 'h-5 w-5 text-muted-foreground'} /><span className="h-px w-8 bg-border" /><Image className={step === 1 ? 'h-5 w-5' : 'h-5 w-5 text-muted-foreground'} /><span className="ml-auto text-xs">{step + 1} / 2</span>
        </div>
        <div className="grid h-32 place-items-center overflow-hidden rounded-md border border-border bg-muted">
          {step === 0 ? <StoredAvatar bucket="avatars" path={avatar} fallback="EX" className="h-24 w-24 rounded-md object-cover" /> : preview && <img src={preview} alt="" className="h-full w-full object-cover" />}
        </div>
        <div className="space-y-3">
          <DialogTitle className="font-display text-base">{step === 0 ? L('Avatarul tău, alegerea ta', 'Твой аватар — твой выбор') : L('Un fundal pe stilul tău', 'Фон в твоём стиле')}</DialogTitle>
          <DialogDescription className="text-sm leading-relaxed">{step === 0 ? L('Apasă pe poza ta de profil. Alege un avatar din colecție sau „Poză din telefon” pentru orice imagine preferată.', 'Нажми на фото профиля. Выбери аватар из коллекции или «Фото с телефона», чтобы поставить любимое изображение.') : L('Apasă pe pictograma imaginii din dreptul numelui. Alege un fundal din colecție: îl vor vedea și ceilalți când îți deschid profilul.', 'Нажми на значок изображения рядом с именем. Выбери фон из коллекции: его увидят и другие игроки в твоём профиле.')}</DialogDescription>
        </div>
        {step === 1 && <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={() => { finish(); onAvatar(); }}><ImagePlus />{L('Avatar', 'Аватар')}</Button>
          <Button variant="secondary" onClick={() => { finish(); onBanner(); }}><Image />{L('Fundal', 'Фон')}</Button>
        </div>}
        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 border-t border-border pt-3">
          <Button variant="ghost" size="icon" disabled={step === 0} aria-label={L('Pasul anterior', 'Предыдущий шаг')} onClick={() => setStep(0)}><ArrowLeft /></Button>
          <Button variant="outline" className="min-w-0" onClick={() => { if (step === 0) setStep(1); else finish(); }}>{step === 0 ? L('Mai departe', 'Далее') : L('Am înțeles', 'Понятно')}{step === 0 ? <ArrowRight /> : <Check />}</Button>
        </div>
      </DialogContent>
    </Dialog>
  </>;
}