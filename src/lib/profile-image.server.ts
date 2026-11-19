import * as P from "pureimage";
import { parse } from "opentype.js";
import { Readable, Writable } from "node:stream";
import fontAsset from "@/assets/profile-font.ttf.asset.json";
import { catalogBannerUrl } from "./banner-catalog";
import type { readSharedProfile } from "./shared-profile.server";
import { getRequest } from "@tanstack/react-start/server";
import unicodeFont from "@/assets/profile-unicode.ttf.asset.json";
import { Image } from "imagescript";

type Profile = NonNullable<Awaited<ReturnType<typeof readSharedProfile>>>;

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

/** CPU-only rendering: no native binaries, subprocesses, WASM compilation or filesystem reads. */
export async function renderProfileImage(p: Profile, prize?: { diamonds: number; game: string }) {
  const font = P.registerFont("", "EXProfile");
  font.font = parse(await (await fetch(new URL(fontAsset.url, getRequest().url))).arrayBuffer());
  // Legacy PureImage's OpenType parser does not support variable-font GPOS kerning.
  font.font.getKerningValue = () => 0;
  font.loaded = true;
  const namesFont = P.registerFont("", "EXNames");
  namesFont.font = parse(await (await fetch(new URL(unicodeFont.url, getRequest().url))).arrayBuffer());
  namesFont.font.getKerningValue = () => 0;
  namesFont.loaded = true;
  const image = P.make(1200, 630);
  const ctx = image.getContext("2d");
  // This image palette mirrors the global Free Fire identity tokens.
  const theme = { background: "#080815", dark: "#191923", gold: "#f5d329", ink: "#202024", paper: "#f5f5f2", text: "#f5f5ff" };
  ctx.fillStyle = theme.background; ctx.fillRect(0, 0, 1200, 630);
  ctx.fillStyle = theme.gold; ctx.fillRect(35, 80, 1130, 485);
  ctx.fillStyle = theme.dark; ctx.fillRect(41, 86, 1118, 65);
  ctx.fillStyle = theme.text; ctx.font = "30px EXProfile"; ctx.fillText("FREE FIRE", 60, 129);
  ctx.font = "30px EXNames"; ctx.fillText((p.clanName ?? "EX GAMING").replace(/[\u3164\u2800]/g, " ").slice(0, 35), 430, 129);
  ctx.fillStyle = theme.paper; ctx.fillRect(300, 157, 859, 326);
  const bannerUrl = catalogBannerUrl(p.banner);
  const [avatar, banner] = await Promise.all([
    p.avatarUrl ? bitmap(p.avatarUrl).catch(() => null) : null,
    bannerUrl ? bitmap(bannerUrl).catch(() => null) : null,
  ]);
  if (banner) {
    ctx.drawImage(banner, 0, 0, banner.width, banner.height, 300, 157, 859, 326);
    ctx.fillStyle = "#00000099"; ctx.fillRect(300, 157, 859, 326);
  }
  ctx.fillStyle = theme.paper; ctx.fillRect(63, 184, 213, 213);
  if (avatar) ctx.drawImage(avatar, 0, 0, avatar.width, avatar.height, 69, 190, 201, 201);
  else { ctx.fillStyle = theme.ink; ctx.font = "68px EXProfile"; ctx.fillText("EX", 119, 315); }
  ctx.fillStyle = theme.ink; ctx.font = "38px EXProfile"; ctx.fillText(`Lv. ${p.level ?? "—"}`, 83, 452);
  ctx.fillStyle = banner ? theme.text : theme.ink;
  const name = (p.nickname ?? "Free Fire").replace(/[\u3164\u2800]/g, " ");
  let fontSize = 46;
  ctx.font = `${fontSize}px EXNames`;
  while (ctx.measureText(name).width > 790 && fontSize > 18) { fontSize -= 2; ctx.font = `${fontSize}px EXNames`; }
  if (!prize) {
    ctx.fillText(name, 328, 229);
    ctx.font = "29px EXProfile"; ctx.fillText(p.region ?? "—", 328, 287);
  }
  ctx.font = "27px EXProfile"; ctx.fillText("EX GAMING", 328, 442);
  ctx.font = "31px EXProfile"; ctx.fillText("LIKE", 755, 388);
  ctx.font = "53px EXProfile"; ctx.fillText(p.likes === null ? "—" : p.likes.toLocaleString("en-US"), 755, 449);
  ctx.fillStyle = theme.dark; ctx.fillRect(41, 489, 1118, 70);
  ctx.fillStyle = theme.text; ctx.font = "32px EXProfile"; ctx.fillText(`UID: ${p.uid}`, 665, 536);
  ctx.fillStyle = theme.gold; ctx.font = "31px EXProfile"; ctx.fillText("EX GAMING · exgame.app", 40, 48);
  ctx.fillStyle = theme.text; ctx.font = "25px EXProfile";
  if (prize) {
    ctx.fillStyle = theme.dark; ctx.fillRect(300, 157, 859, 70);
    ctx.fillStyle = theme.gold; ctx.font = "44px EXProfile"; ctx.fillText(`CASTIGATOR: ${prize.diamonds} DIAMANTE`, 320, 210);
    ctx.fillStyle = banner ? theme.text : theme.ink; ctx.font = "40px EXNames"; ctx.fillText(name.slice(0, 30), 328, 285);
    ctx.fillStyle = theme.gold; ctx.font = "28px EXProfile"; ctx.fillText(prize.game, 41, 607);
  } else ctx.fillText("Te invit în EX GAMING!", 41, 607);
  const chunks: Uint8Array[] = [];
  const output = new Writable({ write(chunk, _encoding, callback) { chunks.push(new Uint8Array(chunk)); callback(); } });
  await P.encodeJPEGToStream(image, output, 85);
  const result = new Uint8Array(chunks.reduce((sum, c) => sum + c.length, 0));
  let offset = 0;
  for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.length; }
  return result;
}