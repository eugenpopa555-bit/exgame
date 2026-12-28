import type { AiDoc } from './ex-doc';
import { mediaFolder } from './exai-media';
/** Deterministic identity from the verified saved answer, not a client-provided key. */
export async function accountDocPath(owner: string, messageId: string, doc: AiDoc) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${doc.kind}:${doc.title}:${doc.source}`));
  const hash = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
  const { DOC_MIME } = await import('./ex-doc');
  return mediaFolder(owner, DOC_MIME[doc.kind], `doc-${messageId}-${hash}.${doc.kind}`);
}
