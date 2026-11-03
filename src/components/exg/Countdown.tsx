import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n";

/** endsAt must come from the server (UTC). serverOffsetMs corrects the device clock. */
export function Countdown({ endsAt, serverOffsetMs = 0 }: { endsAt: string | null; serverOffsetMs?: number }) {
  const { t } = useI18n();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now() + serverOffsetMs);
    const id = setInterval(() => setNow(Date.now() + serverOffsetMs), 1000);
    return () => clearInterval(id);
  }, [serverOffsetMs]);

  if (!endsAt) return <p className="text-center text-muted-foreground">{t("noRound")}</p>;
  if (now === null) return <div className="h-16" />;
  const left = Math.max(0, new Date(endsAt).getTime() - now);
  if (left === 0)
    return (
      <div className="text-center">
        <p className="font-display text-xl">{t("weekEnded")}</p>
        <p className="text-sm text-muted-foreground">{t("awaitingValidation")}</p>
      </div>
    );
  const s = Math.floor(left / 1000);
  const parts = [
    [Math.floor(s / 86400), t("days")],
    [Math.floor((s % 86400) / 3600), t("hours")],
    [Math.floor((s % 3600) / 60), t("minutes")],
    [s % 60, t("seconds")],
  ] as const;
  return (
    <div className="flex items-start justify-center gap-2 tabular-nums">
      {parts.map(([v, l], i) => (
        <div key={l} className="flex items-start gap-2">
          <div className="text-center">
            <div className="font-display text-4xl">{String(v).padStart(2, "0")}</div>
            <div className="text-[11px] text-muted-foreground">{l}</div>
          </div>
          {i < 3 && <span className="font-display text-4xl text-primary">:</span>}
        </div>
      ))}
    </div>
  );
}
