import * as P from 'pureimage';
import { parse } from 'opentype.js';
import { Readable, Writable } from 'node:stream';
import { Image } from 'imagescript';
import { getRequest } from '@tanstack/react-start/server';
import fontAsset from '@/assets/profile-font.ttf.asset.json';
import unicodeFont from '@/assets/profile-unicode.ttf.asset.json';
import { defaultAvatarUrl } from './default-avatars';
import { raceImageName, type RaceResultPlayer } from './race-result';

async function bitmap(url: string) {
  const response = await fetch(new URL(url, getRequest().url), { signal: AbortSignal.timeout(8000) });
  if (!response.ok) return null;
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length > 5 * 1024 * 1024) return null;
  const stream = Readable.from([bytes]);
  if (bytes[0] === 137) return P.decodePNGFromStream(stream);
  if (bytes[0] === 255) return P.decodeJPEGFromStream(stream);
  const decoded = await Image.decode(bytes, { maxPixels: 4_000_000 });
  const image = P.make(decoded.width, decoded.height);
  image.data.set(decoded.bitmap);
  return image;
}

function crown(ctx: ReturnType<ReturnType<typeof P.make>['getContext']>, x: number, y: number, size: number) {
  ctx.fillStyle = '#f5d329';
  ctx.beginPath();
  ctx.moveTo(x - size * 0.55, y + size * 0.65);
  ctx.lineTo(x - size * 0.65, y);
  ctx.lineTo(x - size * 0.25, y + size * 0.32);
  ctx.lineTo(x, y - size * 0.15);
  ctx.lineTo(x + size * 0.25, y + size * 0.32);
  ctx.lineTo(x + size * 0.65, y);
  ctx.lineTo(x + size * 0.55, y + size * 0.65);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(x - size * 0.55, y + size * 0.72, size * 1.1, size * 0.16);
}

