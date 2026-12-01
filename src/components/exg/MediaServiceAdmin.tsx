import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Check, X } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { adminMediaServiceStatus } from "@/lib/cloudinary.functions";
import { btnSm } from "@/components/exg/ui";

const mb = (bytes: number | null) => (bytes === null ? "–" : `${(bytes / 1_048_576).toFixed(1)} MB`);

export function MediaServiceAdmin() {
  const { lang } = useI18n();
  const ru = lang === "ru";
  const check = useServerFn(adminMediaServiceStatus);
  const run = useMutation({ mutationFn: () => check(), onError: () => toast.error(ru ? "Проверка не удалась" : "Verificarea nu a reușit") });
  const s = run.data;
  const row = (name: string, ok: boolean | null) => (
    <li className={`flex items-center gap-2 ${ok ? "text-secondary" : ok === false ? "text-destructive" : "text-muted-foreground"}`}>
      {ok ? <Check className="h-4 w-4 shrink-0" /> : ok === false ? <X className="h-4 w-4 shrink-0" /> : <span className="w-4 text-center">–</span>}
      <span className="min-w-0">{name}</span>
    </li>
  );
  return (
    <section className="glass-card mt-3 space-y-2 px-4 py-3" aria-label="Cloudinary">
      <h2 className="text-lg">Cloudinary</h2>
      <p className="text-xs text-muted-foreground">{ru ? "Проверка сохраняет одну точку и сразу удаляет её." : "Verificarea salvează un singur punct și îl șterge imediat."}</p>
      <button className={btnSm} disabled={run.isPending} onClick={() => run.mutate()}>{run.isPending ? "…" : ru ? "Проверить" : "Verifică"}</button>
      {s && (
        <div role="status" className="space-y-2 text-sm">
          <ul className="space-y-1">
            {row(ru ? "Данные аккаунта сохранены" : "Datele contului sunt salvate", s.configured)}
            {row(ru ? "Вход в аккаунт" : "Intrarea în cont", s.configured ? s.signIn : null)}
            {row(ru ? "Загрузка файлов" : "Încărcarea fișierelor", s.upload)}
            {row(ru ? "Чтение расхода" : "Citirea consumului", s.usageAllowed)}
          </ul>
          {s.usage && (
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
              <dt className="text-muted-foreground">{ru ? "План" : "Plan"}</dt><dd>{s.usage.plan ?? "–"}</dd>
              <dt className="text-muted-foreground">{ru ? "Место" : "Spațiu"}</dt><dd>{mb(s.usage.storageBytes)}</dd>
              <dt className="text-muted-foreground">{ru ? "Трафик" : "Trafic"}</dt><dd>{mb(s.usage.bandwidthBytes)}</dd>
              <dt className="text-muted-foreground">{ru ? "Файлы" : "Fișiere"}</dt><dd>{s.usage.files ?? "–"}</dd>
              <dt className="text-muted-foreground">{ru ? "Кредиты" : "Credite"}</dt><dd>{s.usage.creditsUsed ?? "–"} / {s.usage.creditsLimit ?? "–"}</dd>
            </dl>
          )}
          {s.signIn && (s.upload === false || s.usageAllowed === false) && (
            <p className="text-xs text-destructive">{ru ? "Ключу не хватает прав. Выдайте в Cloudinary ключ с полным доступом." : "Cheia nu are toate drepturile. Creează în Cloudinary o cheie cu acces complet."}</p>
          )}
        </div>
      )}
    </section>
  );
}
