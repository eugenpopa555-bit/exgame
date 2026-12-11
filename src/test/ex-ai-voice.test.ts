import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AI_PAUSED_FOR_CREDITS } from '@/lib/ex-ai';
import { EX_AI_VOICE, authenticateLiveRequest, getLiveConfig, validateLiveUpgrade } from '@/lib/live-relay.server';

describe('EX AI live voice access and lifecycle rules', () => {
  it('uses the current live model and the owner-chosen calm masculine voice', () => {
    expect(getLiveConfig()).toEqual({ liveModel: 'openai/gpt-live-1.1', backendModel: 'openai/gpt-6-astra' });
    expect(EX_AI_VOICE).toBe('cedar');
  });

  it('accepts only a same-origin WebSocket upgrade', () => {
    const request = new Request('https://exgame.app/api/live', { headers: { upgrade: 'websocket', origin: 'https://exgame.app' } });
    expect(validateLiveUpgrade(request)).toBeNull();
    expect(validateLiveUpgrade(new Request('https://exgame.app/api/live', { headers: { upgrade: 'websocket', origin: 'https://other.example' } }))?.status).toBe(403);
    expect(validateLiveUpgrade(new Request('https://exgame.app/api/live', { headers: { upgrade: 'websocket' } }))?.status).toBe(403);
  });

  it('does not consume a ticket or open voice while the owner credit pause is active', async () => {
    expect(AI_PAUSED_FOR_CREDITS).toBe(true);
    const request = new Request('https://exgame.app/api/live?ticket=00000000-0000-4000-8000-000000000001');
    expect(await authenticateLiveRequest(request)).toBeNull();
  });
});

describe('EX AI voice tickets in the database', () => {
  const db = new PGlite();
  beforeAll(async () => {
    await db.exec('CREATE ROLE service_role NOLOGIN;');
    await db.exec('CREATE TABLE public.profiles (id uuid PRIMARY KEY);');
    await db.exec(readFileSync('drizzle/migrations/0151_add_ex_ai_voice_tickets.sql', 'utf8'));
    await db.exec(readFileSync('drizzle/migrations/0152_index_ex_ai_voice_ticket_owners.sql', 'utf8'));
  });
  afterAll(async () => { await db.close(); });

  it('consumes a valid ticket once and rejects its replay', async () => {
    const userId = crypto.randomUUID();
    const token = crypto.randomUUID();
    await db.query('INSERT INTO public.profiles (id) VALUES ($1)', [userId]);
    await db.query('INSERT INTO public.ai_voice_tickets (token, user_id, expires_at) VALUES ($1, $2, $3)', [token, userId, new Date(Date.now() + 60_000).toISOString()]);
    const consume = 'UPDATE public.ai_voice_tickets SET consumed_at = now() WHERE token = $1 AND consumed_at IS NULL AND expires_at >= now() RETURNING user_id';
    const first = await db.query<{ user_id: string }>(consume, [token]);
    const replay = await db.query<{ user_id: string }>(consume, [token]);
    expect(first.rows).toEqual([{ user_id: userId }]);
    expect(replay.rows).toEqual([]);
  });

  it('never consumes an expired ticket', async () => {
    const userId = crypto.randomUUID();
    const token = crypto.randomUUID();
    await db.query('INSERT INTO public.profiles (id) VALUES ($1)', [userId]);
    await db.query('INSERT INTO public.ai_voice_tickets (token, user_id, expires_at) VALUES ($1, $2, $3)', [token, userId, new Date(Date.now() - 1000).toISOString()]);
    const result = await db.query('UPDATE public.ai_voice_tickets SET consumed_at = now() WHERE token = $1 AND consumed_at IS NULL AND expires_at >= now() RETURNING user_id', [token]);
    expect(result.rows).toEqual([]);
  });
});