/** CPU-only Telegram result card: immutable players, winner crown and loser labels. */
export async function renderRaceResultImage({ winnerId, players }: { winnerId: string; players: RaceResultPlayer[] }) {
  const display = P.registerFont('', 'EXRaceDisplay');
  display.font = parse(await (await fetch(new URL(fontAsset.url, getRequest().url))).arrayBuffer());
  display.font.getKerningValue = () => 0;
  display.loaded = true;
  const names = P.registerFont('', 'EXRaceNames');
  names.font = parse(await (await fetch(new URL(unicodeFont.url, getRequest().url))).arrayBuffer());
  names.font.getKerningValue = () => 0;
  names.loaded = true;

  const storagePaths = players.map(player => player.avatar).filter((path): path is string => !!path && /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(webp|gif|png|jpe?g)$/i.test(path));
  const signed = new Map<string, string>();
  if (storagePaths.length) {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data } = await supabaseAdmin.storage.from('avatars').createSignedUrls([...new Set(storagePaths)], 3600);
    for (const item of data ?? []) if (item.path && item.signedUrl) signed.set(item.path, item.signedUrl);
  }
  const urls = players.map(player => player.avatar ? defaultAvatarUrl(player.avatar) ?? signed.get(player.avatar) ?? null : null);
  const photos = await Promise.all(urls.map(url => url ? bitmap(url).catch(() => null) : null));
  const ordered = players.map((player, index) => ({ player, photo: photos[index] })).sort((a, b) => Number(b.player.user_id === winnerId) - Number(a.player.user_id === winnerId));

  const image = P.make(1200, 630);
  const ctx = image.getContext('2d');
  ctx.fillStyle = '#071522'; ctx.fillRect(0, 0, 1200, 630);
  ctx.fillStyle = '#102f49'; ctx.fillRect(24, 22, 1152, 82);
  ctx.fillStyle = '#8fd9ff'; ctx.fillRect(24, 22, 8, 82);
  ctx.fillStyle = '#f5f5ff'; ctx.font = '36px EXRaceDisplay'; ctx.fillText('EX VERSUS DEMO', 52, 72);
  ctx.fillStyle = '#8fd9ff'; ctx.font = '18px EXRaceNames'; ctx.fillText('REZULTATUL CURSEI', 54, 96);
  ctx.fillStyle = '#f5d329'; ctx.font = '24px EXRaceDisplay'; ctx.fillText('exgame.app', 1000, 72);

  const twoRows = ordered.length > 3;
  const columns = twoRows ? 3 : Math.max(1, ordered.length);
  const gap = 20;
  const margin = 42;
  const cardWidth = (1200 - margin * 2 - gap * (columns - 1)) / columns;
  const cardHeight = twoRows ? 208 : 405;
  const avatarSize = twoRows ? 92 : 172;
  for (let index = 0; index < ordered.length; index++) {
    const entry = ordered[index];
    if (!entry) continue;
    const { player, photo } = entry;
    const winner = player.user_id === winnerId;
    const col = index % columns;
    const row = Math.floor(index / columns);
    const x = margin + col * (cardWidth + gap);
    const y = (twoRows ? 137 : 150) + row * (cardHeight + 18);
    ctx.fillStyle = winner ? '#f5d329' : '#37627d'; ctx.fillRect(x, y, cardWidth, cardHeight);
    ctx.fillStyle = winner ? '#18324a' : '#101f2d'; ctx.fillRect(x + 3, y + 3, cardWidth - 6, cardHeight - 6);
    if (winner) crown(ctx, x + cardWidth / 2, y - 34, twoRows ? 34 : 44);

    const avatarX = x + (cardWidth - avatarSize) / 2;
    const avatarY = y + (twoRows ? 22 : 64);
    ctx.fillStyle = winner ? '#f5d329' : '#8fd9ff'; ctx.fillRect(avatarX - 3, avatarY - 3, avatarSize + 6, avatarSize + 6);
    ctx.fillStyle = '#202b38'; ctx.fillRect(avatarX, avatarY, avatarSize, avatarSize);
    if (photo) ctx.drawImage(photo, 0, 0, photo.width, photo.height, avatarX, avatarY, avatarSize, avatarSize);
    else {
      ctx.fillStyle = '#f5f5ff'; ctx.font = `${twoRows ? 34 : 58}px EXRaceNames`;
      const initials = raceImageName(player.nickname).slice(0, 2).toUpperCase() || 'EX';
      ctx.fillText(initials, avatarX + Math.max(8, (avatarSize - ctx.measureText(initials).width) / 2), avatarY + avatarSize * 0.62);
    }

    const cleanName = raceImageName(player.nickname) || 'Jucător';
    let nameSize = twoRows ? 21 : 30;
    ctx.font = `${nameSize}px EXRaceNames`;
    while (ctx.measureText(cleanName).width > cardWidth - 20 && nameSize > 14) { nameSize -= 1; ctx.font = `${nameSize}px EXRaceNames`; }
    ctx.fillStyle = '#f5f5ff';
    ctx.fillText(cleanName, x + Math.max(10, (cardWidth - ctx.measureText(cleanName).width) / 2), avatarY + avatarSize + (twoRows ? 32 : 50));
    ctx.fillStyle = winner ? '#f5d329' : '#b7cad7'; ctx.font = `${twoRows ? 17 : 23}px EXRaceNames`;
    const result = winner ? 'CÂȘTIGĂTOR' : 'A PIERDUT';
    ctx.fillText(result, x + Math.max(10, (cardWidth - ctx.measureText(result).width) / 2), y + cardHeight - (twoRows ? 14 : 24));
  }
  ctx.fillStyle = '#8fd9ff'; ctx.font = '17px EXRaceNames'; ctx.fillText('EX GAMING · DEMO GRATUIT · FĂRĂ PREMII', 42, 610);

  const chunks: Uint8Array[] = [];
  const output = new Writable({ write(chunk, _encoding, callback) { chunks.push(new Uint8Array(chunk)); callback(); } });
  await P.encodeJPEGToStream(image, output, 88);
  const result = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.length, 0));
  let offset = 0;
  for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.length; }
  return result;
}
