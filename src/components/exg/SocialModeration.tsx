import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { moderateSocial } from "@/lib/social.functions";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { useState } from "react";
import { toast } from "sonner";
export function SocialModeration() {
  const { lang } = useI18n();
  const ru = lang === "ru";
  const qc = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const act = useServerFn(moderateSocial);
  const q = useQuery({
    queryKey: ["social-reports"],
    queryFn: async () => {
      const r = await supabase
        .from("social_reports")
        .select("id,item_id,reason,created_at")
        .eq("resolved", false)
        .order("created_at", { ascending: false })
        .limit(100);
      if (r.error) throw r.error;
      return r.data;
    },
  });
  return (
    <section className="mb-6 space-y-3 border-b border-border pb-6">
      <h2>{ru ? "Жалобы на публикации" : "Raportări story-uri și postări"}</h2>
      {q.isError ? (
        <p>{ru ? "Недоступно" : "Indisponibil"}</p>
      ) : !q.data?.length ? (
        <p className="text-sm text-muted-foreground">{ru ? "Нет жалоб" : "Nicio raportare"}</p>
      ) : (
        q.data.map((r) => (
          <article key={r.id} className="space-y-2 rounded border border-border p-3">
            <p className="break-words">{r.reason}</p>
            <p className="text-xs text-muted-foreground">
              {r.item_id} · {new Date(r.created_at).toLocaleString()}
            </p>
            {[true, false].map((remove) => (
              <Button
                key={String(remove)}
                className="mr-2"
                variant={remove ? "destructive" : "outline"}
                disabled={busy === r.id}
                onClick={async () => {
                  setBusy(r.id);
                  try {
                    await act({ data: { id: r.id, remove } });
                    await qc.invalidateQueries({ queryKey: ["social-reports"] });
                  } catch {
                    toast.error(ru ? "Ошибка" : "Eroare");
                  } finally {
                    setBusy(null);
                  }
                }}
              >
                {remove
                  ? ru
                    ? "Удалить публикацию"
                    : "Elimină conținutul"
                  : ru
                    ? "Закрыть жалобу"
                    : "Închide raportarea"}
              </Button>
            ))}
          </article>
        ))
      )}
    </section>
  );
}
