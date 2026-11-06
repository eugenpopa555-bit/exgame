import { supabase } from "@/integrations/supabase/client";
import { catalogAvatarUrl } from "./avatar-catalog";
import { defaultAvatarUrl } from "./default-avatars";
import { catalogBannerUrl } from "./banner-catalog";

export async function equipBanner(userId: string, path: string | null): Promise<void> {
  if (!userId || (path !== null && !catalogBannerUrl(path))) throw new Error("invalid_banner");
  const { data, error } = await supabase.from("profiles").update({ banner_path: path }).eq("id", userId).select("banner_path").single();
  if (error || (data?.banner_path ?? null) !== path) throw new Error("banner_not_saved");
}

export async function equipAvatar(userId: string, path: string): Promise<void> {
  if (!userId || !(catalogAvatarUrl(path) || defaultAvatarUrl(path))) throw new Error("invalid_avatar");
  const { data, error } = await supabase.from("profiles").update({ avatar_url: path }).eq("id", userId).select("avatar_url").single();
  if (error || data?.avatar_url !== path) throw new Error("avatar_not_saved");
}