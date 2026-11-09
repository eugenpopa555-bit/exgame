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

type Bitmap = ReturnType<typeof P.make>;
type Context = ReturnType<Bitmap['getContext']>;

function crown(ctx: Context, x: number, y: number, size: number) {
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

function drawCover(ctx: Context, photo: Bitmap, x: number, y: number, width: number, height: number) {
  const scale = Math.max(width / photo.width, height / photo.height);
  const sourceWidth = width / scale;
  const sourceHeight = height / scale;
  ctx.drawImage(photo, (photo.width - sourceWidth) / 2, (photo.height - sourceHeight) / 2, sourceWidth, sourceHeight, x, y, width, height);
}

function centered(ctx: Context, text: string, x: number, width: number, y: number) {
  ctx.fillText(text, x + Math.max(8, (width - ctx.measureText(text).width) / 2), y);
}

/** CPU-only Telegram result card: real finish capture, winner crown and every opponent. */
export async function renderRaceResultImage({ winnerId, players, finishImagePath }: { winnerId: string; players: RaceResultPlayer[]; finishImagePath?: string | null }) {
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
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  if (storagePaths.length) {
    const { data } = await supabaseAdmin.storage.from('avatars').createSignedUrls([...new Set(storagePaths)], 3600);
    for (const item of data ?? []) if (item.path && item.signedUrl) signed.set(item.path, item.signedUrl);
  }
  const urls = players.map(player => player.avatar ? defaultAvatarUrl(player.avatar) ?? signed.get(player.avatar) ?? null : null);
  let finishUrl: string | null = null;
  if (finishImagePath && /^[0-9a-f-]{36}\/[0-9]+\/[0-9a-f-]{36}\.jpg$/i.test(finishImagePath)) {
    const { data } = await supabaseAdmin.storage.from('race-results').createSignedUrl(finishImagePath, 3600);
    finishUrl = data?.signedUrl ?? null;
  }
  const [photos, finishPhoto] = await Promise.all([
    Promise.all(urls.map(url => url ? bitmap(url).catch(() => null) : null)),
    finishUrl ? bitmap(finishUrl).catch(() => null) : null,
  ]);
  const ordered = players.map((player, index) => ({ player, photo: photos[index] })).sort((a, b) => Number(b.player.user_id === winnerId) - Number(a.player.user_id === winnerId));
  const winner = ordered.find(entry => entry.player.user_id === winnerId) ?? ordered[0];

  const image = P.make(1200, 630);
  const ctx = image.getContext('2d');
  ctx.fillStyle = '#071522'; ctx.fillRect(0, 0, 1200, 630);
  ctx.fillStyle = '#102f49'; ctx.fillRect(24, 22, 1152, 82);
  ctx.fillStyle = '#8fd9ff'; ctx.fillRect(24, 22, 8, 82);
  ctx.fillStyle = '#f5f5ff'; ctx.font = '36px EXRaceDisplay'; ctx.fillText('EX VERSUS DEMO', 52, 66);
  ctx.fillStyle = '#8fd9ff'; ctx.font = '18px EXRaceNames'; ctx.fillText('FOTO FINIȘ · REZULTATUL CURSEI', 54, 94);
  ctx.fillStyle = '#f5d329'; ctx.font = '24px EXRaceDisplay'; ctx.fillText('exgame.app', 1000, 72);

  // Framed winner photograph on the left; the avatar is a safe fallback while an upload is unavailable.
  ctx.fillStyle = '#f5d329'; ctx.fillRect(30, 134, 500, 422);
  ctx.fillStyle = '#18324a'; ctx.fillRect(36, 140, 488, 410);
  ctx.fillStyle = '#0b1b2a'; ctx.fillRect(40, 144, 480, 320);
  if (finishPhoto) drawCover(ctx, finishPhoto, 40, 144, 480, 320);
  else if (winner?.photo) drawCover(ctx, winner.photo, 170, 164, 220, 220);
  else {
    ctx.fillStyle = '#8fd9ff'; ctx.font = '82px EXRaceDisplay'; centered(ctx, 'EX', 40, 480, 330);
  }
  crown(ctx, 280, 121, 38);
  ctx.fillStyle = '#f5d329'; ctx.font = '21px EXRaceDisplay'; centered(ctx, 'CÂȘTIGĂTOR', 40, 480, 501);
  const winnerName = raceImageName(winner?.player.nickname ?? '') || 'Jucător';
  let winnerSize = 30;
  ctx.font = `${winnerSize}px EXRaceNames`;
  while (ctx.measureText(winnerName).width > 456 && winnerSize > 18) { winnerSize -= 1; ctx.font = `${winnerSize}px EXRaceNames`; }
  ctx.fillStyle = '#f5f5ff'; centered(ctx, winnerName, 40, 480, 537);

  const listX = 558;
  const listWidth = 610;
  ctx.fillStyle = '#8fd9ff'; ctx.font = '20px EXRaceDisplay'; ctx.fillText(`VERSUS · ${ordered.length} PILOȚI`, listX, 139);
  const columns = ordered.length > 3 ? 2 : 1;
  const rows = Math.max(1, Math.ceil(ordered.length / columns));
  const gap = 10;
  const cardWidth = (listWidth - gap * (columns - 1)) / columns;
  const cardHeight = (397 - gap * (rows - 1)) / rows;
  for (let index = 0; index < ordered.length; index++) {
    const entry = ordered[index];
    if (!entry) continue;
    const { player, photo } = entry;
    const isWinner = player.user_id === winnerId;
    const col = index % columns;
    const row = Math.floor(index / columns);
    const x = listX + col * (cardWidth + gap);
    const y = 159 + row * (cardHeight + gap);
    ctx.fillStyle = isWinner ? '#f5d329' : '#37627d'; ctx.fillRect(x, y, cardWidth, cardHeight);
    ctx.fillStyle = isWinner ? '#18324a' : '#101f2d'; ctx.fillRect(x + 3, y + 3, cardWidth - 6, cardHeight - 6);
    const avatarSize = Math.min(82, cardHeight - 34);
    const avatarX = x + 14;
    const avatarY = y + (cardHeight - avatarSize) / 2;
    ctx.fillStyle = isWinner ? '#f5d329' : '#8fd9ff'; ctx.fillRect(avatarX - 2, avatarY - 2, avatarSize + 4, avatarSize + 4);
    ctx.fillStyle = '#202b38'; ctx.fillRect(avatarX, avatarY, avatarSize, avatarSize);
    if (photo) drawCover(ctx, photo, avatarX, avatarY, avatarSize, avatarSize);
    else {
      ctx.fillStyle = '#f5f5ff'; ctx.font = '28px EXRaceNames';
      centered(ctx, (raceImageName(player.nickname).slice(0, 2) || 'EX').toUpperCase(), avatarX, avatarSize, avatarY + avatarSize * 0.65);
    }
    if (isWinner) crown(ctx, x + cardWidth - 27, y + 15, 22);
    const textX = avatarX + avatarSize + 15;
    const textWidth = cardWidth - (textX - x) - 14;
    const cleanName = raceImageName(player.nickname) || 'Jucător';
    let nameSize = columns === 1 ? 24 : 19;
    ctx.font = `${nameSize}px EXRaceNames`;
    while (ctx.measureText(cleanName).width > textWidth && nameSize > 13) { nameSize -= 1; ctx.font = `${nameSize}px EXRaceNames`; }
    ctx.fillStyle = '#f5f5ff'; ctx.fillText(cleanName, textX, y + cardHeight * 0.43);
    ctx.fillStyle = isWinner ? '#f5d329' : '#b7cad7'; ctx.font = `${columns === 1 ? 18 : 14}px EXRaceNames`;
    ctx.fillText(isWinner ? 'CÂȘTIGĂTOR' : 'A PIERDUT', textX, y + cardHeight * 0.72);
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
