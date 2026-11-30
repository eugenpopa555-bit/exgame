import { checkedRead } from './checked-read';
import { defaultAvatarUrl } from './default-avatars';
import { catalogBannerUrl } from './banner-catalog';
import type { ScanPlayer, ScanResult } from './account-scan';

const clanOf = (data: unknown) => {
  const name = (data as { name?: unknown } | null)?.name;
  return typeof name === 'string' && name.trim() ? name : null;
};

/**
 * Signed-out account check for recovery. Returns only the public game identity;
 * other players appear without their ID and never with a private photo.
 */
export async function scanForAccount(uid: string): Promise<ScanResult> {
  const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
  const [own, others] = await Promise.all([
    checkedRead(db.from('profiles').select('ff_uid, ff_nickname, ff_level, ff_clan_data, avatar_url, banner_path, banned').eq('ff_uid', uid).maybeSingle()),
    checkedRead(db.from('profiles').select('ff_uid, ff_nickname, ff_level, ff_clan_data, avatar_url').eq('banned', false).not('ff_nickname', 'is', null).order('created_at', { ascending: false }).limit(60)),
  ]);
  const pool: ScanPlayer[] = (others ?? []).filter((p) => p.ff_uid !== uid && p.ff_nickname).map((p) => ({
    nickname: p.ff_nickname as string, level: p.ff_level, clanName: clanOf(p.ff_clan_data), avatarUrl: defaultAvatarUrl(p.avatar_url),
  }));
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j]!, pool[i]!];
  }
  const players = pool.slice(0, 10);
  if (!own || own.banned || !own.ff_uid) return { account: null, players };
  let avatarUrl = defaultAvatarUrl(own.avatar_url);
  if (!avatarUrl && own.avatar_url && /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(webp|gif|png|jpe?g)$/i.test(own.avatar_url)) {
    const signed = await db.storage.from('avatars').createSignedUrl(own.avatar_url, 900);
    avatarUrl = signed.data?.signedUrl ?? null;
  }
  return {
    players,
    account: {
      uid: own.ff_uid, nickname: own.ff_nickname ?? `ID ${own.ff_uid}`, level: own.ff_level,
      clanName: clanOf(own.ff_clan_data), avatarUrl, bannerUrl: catalogBannerUrl(own.banner_path),
    },
  };
}
