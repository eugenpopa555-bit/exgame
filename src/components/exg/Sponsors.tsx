import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, Info } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";

export const SOCIALS = ["tiktok", "instagram", "facebook", "telegram", "vk"] as const;
export type Social = (typeof SOCIALS)[number];
export const SOCIAL_LABEL: Record<Social, string> = { tiktok: "TikTok", instagram: "Instagram", facebook: "Facebook", telegram: "Telegram", vk: "VK" };

/** Only http(s) links are ever rendered as clickable. */
export function safeUrl(v: string | null | undefined) {
  if (!v) return null;
  const s = v.trim();
  const withProto = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  try {
    const u = new URL(withProto);
    return u.protocol === "https:" || u.protocol === "http:" ? u.href : null;
  } catch {
    return null;
  }
}

export function SocialIcon({ kind, className = "h-5 w-5" }: { kind: Social; className?: string }) {
  const p = { className, viewBox: "0 0 24 24", "aria-hidden": true } as const;
  switch (kind) {
    case "tiktok":
      return <svg {...p} fill="currentColor"><path d="M16.6 5.8A4.3 4.3 0 0 1 15.5 3h-3.1v12.4a2.6 2.6 0 1 1-2.6-2.6c.3 0 .5 0 .8.1V9.7a5.7 5.7 0 1 0 4.9 5.7V9.1a7.3 7.3 0 0 0 4.3 1.4V7.4a4.3 4.3 0 0 1-3.2-1.6Z" /></svg>;
    case "instagram":
      return <svg {...p} fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" /></svg>;
    case "facebook":
      return <svg {...p} fill="currentColor"><path d="M14 8.5V6.8c0-.8.5-1 1-1h2.3V2.1L14.2 2C10.8 2 10 4.5 10 6.2v2.3H7.6V12H10v10h4V12h2.9l.4-3.5H14Z" /></svg>;
    case "telegram":
      return <svg {...p} fill="currentColor"><path d="M21.4 3.6 2.9 10.8c-1.2.5-1.2 1.2-.2 1.5l4.7 1.5 1.8 5.6c.2.6.4.8.9.8.4 0 .6-.2.9-.4l2.3-2.2 4.7 3.5c.9.5 1.5.2 1.7-.8l3.1-14.7c.3-1.3-.5-1.9-1.4-1.5ZM8.9 13.4l9.6-6c.5-.3.9-.1.5.2l-8 7.3-.3 3.4-1.8-4.9Z" /></svg>;
    case "vk":
      return <svg {...p} fill="currentColor"><path d="M12.8 17.5c-6 0-9.5-4.1-9.6-11h3c.1 5 2.4 7.2 4.1 7.6V6.5h2.9v4.3c1.7-.2 3.5-2.2 4.1-4.3h2.8a8.3 8.3 0 0 1-3.8 5.4 8.6 8.6 0 0 1 4.5 5.6h-3.1a5.4 5.4 0 0 0-4.5-3.9v3.9h-.4Z" /></svg>;
  }
}

export function useSponsors() {
  return useQuery({
    queryKey: ["sponsors"],
    queryFn: async () => (await supabase.from("sponsors").select("*").order("sort").order("created_at")).data ?? [],
  });
}

export function SponsorsSection() {
  const { lang } = useI18n();
  const ru = lang === "ru";
  const { data } = useSponsors();
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  return (
    <section className="glass-card overflow-hidden">
      <button className="flex w-full items-center gap-3 px-5 py-4 text-left" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <Info className="h-5 w-5 shrink-0 text-primary" />
        <span className="flex-1 font-semibold">{ru ? "Информация" : "Informații"}</span>
        <span className="grid h-8 w-8 place-items-center rounded-full border border-primary/50 bg-primary/15 text-primary">
          <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
        </span>
      </button>
      {open && (
        <div className="space-y-2 border-t border-border px-4 py-3">
          <p className="px-1 text-xs font-semibold uppercase tracking-widest text-gold">{ru ? "Спонсоры" : "Sponsori"}</p>
          {!data?.length && <p className="px-1 py-2 text-sm text-muted-foreground">{ru ? "Пока нет спонсоров." : "Încă nu sunt sponsori."}</p>}
          {data?.map((s) => {
            const links = SOCIALS.map((k) => [k, safeUrl(s[k])] as const).filter(([, u]) => u);
            const isOpen = sel === s.id;
            return (
              <div key={s.id} className="rounded-xl border border-border bg-card/60">
                <button className="flex w-full items-center gap-3 px-3 py-3 text-left" onClick={() => setSel(isOpen ? null : s.id)}>
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gold/20 font-display text-sm text-gold">{s.name.slice(0, 2).toUpperCase()}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{s.name}</span>
                    {s.role && <span className="block truncate text-xs text-muted-foreground">{s.role}</span>}
                  </span>
                  <ChevronRight className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${isOpen ? "rotate-90" : ""}`} />
                </button>
                {isOpen && (
                  <div className="space-y-3 px-3 pb-3">
                    {s.description && <p className="whitespace-pre-wrap text-sm text-muted-foreground">{s.description}</p>}
                    {links.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {links.map(([k, u]) => (
                          <a key={k} href={u!} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 rounded-full border border-border bg-background/60 px-3 py-1.5 text-xs font-semibold transition-colors hover:border-primary hover:text-primary">
                            <SocialIcon kind={k} className="h-4 w-4" /> {SOCIAL_LABEL[k]}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
