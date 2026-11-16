import { useEffect, useRef, useState } from "react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import artwork from "@/assets/social-entry.png.asset.json";
export function SocialEntry() {
  const { userId } = useAuth();
  const { lang } = useI18n();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const go = useNavigate();
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);
  const gesture = useRef<{ x: number; y: number; ox: number; oy: number; moved: boolean } | null>(
    null,
  );
  useEffect(() => {
    try {
      const p = JSON.parse(localStorage.getItem("ex-social-entry") ?? "null");
      if (p && Number.isFinite(p.x) && Number.isFinite(p.y))
        setPosition({
          x: Math.max(0, Math.min(innerWidth - 64, p.x)),
          y: Math.max(0, Math.min(innerHeight - 150, p.y)),
        });
    } catch {}
    const resize = () =>
      setPosition((p) =>
        p
          ? {
              x: Math.max(0, Math.min(innerWidth - 64, p.x)),
              y: Math.max(0, Math.min(innerHeight - 100, p.y)),
            }
          : p,
      );
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  if (
    !userId ||
    path.startsWith("/admin") ||
    path === "/auth" ||
    path.startsWith("/stiri") ||
    path.startsWith("/gaming/") ||
    path.startsWith("/mesaje") ||
    path.startsWith("/kwroom")
  )
    return null;
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={lang === "ru" ? "Новости" : "Știri"}
      className="social-floating"
      style={
        position ? { left: position.x, top: position.y, right: "auto", bottom: "auto" } : undefined
      }
      onPointerDown={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        gesture.current = { x: e.clientX, y: e.clientY, ox: r.x, oy: r.y, moved: false };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const g = gesture.current;
        if (!g) return;
        const dx = e.clientX - g.x,
          dy = e.clientY - g.y;
        if (Math.abs(dx) + Math.abs(dy) > 8) g.moved = true;
        if (g.moved)
          setPosition({
            x: Math.max(0, Math.min(innerWidth - 64, g.ox + dx)),
            y: Math.max(0, Math.min(innerHeight - 100, g.oy + dy)),
          });
      }}
      onPointerUp={() => {
        if (gesture.current?.moved && position) {
          try {
            localStorage.setItem("ex-social-entry", JSON.stringify(position));
          } catch {}
        } else go({ to: "/stiri" });
        gesture.current = null;
      }}
      onPointerCancel={() => {
        gesture.current = null;
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") go({ to: "/stiri" });
      }}
    >
      <img src={artwork.url} alt="" draggable={false} />
    </Button>
  );
}
