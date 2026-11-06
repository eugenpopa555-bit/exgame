import { supabase } from "@/integrations/supabase/client";
import { catalogAvatarUrl } from "./avatar-catalog";
import { defaultAvatarUrl } from "./default-avatars";

export async function equipAvatar(userId: string, path: string): Promise<void> {
  if (!userId || !(catalogAvatarUrl(path) || defaultAvatarUrl(path))) throw new Error("invalid_avatar");
  const { data, error } = await supabase.from("profiles").update({ avatar_url: path }).eq("id", userId).select("avatar_url").single();
  if (error || data?.avatar_url !== path) throw new Error("avatar_not_saved");
}