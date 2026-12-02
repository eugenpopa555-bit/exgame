/** Draws and records the short "win" clip a player can publish after a wallet withdrawal. Display only: it never decides amounts. */
export type WinLang = 'ro' | 'ru';
export type WinVideoInput = { nickname: string; uid: string | null; amount: number; lang: WinLang };
export const WIN_VIDEO_SECONDS = 7;
export const WIN_VIDEO_WIDTH = 720;
export const WIN_VIDEO_HEIGHT = 1280;
const SPIN_END = 3.6;
const REVEAL = 4.1;

/** Texts follow the winner's own language, not the viewer's. */
export function winTexts(lang: WinLang) {
  return lang === 'ru'
    ? { game: 'КОЛЕСО УДАЧИ', won: 'ВЫИГРЫШ В EX GAMING', cheer: 'Поздравляем!', diamonds: 'алмазов' }
    : { game: 'ROATA NOROCULUI', won: 'CÂȘTIG LA EX GAMING', cheer: 'Felicitări!', diamonds: 'diamante' };
}
export function winCaption(nickname: string, amount: number, lang: WinLang) {
  const name = nickname.trim() || 'EX GAMING';
  return lang === 'ru' ? `🏆 ${name} · выигрыш ${amount} 💎 в EX GAMING!` : `🏆 ${name} · câștig de ${amount} 💎 la EX GAMING!`;
}

/** Posts accept only plain mp4/webm types; mp4 first so iPhones can play it. */
export function winVideoType(supports: (type: string) => boolean): { recorder: string; mime: 'video/mp4' | 'video/webm'; ext: 'mp4' | 'webm' } | null {
  const options = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  const recorder = options.find(type => supports(type));
  if (!recorder) return null;
  return recorder.startsWith('video/mp4') ? { recorder, mime: 'video/mp4', ext: 'mp4' } : { recorder, mime: 'video/webm', ext: 'webm' };
}
export function canRecordWinVideo() {
  return typeof MediaRecorder !== 'undefined' && typeof HTMLCanvasElement !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype
    && winVideoType(type => MediaRecorder.isTypeSupported(type)) !== null;
}

const clamp = (n: number) => Math.max(0, Math.min(1, n));
const easeOut = (n: number) => 1 - Math.pow(1 - clamp(n), 3);
const DISPLAY = '"Russo One", system-ui, sans-serif';
const TEXT = '"Exo 2", system-ui, sans-serif';
const GOLD = '#f6c544', VIOLET = '#8b5cf6', BLUE = '#38bdf8', WHITE = '#f5f7ff';
const SECTORS = 8;
const SECTOR_LABELS = [110, 572, 1166, 2398];

function gem(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color = BLUE) {
  ctx.save(); ctx.translate(x, y);
  ctx.beginPath(); ctx.moveTo(-size, -size * .25); ctx.lineTo(-size * .55, -size * .8); ctx.lineTo(size * .55, -size * .8); ctx.lineTo(size, -size * .25); ctx.lineTo(0, size); ctx.closePath();
  ctx.fillStyle = color; ctx.fill();
  ctx.beginPath(); ctx.moveTo(-size, -size * .25); ctx.lineTo(size, -size * .25); ctx.moveTo(-size * .55, -size * .8); ctx.lineTo(-size * .3, -size * .25); ctx.lineTo(0, size); ctx.lineTo(size * .3, -size * .25); ctx.lineTo(size * .55, -size * .8);
  ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = Math.max(1.5, size * .08); ctx.stroke();
  ctx.restore();
}
function fitText(ctx: CanvasRenderingContext2D, text: string, size: number, family: string, max: number) {
  let px = size;
  do { ctx.font = `${px}px ${family}`; px -= 2; } while (ctx.measureText(text).width > max && px > 18);
}

