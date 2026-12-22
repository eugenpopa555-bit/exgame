import { createRemoteJWKSet, jwtVerify } from 'jose';
import { APP_COOKIE, APP_PROOF, CODE_MS, GOOGLE_PATH, SESSION_COOKIE, STATE_SECONDS, SESSION_SECONDS, readCookie, sameText, type AccountInfo } from './exai-account';

export type Account = AccountInfo & { id: string };

async function admin() {
  return (await import('@/integrations/supabase/client.server')).supabaseAdmin;
}

async function digest(text: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function randomToken() {
  let text = '';
  for (const byte of crypto.getRandomValues(new Uint8Array(32))) text += byte.toString(16).padStart(2, '0');
  return text;
}

/**
 * Checks the proof Google returned: signed by Google, issued for the owner's client, not expired,
 * carrying this browser's one-time value and a confirmed e-mail address.
 */
export async function verifyGoogle(idToken: string, nonce: string): Promise<{ sub: string; email: string; name: string | null; picture: string | null } | null> {
  const clientId = process.env['GOOGLE_OAUTH_CLIENT_ID']?.trim();
  if (!clientId) { console.error('EX AI Google sign-in: client id missing'); return null; }
  try {
    const keys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
    const { payload } = await jwtVerify(idToken, keys, { issuer: ['https://accounts.google.com', 'accounts.google.com'], audience: clientId, algorithms: ['RS256'] });
    if (typeof payload.sub !== 'string' || !payload.sub || payload['nonce'] !== nonce) return null;
    const email = payload['email'];
    if (typeof email !== 'string' || !email || payload['email_verified'] !== true) return null;
    const name = payload['name'], picture = payload['picture'];
    return {
      sub: payload.sub,
      email: email.slice(0, 320),
      name: typeof name === 'string' && name.trim() ? name.trim().slice(0, 120) : null,
      picture: typeof picture === 'string' && /^https:\/\/[a-z0-9.-]+\.googleusercontent\.com\//i.test(picture) ? picture.slice(0, 500) : null,
    };
  } catch (error) {
    console.error('EX AI Google sign-in: proof refused', error instanceof Error ? error.name : 'unknown');
    return null;
  }
}

/** Finds or creates the EX AI account of a verified Google identity. Never touches game accounts. */
export async function accountFor(identity: { sub: string; email: string; name: string | null; picture: string | null }): Promise<{ id: string; blocked: boolean } | null> {
  const db = await admin();
  const { data, error } = await db.from('exai_accounts')
    .upsert({ google_sub: identity.sub, email: identity.email, name: identity.name, picture: identity.picture, last_seen_at: new Date().toISOString() }, { onConflict: 'google_sub' })
    .select('id, blocked').single();
  if (error || !data) { console.error('EX AI account could not be saved', error?.code); return null; }
  return data;
}

export async function createSession(accountId: string): Promise<string | null> {
  const db = await admin();
  const token = randomToken();
  await db.from('exai_sessions').delete().lt('expires_at', new Date().toISOString());
  const { error } = await db.from('exai_sessions').insert({ token_hash: await digest(token), account_id: accountId, expires_at: new Date(Date.now() + SESSION_SECONDS * 1000).toISOString() });
  return error ? null : token;
}

/** A two-minute, single-use code that carries a finished sign-in from the phone browser into the app. */
export async function createCode(accountId: string, challenge: string): Promise<string | null> {
  const db = await admin();
  const code = randomToken();
  await db.from('exai_login_codes').delete().lt('expires_at', new Date().toISOString());
  const { error } = await db.from('exai_login_codes').insert({ code_hash: await digest(code), account_id: accountId, challenge, expires_at: new Date(Date.now() + CODE_MS).toISOString() });
  return error ? null : code;
}

/** The code is spent on the first try and opens a session only on the phone whose page holds the matching secret. */
export async function takeCode(code: string, verifier: string | null): Promise<string | null> {
  if (!APP_PROOF.test(code)) return null;
  const db = await admin();
  const { data } = await db.from('exai_login_codes').delete().eq('code_hash', await digest(code)).gt('expires_at', new Date().toISOString()).select('account_id, challenge').maybeSingle();
  if (!data?.challenge || !verifier || !APP_PROOF.test(verifier)) return null;
  return sameText(await digest(verifier), data.challenge) ? data.account_id : null;
}

/** The fingerprint Google must have signed for the secret this app page holds; null without a valid secret. */
export async function appChallenge(verifier: string | null): Promise<string | null> {
  return verifier && APP_PROOF.test(verifier) ? digest(verifier) : null;
}

/** A fresh secret for the app's page and the fingerprint that travels through Google and back. */
export async function appProof(): Promise<{ verifier: string; challenge: string }> {
  const verifier = randomToken();
  return { verifier, challenge: await digest(verifier) };
}

export function appCookie(verifier: string | null) {
  return `${APP_COOKIE}=${verifier ?? ''}; Path=${GOOGLE_PATH}; HttpOnly; Secure; SameSite=Lax; Max-Age=${verifier ? STATE_SECONDS : 0}`;
}

/** The EX AI account behind a request's cookie, or nobody. */
export async function accountFromRequest(request: Request): Promise<Account | null> {
  const token = readCookie(request.headers.get('cookie'), SESSION_COOKIE);
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
  const db = await admin();
  const { data: session } = await db.from('exai_sessions').select('account_id, expires_at').eq('token_hash', await digest(token)).maybeSingle();
  if (!session || Date.parse(session.expires_at) <= Date.now()) return null;
  const { data: account } = await db.from('exai_accounts').select('id, email, name, picture, blocked').eq('id', session.account_id).maybeSingle();
  if (!account || account.blocked) return null;
  return { id: account.id, email: account.email, name: account.name, picture: account.picture };
}

export async function endSession(request: Request) {
  const token = readCookie(request.headers.get('cookie'), SESSION_COOKIE);
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return;
  const db = await admin();
  await db.from('exai_sessions').delete().eq('token_hash', await digest(token));
}

export function sessionCookie(token: string | null) {
  return `${SESSION_COOKIE}=${token ?? ''}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${token ? SESSION_SECONDS : 0}`;
}
