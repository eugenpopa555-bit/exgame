export const PROFILE_ORIGIN = "https://exgame.app";

export function profileShareUrl(uid: string) {
  if (!/^\d{5,15}$/.test(uid)) throw new Error("invalid_uid");
  return `${PROFILE_ORIGIN}/player/${uid}`;
}

export function profileShareData(uid: string, nickname: string | null, ru = false) {
  const url = profileShareUrl(uid);
  const name = nickname?.trim() || "Free Fire";
  return {
    title: `${name} · EX GAMING`,
    text: ru ? `${name} · Free Fire ID: ${uid}\nПриглашаю тебя в EX GAMING на exgame.app!` : `${name} · ID Free Fire: ${uid}\nTe invit în EX GAMING pe exgame.app!`,
    url,
  };
}