function background(ctx: CanvasRenderingContext2D, t: number) {
  const W = WIN_VIDEO_WIDTH, H = WIN_VIDEO_HEIGHT;
  const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#070b1a'); bg.addColorStop(1, '#150a30');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W / 2, 600, 40, W / 2, 600, 620); glow.addColorStop(0, 'rgba(139,92,246,.45)'); glow.addColorStop(1, 'rgba(139,92,246,0)');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 46; i++) {
    const x = (i * 157.3) % W, speed = 40 + (i * 37) % 70, y = ((i * 271.7) + t * speed) % (H + 40) - 20, r = 1.5 + (i % 4);
    ctx.globalAlpha = .25 + (i % 5) * .12; ctx.beginPath(); ctx.arc(x + Math.sin(t + i) * 12, y, r, 0, Math.PI * 2); ctx.fillStyle = WHITE; ctx.fill();
  }
  ctx.globalAlpha = 1;
}
function wheel(ctx: CanvasRenderingContext2D, t: number, amount: number) {
  const cx = WIN_VIDEO_WIDTH / 2, cy = 640, r = 285, step = Math.PI * 2 / SECTORS;
  // The winning sector (index 0) finishes centred under the pointer at the top.
  const angle = -Math.PI / 2 - step / 2 + (1 - easeOut(t / SPIN_END)) * Math.PI * 2 * 6;
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(angle);
  for (let i = 0; i < SECTORS; i++) {
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, r, i * step, (i + 1) * step); ctx.closePath();
    ctx.fillStyle = i === 0 ? GOLD : i % 2 ? '#1e3a8a' : '#4c1d95'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 3; ctx.stroke();
    ctx.save(); ctx.rotate(i * step + step / 2); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (i === 0) { ctx.fillStyle = '#1a1033'; fitText(ctx, String(amount), 50, DISPLAY, 120); ctx.fillText(String(amount), r * .58, 0); gem(ctx, r * .86, 0, 15, '#1d4ed8'); }
    else if (i % 2) { ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.font = `44px ${TEXT}`; ctx.fillText('❄', r * .64, 0); }
    else { ctx.fillStyle = WHITE; ctx.font = `38px ${DISPLAY}`; ctx.fillText(String(SECTOR_LABELS[(i / 2) % SECTOR_LABELS.length] ?? 110), r * .6, 0); }
    ctx.restore();
  }
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, r + 9, 0, Math.PI * 2); ctx.strokeStyle = '#dbeafe'; ctx.lineWidth = 18; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 42, 0, Math.PI * 2); ctx.fillStyle = '#dbeafe'; ctx.fill();
  ctx.beginPath(); ctx.moveTo(cx - 30, cy - r - 44); ctx.lineTo(cx + 30, cy - r - 44); ctx.lineTo(cx, cy - r + 34); ctx.closePath(); ctx.fillStyle = BLUE; ctx.fill(); ctx.strokeStyle = WHITE; ctx.lineWidth = 3; ctx.stroke();
}
function reveal(ctx: CanvasRenderingContext2D, t: number, input: WinVideoInput, avatar: CanvasImageSource | null) {
  const W = WIN_VIDEO_WIDTH, cx = W / 2, texts = winTexts(input.lang), p = easeOut((t - REVEAL) / .6), q = clamp((t - REVEAL - .3) / 1.2);
  for (let i = 0; i < 26; i++) {
    const a = i * 2.39996, d = (130 + (i * 53) % 330) * easeOut((t - REVEAL) / 1.4), y = 520 + Math.sin(a) * d + Math.max(0, t - REVEAL - 1) * 60;
    ctx.globalAlpha = .9 * p * (1 - .75 * clamp((t - REVEAL - .9) / .9)); gem(ctx, cx + Math.cos(a) * d * 1.05, y, 10 + (i % 4) * 4, i % 3 ? BLUE : GOLD);
  }
  ctx.globalAlpha = p;
  const r = 150 * (.6 + .4 * p), ay = 500;
  ctx.save(); ctx.beginPath(); ctx.arc(cx, ay, r, 0, Math.PI * 2); ctx.closePath(); ctx.clip();
  if (avatar) ctx.drawImage(avatar, cx - r, ay - r, r * 2, r * 2);
  else { ctx.fillStyle = '#241552'; ctx.fillRect(cx - r, ay - r, r * 2, r * 2); ctx.fillStyle = WHITE; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `${Math.round(r * .8)}px ${DISPLAY}`; ctx.fillText((input.nickname.trim()[0] ?? 'E').toUpperCase(), cx, ay + 6); }
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, ay, r + 6, 0, Math.PI * 2); ctx.strokeStyle = GOLD; ctx.lineWidth = 10; ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = WHITE; fitText(ctx, input.nickname.trim() || 'EX GAMING', 58, TEXT, W - 90); ctx.font = ctx.font.replace(/^/, '700 '); ctx.fillText(input.nickname.trim() || 'EX GAMING', cx, 720);
  if (input.uid) { ctx.fillStyle = 'rgba(245,247,255,.65)'; ctx.font = `30px ${TEXT}`; ctx.fillText(`ID ${input.uid}`, cx, 774); }
  ctx.fillStyle = BLUE; fitText(ctx, texts.won, 40, DISPLAY, W - 90); ctx.fillText(texts.won, cx, 860);
  const shown = String(Math.round(input.amount * easeOut(q)));
  ctx.font = `150px ${DISPLAY}`; const width = ctx.measureText(shown).width;
  ctx.shadowColor = 'rgba(246,197,68,.7)'; ctx.shadowBlur = 40; ctx.fillStyle = GOLD; ctx.fillText(shown, cx - 55, 990); ctx.shadowBlur = 0;
  gem(ctx, cx + width / 2 + 10, 985, 48);
  ctx.fillStyle = 'rgba(245,247,255,.8)'; ctx.font = `34px ${TEXT}`; ctx.fillText(texts.diamonds, cx, 1085);
  ctx.globalAlpha = clamp((t - REVEAL - 1.2) / .5); ctx.fillStyle = WHITE; ctx.font = `56px ${DISPLAY}`; ctx.fillText(texts.cheer, cx, 1170);
  ctx.globalAlpha = 1;
}

