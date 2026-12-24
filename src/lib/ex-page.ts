/**
 * "Ask AI about this page": the EX AI Android app hands the readable text of a website the person
 * has open, after they agreed, and the chat attaches it as a text file. Nothing is sent by itself.
 */
export const PAGE_TEXT_MAX = 12_000;

export type AskedPage = { title: string; url: string; host: string; name: string; body: string };

/** Reads what the app handed over; anything that is not a web page with readable text is refused. */
export function askedPage(input: unknown): AskedPage | null {
  if (!input || typeof input !== 'object') return null;
  const raw = input as Record<string, unknown>;
  const url = raw['url'];
  const text = raw['text'];
  if (typeof url !== 'string' || typeof text !== 'string' || url.length > 2048) return null;
  let at: URL;
  try { at = new URL(url); } catch { return null; }
  if (at.protocol !== 'https:') return null;
  const readable = text.trim().slice(0, PAGE_TEXT_MAX);
  if (!readable) return null;
  const host = at.hostname.replace(/^www\./, '');
  const title = (typeof raw['title'] === 'string' ? raw['title'] : '').replace(/\s+/g, ' ').trim().slice(0, 200) || host;
  const name = `${host.replace(/[^a-z0-9.-]/gi, '').slice(0, 60) || 'page'}.txt`;
  return { title, url: at.href, host, name, body: `${title}\n${at.href}\n\n${readable}` };
}
