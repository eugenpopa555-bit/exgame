import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// SHA-256 of the admin access code; the plain code never ships to the browser.
const CODE_HASH = "948103301b8dacdae53f6c611de57443fa43a4fb973c1faac325552273734492";

async function sha256(s: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Code unlocks the admin page only for accounts that already hold the superadmin role. */
export const verifyAdminCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { code: string }) => ({ code: String(d.code ?? "").replace(/\D/g, "").slice(0, 12) }))
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "superadmin" });
    if (!isAdmin) return { ok: false as const, error: "not_admin" };
    if ((await sha256(data.code)) !== CODE_HASH) return { ok: false as const, error: "wrong_code" };
    return { ok: true as const };
  });
