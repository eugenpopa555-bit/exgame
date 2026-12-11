import { beforeEach, describe, expect, it, vi } from 'vitest';
import { voiceTurns, voiceTurnsToSave, VOICE_TURN_MAX } from '@/lib/ex-ai-voice';
import { saveVoiceTurns } from '@/lib/ex-ai-voice.server';

const mocks = vi.hoisted(() => ({ allow: vi.fn() }));
vi.mock('@/lib/rate-limit.server', () => ({ allowAction: mocks.allow }));

type Row = Record<string, unknown>;
/** A tiny in-memory stand-in for the three tables the voice history touches. */
function fakeDb(seed: { profiles: Row[]; ai_threads: Row[]; ai_messages: Row[] }) {
  const tables: Record<string, Row[]> = seed;
  let next = 1;
  const db = {
    tables,
    from(name: string) {
      const rows = tables[name] ?? (tables[name] = []);
      const filters: [string, unknown][] = [];
      let found: Row[] | null = null;
      const match = () => found ?? rows.filter((row) => filters.every(([key, value]) => row[key] === value));
      const query = {
        select: () => query,
        eq: (key: string, value: unknown) => { filters.push([key, value]); return query; },
        maybeSingle: async () => ({ data: match()[0] ?? null, error: null }),
        single: async () => ({ data: match()[0] ?? null, error: match()[0] ? null : new Error('none') }),
        insert: (value: Row | Row[]) => { found = (Array.isArray(value) ? value : [value]).map((row) => ({ id: `${name}-${next++}`, ...row })); rows.push(...found); return query; },
        update: (value: Row) => ({ eq: async (key: string, id: unknown) => { for (const row of rows) if (row[key] === id) Object.assign(row, value); return { error: null }; } }),
        delete: () => ({ eq: async (key: string, id: unknown) => { tables[name] = rows.filter((row) => row[key] !== id); return { error: null }; } }),
        then: (done: (value: { data: Row[]; error: null }) => unknown) => Promise.resolve({ data: match(), error: null }).then(done),
      };
      return query;
    },
  };
  return db;
}
type Db = Parameters<typeof saveVoiceTurns>[0];
const ME = '00000000-0000-4000-8000-000000000001';
const TURNS = [{ role: 'user' as const, text: 'Cum joc EX RUNNER?' }, { role: 'assistant' as const, text: 'Sari peste obstacole.' }];

describe('spoken EX AI turns become chat history', () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.allow.mockResolvedValue(true); });

  it('joins transcript pieces in spoken order and waits for the turn still being spoken', () => {
    const turns = voiceTurns([
      { id: 'b', role: 'assistant', text: 'Apasă ', start: 30, order: 3 },
      { id: 'a', role: 'user', text: 'Cum ', start: 10, order: 1 },
      { id: 'c', role: 'assistant', text: 'Start.', start: 40, order: 4 },
      { id: 'd', role: 'user', text: 'joc?', start: 20, order: 2 },
    ]);
    expect(turns).toEqual([{ id: 'a', role: 'user', text: 'Cum joc?' }, { id: 'b', role: 'assistant', text: 'Apasă Start.' }]);
    expect(voiceTurnsToSave(turns, new Set(), false).map((turn) => turn.id)).toEqual(['a']);
    expect(voiceTurnsToSave(turns, new Set(['a']), true).map((turn) => turn.id)).toEqual(['b']);
    expect(voiceTurnsToSave(turns, new Set(['a', 'b']), true)).toEqual([]);
  });

  it('never stores empty turns and trims very long ones', () => {
    const saved = voiceTurnsToSave([{ id: 'a', role: 'user', text: '   ' }, { id: 'b', role: 'assistant', text: 'x'.repeat(VOICE_TURN_MAX + 50) }], new Set(), true);
    expect(saved).toHaveLength(1);
    expect(saved[0]?.text).toHaveLength(VOICE_TURN_MAX);
  });

  it('adds both speakers, in order, to the open conversation of the caller', async () => {
    const db = fakeDb({ profiles: [{ id: ME, banned: false }], ai_threads: [{ id: 't1', user_id: ME, title: 'Vechi' }], ai_messages: [] });
    const result = await saveVoiceTurns(db as unknown as Db, ME, 't1', TURNS, false);
    if ('error' in result) throw new Error(result.error);
    expect(result.threadId).toBe('t1');
    expect(result.messages.map((row) => [row.role, row.body])).toEqual([['user', 'Cum joc EX RUNNER?'], ['assistant', 'Sari peste obstacole.']]);
    expect(db.tables['ai_messages']).toHaveLength(2);
    expect(db.tables['ai_messages']?.every((row) => row['thread_id'] === 't1' && row['user_id'] === ME)).toBe(true);
  });

  it('starts a new conversation, titled by the first question, when none is open', async () => {
    const db = fakeDb({ profiles: [{ id: ME, banned: false }], ai_threads: [], ai_messages: [] });
    const result = await saveVoiceTurns(db as unknown as Db, ME, null, TURNS, false);
    if ('error' in result) throw new Error(result.error);
    expect(db.tables['ai_threads']).toHaveLength(1);
    expect(db.tables['ai_threads']?.[0]).toMatchObject({ user_id: ME, title: 'Cum joc EX RUNNER?' });
    expect(db.tables['ai_messages']?.every((row) => row['thread_id'] === result.threadId)).toBe(true);
  });

  it('never writes into another player\'s conversation', async () => {
    const db = fakeDb({ profiles: [{ id: ME, banned: false }], ai_threads: [{ id: 'theirs', user_id: 'someone-else', title: 'Privat' }], ai_messages: [] });
    const result = await saveVoiceTurns(db as unknown as Db, ME, 'theirs', TURNS, false);
    if ('error' in result) throw new Error(result.error);
    expect(result.threadId).not.toBe('theirs');
    expect(db.tables['ai_messages']?.some((row) => row['thread_id'] === 'theirs')).toBe(false);
  });

  it('stores nothing for banned players or past the daily limit', async () => {
    const banned = fakeDb({ profiles: [{ id: ME, banned: true }], ai_threads: [], ai_messages: [] });
    expect(await saveVoiceTurns(banned as unknown as Db, ME, null, TURNS, false)).toEqual({ error: 'failed' });
    mocks.allow.mockResolvedValue(false);
    const limited = fakeDb({ profiles: [{ id: ME, banned: false }], ai_threads: [], ai_messages: [] });
    expect(await saveVoiceTurns(limited as unknown as Db, ME, null, TURNS, false)).toEqual({ error: 'limit' });
    expect(limited.tables['ai_messages']).toHaveLength(0);
    expect(limited.tables['ai_threads']).toHaveLength(0);
  });
});
