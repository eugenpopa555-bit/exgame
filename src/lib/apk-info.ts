// Reads the version an Android installer declares about itself, in the browser, without uploading it.
// An APK is a zip; its AndroidManifest.xml is Android's compiled binary XML.

export type ApkInfo = { versionName: string; versionCode: number; packageName: string | null };

const ATTR_VERSION_CODE = 0x0101021b, ATTR_VERSION_NAME = 0x0101021c;

async function bytes(blob: Blob, start: number, end: number) {
  return new Uint8Array(await blob.slice(start, end).arrayBuffer());
}

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Finds one file inside a zip by reading only its directory and that entry. */
async function zipEntry(file: Blob, name: string): Promise<Uint8Array | null> {
  const tailStart = Math.max(0, file.size - 66_000);
  const tail = await bytes(file, tailStart, file.size);
  const tv = new DataView(tail.buffer);
  let eocd = -1;
  for (let i = tail.length - 22; i >= 0; i--) if (tv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) return null;
  const dirSize = tv.getUint32(eocd + 12, true), dirStart = tv.getUint32(eocd + 16, true);
  if (dirSize > 8_000_000 || dirStart + dirSize > file.size) return null;
  const dir = await bytes(file, dirStart, dirStart + dirSize);
  const dv = new DataView(dir.buffer);
  const decoder = new TextDecoder();
  for (let p = 0; p + 46 <= dir.length && dv.getUint32(p, true) === 0x02014b50;) {
    const method = dv.getUint16(p + 10, true), packed = dv.getUint32(p + 20, true);
    const nameLen = dv.getUint16(p + 28, true), extraLen = dv.getUint16(p + 30, true), commentLen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    if (decoder.decode(dir.subarray(p + 46, p + 46 + nameLen)) === name) {
      if (packed > 4_000_000) return null;
      const head = new DataView((await bytes(file, local, local + 30)).buffer);
      if (head.getUint32(0, true) !== 0x04034b50) return null;
      const from = local + 30 + head.getUint16(26, true) + head.getUint16(28, true);
      const raw = await bytes(file, from, from + packed);
      return method === 0 ? raw : method === 8 ? inflateRaw(raw) : null;
    }
    p += 46 + nameLen + extraLen + commentLen;
  }
  return null;
}

/** Version fields from a compiled AndroidManifest.xml; null when the layout is not recognised. */
export function parseManifest(xml: Uint8Array): ApkInfo | null {
  const v = new DataView(xml.buffer, xml.byteOffset, xml.byteLength);
  if (xml.length < 16 || v.getUint16(0, true) !== 0x0003) return null;
  let strings: string[] = [], ids: number[] = [];
  for (let p = v.getUint16(2, true); p + 8 <= xml.length;) {
    const type = v.getUint16(p, true), head = v.getUint16(p + 2, true), size = v.getUint32(p + 4, true);
    if (size < 8 || p + size > xml.length) return null;
    if (type === 0x0001) {
      const count = v.getUint32(p + 8, true), utf8 = (v.getUint32(p + 16, true) & 0x100) !== 0, base = p + v.getUint32(p + 20, true);
      strings = [];
      for (let i = 0; i < count; i++) {
        let at = base + v.getUint32(p + head + i * 4, true);
        if (utf8) {
          at += xml[at]! & 0x80 ? 2 : 1;
          let len = xml[at]!; at += 1;
          if (len & 0x80) { len = ((len & 0x7f) << 8) | xml[at]!; at += 1; }
          strings.push(new TextDecoder().decode(xml.subarray(at, at + len)));
        } else {
          let len = v.getUint16(at, true); at += 2;
          if (len & 0x8000) { len = ((len & 0x7fff) << 16) | v.getUint16(at, true); at += 2; }
          strings.push(new TextDecoder('utf-16le').decode(xml.subarray(at, at + len * 2)));
        }
      }
    } else if (type === 0x0180) {
      ids = [];
      for (let q = p + head; q + 4 <= p + size; q += 4) ids.push(v.getUint32(q, true));
    } else if (type === 0x0102) {
      const body = p + head;
      if (strings[v.getUint32(body + 4, true)] !== 'manifest') return null;
      const start = body + v.getUint16(body + 8, true), each = v.getUint16(body + 10, true), count = v.getUint16(body + 12, true);
      let versionName = '', versionCode = 0, packageName: string | null = null;
      for (let i = 0; i < count; i++) {
        const a = start + i * each;
        const nameIndex = v.getUint32(a + 4, true), raw = v.getUint32(a + 8, true), kind = xml[a + 15]!, data = v.getUint32(a + 16, true);
        const id = ids[nameIndex], label = strings[nameIndex];
        const text = kind === 0x03 ? strings[data] : raw !== 0xffffffff ? strings[raw] : undefined;
        if (id === ATTR_VERSION_CODE || (id === undefined && label === 'versionCode')) versionCode = kind === 0x10 || kind === 0x11 ? data : Number(text);
        else if (id === ATTR_VERSION_NAME || (id === undefined && label === 'versionName')) versionName = text ?? (kind === 0x10 ? String(data) : '');
        else if (label === 'package' && text) packageName = text;
      }
      return validRelease(versionName, versionCode) ? { versionName: versionName.trim(), versionCode, packageName } : null;
    }
    p += size;
  }
  return null;
}

export async function readApkInfo(file: Blob): Promise<ApkInfo | null> {
  try {
    const xml = await zipEntry(file, 'AndroidManifest.xml');
    return xml ? parseManifest(xml) : null;
  } catch { return null; }
}

/** A release needs a short readable version and a positive whole build number. */
export function validRelease(versionName: string, versionCode: number): boolean {
  return /^[0-9A-Za-z][0-9A-Za-z._-]{0,19}$/.test(versionName.trim()) && Number.isInteger(versionCode) && versionCode > 0 && versionCode < 2_000_000_000;
}

export type ApkChannel = 'phone' | 'pc';
/** The computer (BlueStacks) build names itself with a -pc version; everything else is the phone installer. */
export function apkChannel(versionName: string): ApkChannel {
  return /-pc$/i.test(versionName.trim()) ? 'pc' : 'phone';
}
export const PC_APK_FILE = 'Exgame-BlueStacks.apk';

export const APK_BUCKET = 'app-releases';
export const APK_PATH = /^android\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.apk$/;
export const APK_MIME = 'application/vnd.android.package-archive';
export const APK_MAX_BYTES = 300 * 1024 * 1024;

/** An APK is a zip archive; phones often rename the file or hide its type, so the content decides, not the name. */
export function looksLikeApk(head: Uint8Array, size: number): boolean {
  return size >= 1_000_000 && size <= APK_MAX_BYTES && head.length >= 4 && head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04;
}

/** A release is announced to players only when its build is above the one it replaces; re-uploads stay silent. */
export function announcesRelease(previousCode: number | null, nextCode: number): boolean {
  return previousCode === null || nextCode > previousCode;
}

/** The inbox / phone / Telegram text sent when the administrator publishes a newer installer. */
export function releaseAnnouncement(versionName: string) {
  return {
    ro: `📲 A apărut versiunea ${versionName} a aplicației EX GAMING. Deschide aplicația și apasă „Descarcă update” sau descarc-o de pe site.`,
    ru: `📲 Вышла версия ${versionName} приложения EX GAMING. Открой приложение и нажми «Скачать обновление» или скачай её с сайта.`,
    linkLabel: 'exgame.app/descarca',
    linkUrl: 'https://exgame.app/descarca',
  };
}
