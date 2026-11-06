import femalePortrait from "@/assets/player-female.png.asset.json";
import malePortrait from "@/assets/player-male.png.asset.json";

export type AvatarChoice = "female" | "male";

export function defaultAvatarPath(choice: unknown): string | null {
  return choice === "female" || choice === "male" ? `default-avatar:${choice}` : null;
}

/** Only these two app-owned portraits bypass private photo signing. */
export function defaultAvatarUrl(path: string | null | undefined): string | null {
  if (path === "default-avatar:female") return femalePortrait.url;
  if (path === "default-avatar:male") return malePortrait.url;
  return null;
}