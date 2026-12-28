import { accountFileKind } from './exai-account';
import { DOC_MIME, isDocKind, docBytesOk } from './ex-doc';
/** Unrecognized data stays a non-executable download, never HTML, SVG or an embedded document. */
export function mediaUploadKind(bytes: Uint8Array, name: string): { mime: string; ext: string } {
  const known = accountFileKind(bytes, name); if (known) return known;
  const ext = name.split('.').at(-1)?.toLowerCase() ?? 'bin';
  if (isDocKind(ext) && docBytesOk(bytes, ext)) return { ext, mime: DOC_MIME[ext] };
  const text = (offset: number, word: string) => [...word].every((c, i) => bytes[offset + i] === c.charCodeAt(0));
  if (text(4, 'ftyp')) return { mime: ext === 'm4a' ? 'audio/mp4' : 'video/mp4', ext: ext === 'm4a' ? 'm4a' : 'mp4' };
  if (text(0, 'ID3') || (bytes[0] === 255 && ((bytes[1] ?? 0) & 0xe0) === 0xe0)) return { mime: 'audio/mpeg', ext: 'mp3' };
  if (text(0, 'RIFF') && text(8, 'WAVE')) return { mime: 'audio/wav', ext: 'wav' };
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3 && ext === 'webm') return { mime: 'video/webm', ext: 'webm' };
  if (text(0, 'fLaC')) return { mime: 'audio/flac', ext: 'flac' };
  if (text(0, 'OggS')) return { mime: 'audio/ogg', ext: 'ogg' };
  if (text(0, 'MThd')) return { mime: 'audio/midi', ext: 'mid' };
  return { mime: 'application/octet-stream', ext: /^[a-z0-9]{2,5}$/.test(ext) ? ext : 'bin' };
}