export function drawWinFrame(ctx: CanvasRenderingContext2D, t: number, input: WinVideoInput, avatar: CanvasImageSource | null) {
  const W = WIN_VIDEO_WIDTH, texts = winTexts(input.lang);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.shadowBlur = 0;
  background(ctx, t);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = WHITE; ctx.font = `74px ${DISPLAY}`; ctx.fillText('EX GAMING', W / 2, 130);
  ctx.fillStyle = VIOLET; ctx.fillRect(W / 2 - 150, 182, 300, 6);
  if (t < REVEAL) {
    ctx.globalAlpha = 1 - clamp((t - SPIN_END - .1) / (REVEAL - SPIN_END - .1));
    ctx.fillStyle = BLUE; ctx.font = `36px ${DISPLAY}`; ctx.fillText(texts.game, W / 2, 240);
    wheel(ctx, t, input.amount);
    ctx.globalAlpha = 1;
    const flash = 1 - Math.abs((t - SPIN_END - .25) / .25);
    if (flash > 0) { ctx.fillStyle = `rgba(255,255,255,${.85 * flash})`; ctx.fillRect(0, 0, W, WIN_VIDEO_HEIGHT); }
  } else reveal(ctx, t, input, avatar);
  ctx.fillStyle = 'rgba(245,247,255,.6)'; ctx.font = `30px ${TEXT}`; ctx.fillText('exgame.app', W / 2, WIN_VIDEO_HEIGHT - 50);
  ctx.restore();
}

/** Loads the player's own photo for drawing; any failure falls back to the initial. */
export async function loadWinAvatar(url: string | null): Promise<ImageBitmap | null> {
  if (!url) return null;
  try { const response = await fetch(url); if (!response.ok) return null; return await createImageBitmap(await response.blob()); } catch { return null; }
}

/** Web fonts arrive per alphabet, so ask for the exact letters the clip draws (Cyrillic included). */
export async function loadWinFonts(input: WinVideoInput) {
  const texts = winTexts(input.lang), letters = `EX GAMING ${texts.game} ${texts.won} ${texts.cheer} ${texts.diamonds} ${input.nickname} ID 0123456789 exgame.app`;
  try { await Promise.all([document.fonts.load('64px "Russo One"', letters), document.fonts.load('48px "Exo 2"', letters), document.fonts.load('700 48px "Exo 2"', letters)]); } catch { /* system fonts are fine */ }
}

/** Plays the animation once on the canvas while recording it; resolves with a file ready for the normal post upload. */
export async function recordWinVideo(canvas: HTMLCanvasElement, input: WinVideoInput, avatar: CanvasImageSource | null, onProgress: (percent: number) => void): Promise<File> {
  const type = winVideoType(value => MediaRecorder.isTypeSupported(value));
  const ctx = canvas.getContext('2d');
  if (!type || !ctx) throw new Error('unsupported');
  await loadWinFonts(input);
  drawWinFrame(ctx, 0, input, avatar);
  const stream = canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, { mimeType: type.recorder, videoBitsPerSecond: 3_000_000 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
  return new Promise<File>((resolve, reject) => {
    let frame = 0, done = false;
    const started = performance.now();
    const finish = () => { if (done) return; done = true; cancelAnimationFrame(frame); clearTimeout(guard); if (recorder.state !== 'inactive') recorder.stop(); };
    const guard = setTimeout(finish, (WIN_VIDEO_SECONDS + 1.5) * 1000);
    recorder.onerror = () => { done = true; cancelAnimationFrame(frame); clearTimeout(guard); stream.getTracks().forEach(track => track.stop()); reject(new Error('recording')); };
    recorder.onstop = () => {
      stream.getTracks().forEach(track => track.stop());
      const blob = new Blob(chunks, { type: type.mime });
      if (!blob.size) reject(new Error('recording')); else resolve(new File([blob], `castig-ex-gaming.${type.ext}`, { type: type.mime }));
    };
    const tick = () => {
      const t = (performance.now() - started) / 1000;
      drawWinFrame(ctx, Math.min(t, WIN_VIDEO_SECONDS), input, avatar);
      onProgress(Math.min(100, Math.round(t / WIN_VIDEO_SECONDS * 100)));
      if (t >= WIN_VIDEO_SECONDS) finish(); else frame = requestAnimationFrame(tick);
    };
    recorder.start(250);
    frame = requestAnimationFrame(tick);
  });
}
