import { describe, expect, it } from 'vitest';
import { SWING_GOAL, SWING_RULES, hardSwingSeed, replaySwing, validSwingEvents } from '@/game/swing/sim';
import { planSwingAttempt } from '@/game/swing/autopilot';
import { swingAutopilotAccess } from '@/lib/swing-autopilot.server';

describe('Dragon Swing owner autopilot', () => {
  it('only a superadmin with code 55 unlocks it, and only then is the attempt marked private', async () => {
    const marked: string[] = [];
    const access = (admin: boolean, own = true) => ({ hasSuperadmin: async () => admin, mark: async (id: string) => { if (own) marked.push(id); return own; } });
    expect(await swingAutopilotAccess({ code: '55', id: 'a' }, access(false))).toEqual({ ok: false, error: 'forbidden' });
    expect(await swingAutopilotAccess({ code: '54', id: 'a' }, access(true))).toEqual({ ok: false, error: 'wrong_code' });
    expect(marked).toEqual([]);
    expect(await swingAutopilotAccess({ code: '55' }, access(true))).toEqual({ ok: true });
    expect(marked).toEqual([]);
    expect(await swingAutopilotAccess({ code: '55', id: 'b' }, access(true, false))).toEqual({ ok: false, error: 'unavailable' });
    expect(await swingAutopilotAccess({ code: '55', id: 'a' }, access(true))).toEqual({ ok: true });
    expect(marked).toEqual(['a']);
  });

  it('its planned inputs win an ordinary attempt under the current rules in the server replay', () => {
    const seed = hardSwingSeed(8), job = planSwingAttempt(seed, SWING_RULES, 0);
    let plan = job.work(1000);
    while (!plan) plan = job.work(1000);
    expect(plan.won).toBe(true);
    expect(validSwingEvents(plan.events)).toBe(true);
    const replay = replaySwing(seed, plan.events, plan.ticks, SWING_RULES);
    expect(replay.won).toBe(true);
    expect(replay.score).toBe(SWING_GOAL);
  }, 240_000);
});
