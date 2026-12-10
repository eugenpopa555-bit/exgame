import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { useSignedUrl } from "@/lib/storage";
import { usd, SHOP_PAYMENTS_ENABLED, useShopProducts, type ShopProduct } from "@/lib/shop";
import { BackButton } from "@/components/exg/BackButton";
import { RecipientCard } from "@/components/exg/RecipientCard";
import { btn, btnGhost, field } from "@/components/exg/ui";
import diamonds from "@/assets/shop-diamonds.jpg";
import packageFrame from "@/assets/winter-package-frame.png";
import snowyPlus from "@/assets/winter-snowy-plus.png";
import winterCardSnow from "@/assets/winter-card-snow.jpg";
import { WinterMusic, WinterSnow } from "@/components/exg/WinterShop";
import { Button } from "@/components/ui/button";
import { shopPricing } from "@/lib/shop-pricing";
import { useWinter, WinterPage } from '@/lib/season-provider';
import { Plus } from 'lucide-react';
import { useServerFn } from "@tanstack/react-start";
import { createXsollaCheckout } from "@/lib/xsolla.functions";
import { NewYearGarland } from '@/components/exg/NewYearDecor';
import { ShopTransactions } from '@/components/exg/ShopTransactions';

export const Route = createFileRoute("/shop")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { name: "robots", content: "noindex" },
      { title: "Magazin diamante Free Fire — EX GAMING" },
      { name: "description", content: "Pachete de diamante Free Fire CIS cu verificarea contului destinatar, în EX GAMING." },
      { property: "og:title", content: "Magazin diamante Free Fire — EX GAMING" },
      { property: "og:description", content: "Pachete de diamante Free Fire CIS cu verificarea contului destinatar." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: WinterShopPage,
});

function WinterShopPage() {
  return <WinterPage><Shop /></WinterPage>;
}

const CARD_FLAKES: [number, number, number, number][] = [[8, 9, 6, 0], [22, 12, 8, 3], [38, 8, 5.5, 1.5], [55, 11, 7, 4.5], [70, 9, 6.5, 2], [85, 13, 9, 6], [30, 7, 5, 3.8], [62, 10, 8.5, 0.8]];

function ProductImg({ path }: { path: string | null }) {
  const url = useSignedUrl("site-media", path);
  return <img src={url ?? diamonds} alt="" width={64} height={64} loading="lazy" className="h-14 w-14 shrink-0 rounded-xl border border-border object-cover" />;
}

