import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { forgetCommunityKey, probeCommunityKey } from "./ff.server";
import { FF_KEY_LIMIT, normalizeFfKey, normalizeFfKeyLabel } from "./ff-keys";

// Key values never leave the server: these functions return labels, dates and pass/fail only.

async function admin() {
  return (await import("@/integrations/supabase/client.server")).supabaseAdmin;
}

async function requireAdmin(ctx: { supabase: any; userId: string }) {
  const { data } = await ctx.supabase.rpc("has_role", { _user_id: ctx.userId, _role: "superadmin" });
  if (!data) throw new Error("forbidden");
}

async function audit(adminId: string, action: string, target: string | null) {
  const db = await admin();
  await db.from("audit_logs").insert({ admin_id: adminId, action, target, details: {} });
}

const id = (v: unknown) => String(v ?? "").trim().slice(0, 40);

export const adminListFfKeys = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireAdmin(context);
    const db = await admin();
    const { data, error } = await db.from("ff_api_keys").select("id, label, activated_at, created_at").order("activated_at", { ascending: false });
    if (error) throw new Error("read_failed");
    return {
      keys: (data ?? []).map((k, i) => ({ id: k.id, label: k.label, createdAt: k.created_at, inUse: i === 0 })),
      secretSet: !!process.env["FF_COMMUNITY_API_KEY"],
    };
  });

export const adminAddFfKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { label: string; key: string }) => ({ label: normalizeFfKeyLabel(d.label), key: normalizeFfKey(d.key) }))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    if (!data.key) return { ok: false as const, error: "invalid" as const };
    const db = await admin();
    const { count, error: countError } = await db.from("ff_api_keys").select("id", { count: "exact", head: true });
    if (countError) throw new Error("read_failed");
    if ((count ?? 0) >= FF_KEY_LIMIT) return { ok: false as const, error: "limit" as const };
    const { data: same, error: sameError } = await db.from("ff_api_keys").select("id").eq("key_value", data.key).limit(1);
    if (sameError) throw new Error("read_failed");
    if (same?.length) return { ok: false as const, error: "duplicate" as const };
    const label = data.label || "Free Fire";
    const { error } = await db.from("ff_api_keys").insert({ label, key_value: data.key, created_by: context.userId });
    if (error) throw new Error("save_failed");
    forgetCommunityKey();
    await audit(context.userId, "ff_key_add", label);
    return { ok: true as const };
  });

export const adminUseFfKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { id: string }) => ({ id: id(d.id) }))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const db = await admin();
    const { data: row, error } = await db.from("ff_api_keys").update({ activated_at: new Date().toISOString() }).eq("id", data.id).select("label").maybeSingle();
    if (error) throw new Error("save_failed");
    if (!row) return { ok: false as const };
    forgetCommunityKey();
    await audit(context.userId, "ff_key_use", row.label);
    return { ok: true as const };
  });

export const adminDeleteFfKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { id: string }) => ({ id: id(d.id) }))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const db = await admin();
    const { data: row, error } = await db.from("ff_api_keys").delete().eq("id", data.id).select("label").maybeSingle();
    if (error) throw new Error("save_failed");
    if (!row) return { ok: false as const };
    forgetCommunityKey();
    await audit(context.userId, "ff_key_delete", row.label);
    return { ok: true as const };
  });

/** Tests a saved key (or the project secret when id is empty) on the admin's own Free Fire account. */
export const adminTestFfKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { id: string }) => ({ id: id(d.id) }))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const db = await admin();
    let key: string | null = process.env["FF_COMMUNITY_API_KEY"] ?? null;
    if (data.id) {
      const { data: row, error } = await db.from("ff_api_keys").select("key_value").eq("id", data.id).maybeSingle();
      if (error) throw new Error("read_failed");
      key = row?.key_value ?? null;
    }
    if (!key) return { ok: false as const, error: "missing" as const };
    const { data: me, error: meError } = await db.from("profiles").select("ff_region, ff_uid").eq("id", context.userId).maybeSingle();
    if (meError) throw new Error("read_failed");
    if (!me?.ff_region || !me.ff_uid) return { ok: false as const, error: "no_account" as const };
    const result = await probeCommunityKey(key, me.ff_region, me.ff_uid);
    return { ok: true as const, ...result };
  });
