import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n";

/** endsAt comes from the server (UTC); serverOffsetMs corrects the device clock so everyone sees the same time. */
export function Countdown({ endsAt, serverOffsetMs = 0 }: { endsAt: string; serverOffsetMs?: number }) {
  const { t } = useI18n();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now() + serverOffsetMs);
    const id = setInterval(() => setNow(Date.now() + serverOffsetMs), 1000);
    return () => clearInterval(id);
  }, [serverOffsetMs]);

  if (now === null) return <div className="h-14" />;
  const left = Math.max(0, new Date(endsAt).getTime() - now);
  const s = Math.floor(left / 1000);
  const parts = [
    [Math.floor(s / 86400), t("days")],
    [Math.floor((s % 86400) / 3600), t("hours")],
    [Math.floor((s % 3600) / 60), t("minutes")],
    [s % 60, t("seconds")],
  ] as const;
  return (
    <div className="text-center">
      <div className="flex items-start justify-center gap-1.5 tabular-nums" aria-live="off">
        {parts.map(([v, l], i) => (
          <div key={l} className="flex items-start gap-1.5">
            <div className="min-w-12 text-center">
              <div className={`font-display text-3xl leading-none ${left === 0 ? "text-muted-foreground" : ""}`}>{String(v).padStart(2, "0")}</div>
              <div className="mt-1 text-[10px] uppercase tracking-wider text-muted-foreground">{l}</div>
            </div>
            {i < 3 && <span className="font-display text-2xl leading-none text-primary/70">:</span>}
          </div>
        ))}
      </div>
      {left === 0 && (
        <div className="mt-3">
          <p className="font-display text-lg text-gold">{t("roundEnded")}</p>
          <p className="text-xs text-muted-foreground">{t("awaitingValidation")}</p>
        </div>
      )}
    </div>
  );
}