function Shop() {
  const winter = useWinter();
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => (lang === "ru" ? ru : ro);
  const { data, isLoading } = useShopProducts();
  const [pick, setPick] = useState<ShopProduct | null>(null);
  return (
    <main className="winter-shop relative isolate min-h-dvh px-4 pb-28 pt-3">
      {winter && <WinterSnow />}
      <div className="relative z-10 space-y-6">
      <div className="winter-heading winter-garland-header relative flex items-center gap-3 py-2">
        <NewYearGarland />
        <BackButton />
        <h1 className="flex-1 text-center text-2xl italic">FREE FIRE</h1>
        <ShopTransactions />
        {winter && <WinterMusic />}
      </div>
      <p className="text-xs uppercase tracking-widest text-secondary">{L("Diamante Free Fire CIS", "Алмазы Free Fire CIS")} · {data?.length ?? 0}</p>
      {!SHOP_PAYMENTS_ENABLED && (
        <p className="rounded-xl border border-gold/40 bg-gold/10 px-3 py-2 text-xs">{L("Plata și livrarea nu sunt încă active. Poți verifica pachetele și contul destinatar.", "Оплата и доставка пока не активны. Можно посмотреть пакеты и проверить аккаунт получателя.")}</p>
      )}
      <p className="text-center text-xs text-secondary">{L("Ofertă la prima cumpărătură · USD", "Скидка на первую покупку · USD")}</p>
      {isLoading ? <p className="text-sm text-muted-foreground">…</p> : pick ? (
        <Checkout product={pick} onBack={() => setPick(null)} />
      ) : (
        <ul className="grid grid-cols-2 gap-x-5 gap-y-7 px-1.5 pt-3">
          {data?.map((p) => (
            <li key={p.id}>
              <Button variant="ghost" disabled={!p.available} aria-label={L(`Cumpără ${p.diamonds} diamante`, `Купить ${p.diamonds} алмазов`)} onClick={() => setPick(p)} style={winter ? { backgroundImage: `linear-gradient(to bottom, color-mix(in oklab, var(--winter-deep) 15%, transparent), color-mix(in oklab, var(--winter-deep) 70%, transparent)), url(${winterCardSnow})` } : undefined} className="winter-product relative flex h-auto min-h-48 w-full flex-col gap-2 whitespace-normal px-2 pb-3 pt-8 text-center transition-transform active:scale-[.98] disabled:opacity-50">
                {winter && CARD_FLAKES.map((f, i) => <span key={i} aria-hidden="true" className="winter-fx winter-flake" style={{ left: `${f[0]}%`, fontSize: f[1], animationDuration: `${f[2]}s`, animationDelay: `-${f[3]}s` }}>❄</span>)}
                {winter && <img src={packageFrame} alt="" aria-hidden="true" width={1024} height={1024} className="winter-package-frame" />}
                <ProductImg path={p.image_path} />
                <span className="min-w-0">
                  <span className="block font-display text-base">{p.diamonds} 💎</span>
                  <span className="text-[11px] text-muted-foreground">{L("Reîncărcare", "Пополнение")} · {p.region}</span>
                </span>
                {p.available ? <PackagePrice product={p} /> : <span className="font-display text-gold">{L("Indisponibil", "Нет в наличии")}</span>}
                <span className="winter-plus-target" aria-hidden="true">{winter ? <img src={snowyPlus} alt="" width={816} height={816} loading="lazy" className="winter-snowy-plus" /> : <Plus className="h-5 w-5" />}</span>
              </Button>
            </li>
          ))}
        </ul>
      )}
      </div>
    </main>
  );
}

function PackagePrice({ product }: { product: ShopProduct }) {
  // No checkout/order lifecycle exists yet, so there are no verified paid orders.
  // Replace false with caller-owned server-verified history when checkout is enabled.
  // Never consume the offer on selection, confirmation, or a browser-storage flag.
  const pricing = shopPricing(product.diamonds, product.price_usd, false);
  return <span className="flex flex-wrap items-baseline justify-center gap-x-2 gap-y-1 font-display">
    {pricing.original !== null && <del className="text-xs text-muted-foreground">{usd(pricing.original)}</del>}
    <span className="text-gold">{usd(pricing.price)}</span>
  </span>;
}

function Checkout({ product, onBack }: { product: ShopProduct; onBack: () => void }) {
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => (lang === "ru" ? ru : ro);
  const { userId, profile } = useAuth();
  const [mode, setMode] = useState<"me" | "friend" | null>(null);
  const [uidInput, setUidInput] = useState("");
  const [friendUid, setFriendUid] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [verified, setVerified] = useState(false);

  const pay = useServerFn(createXsollaCheckout);
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const recipient = mode === "me" ? profile?.ff_uid : friendUid;
  const startPay = async () => {
    if (!recipient) return;
    setPaying(true); setPayError(null);
    try {
      const r = await pay({ data: { productId: product.id, recipientUid: recipient, returnUrl: `${window.location.origin}/shop` } });
      if ("url" in r && r.url) { window.location.href = r.url; return; }
      setPayError(("error" in r && r.error) || "Eroare");
    } catch { setPayError(L("Plata nu este disponibilă acum.", "Оплата сейчас недоступна.")); }
    setPaying(false);
  };
  const reset = (m: "me" | "friend" | null) => { setMode(m); setFriendUid(null); setUidInput(""); setConfirmed(false); setVerified(false); };

  return (
    <section className="space-y-3">
      <div className="glass-card flex items-center gap-3 p-3">
        <ProductImg path={product.image_path} />
        <div className="flex-1"><p className="font-display">{product.diamonds} 💎</p><p className="text-xs text-muted-foreground">{product.region}</p></div>
        <PackagePrice product={product} />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" aria-pressed={mode === "me"} onClick={() => reset("me")} className={`winter-shop-choice h-auto min-h-16 whitespace-normal px-4 py-4 font-display text-sm ${mode === "me" ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}>{L("PENTRU MINE", "ДЛЯ СЕБЯ")}</Button>
        <Button variant="outline" aria-pressed={mode === "friend"} onClick={() => reset("friend")} className={`winter-shop-choice h-auto min-h-16 whitespace-normal px-4 py-4 font-display text-sm ${mode === "friend" ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}>{L("PENTRU PRIETEN", "ДЛЯ ДРУГА")}</Button>
      </div>

      {mode === "me" && (!userId ? (
        <Link to="/auth" search={{ next: "/shop" }} className="glass-card block p-4 text-center text-primary">{L("Autentifică-te", "Войти")}</Link>
      ) : !profile?.ff_uid ? (
        <p className="glass-card p-4 text-sm">{L("Leagă mai întâi ID-ul Free Fire în Profil.", "Сначала привяжите Free Fire ID в профиле.")}</p>
      ) : (
        <RecipientCard uid={profile.ff_uid} userId={userId} onVerified={setVerified} fallback={{ nickname: profile.ff_nickname, level: profile.ff_level, region: profile.ff_region, avatar: profile.avatar_url }} />
      ))}

      {mode === "friend" && !friendUid && (
        <form className="glass-card space-y-2 p-4" onSubmit={(e) => { e.preventDefault(); if (/^\d{5,15}$/.test(uidInput)) setFriendUid(uidInput); }}>
          <p className="text-xs font-semibold uppercase tracking-wider text-secondary">{L("Introdu ID-ul prietenului", "Введите ID друга")}</p>
          <input className={field} inputMode="numeric" placeholder="ID Free Fire" value={uidInput} onChange={(e) => setUidInput(e.target.value.replace(/\D/g, "").slice(0, 15))} />
          <button className={btn} disabled={!/^\d{5,15}$/.test(uidInput) || !userId}>{L("Verifică jucătorul", "Проверить игрока")}</button>
          {!userId && <p className="text-xs text-muted-foreground">{L("Autentifică-te pentru verificare.", "Войдите для проверки.")}</p>}
        </form>
      )}
      {mode === "friend" && friendUid && (
        <RecipientCard key={friendUid} uid={friendUid} onVerified={setVerified} />
      )}

      {(mode === "me" ? !!profile?.ff_uid : !!friendUid) && (
        <div className="space-y-2">
          {!confirmed ? (
            <div className="grid grid-cols-2 gap-2">
              <button className={btn} disabled={!verified} onClick={() => setConfirmed(true)}>{mode === "me" ? L("Da, e contul meu", "Да, это мой аккаунт") : L("Da, e prietenul meu", "Да, это мой друг")}</button>
              {mode === "friend" ? <button className={btnGhost} onClick={() => reset("friend")}>{L("Schimbă ID", "Изменить ID")}</button> : <span />}
            </div>
          ) : (
            <p className="text-center text-xs text-secondary">✓ {L("Destinatar confirmat", "Получатель подтверждён")}</p>
          )}
          <button className={btn} onClick={startPay} disabled={!confirmed || paying || product.price_usd == null}>
            {paying ? L("Se deschide plata…", "Открываем оплату…") : L("Plată de test (Sandbox)", "Тестовая оплата (Sandbox)")}
          </button>
          <p className="text-center text-[11px] text-muted-foreground">{L("Mod test: nu se iau bani reali și nu se livrează diamante.", "Тестовый режим: деньги не списываются, алмазы не доставляются.")}</p>
          {payError && <p className="text-center text-xs text-destructive">{payError}</p>}
        </div>
      )}
      <Button variant="outline" className="winter-shop-choice h-auto min-h-14 w-full whitespace-normal px-4 py-4" onClick={onBack}>{L("Înapoi la pachete", "Назад к пакетам")}</Button>
    </section>
  );
}
