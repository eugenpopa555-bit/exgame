import { describe, expect, it } from 'vitest';
import { AI_TOPIC_IDS, aiTopicAnswer, aiTopicAsk, aiTopicMark, aiTopicOf } from '@/lib/ex-ai-topics';
import { GAME_CATALOG } from '@/lib/games';
import { RADIAL_IDS } from '@/lib/radial-menu';
import { AI_APP_PAGES, parseAttachments } from '@/lib/ex-ai';

describe('EX AI hold-to-explain topics', () => {
  it('explains every game and every Home menu button in both languages', () => {
    for (const id of [...GAME_CATALOG.map((game) => game.id), ...RADIAL_IDS]) {
      expect(AI_TOPIC_IDS).toContain(id);
      for (const ru of [false, true]) { expect(aiTopicAnswer(id, ru).length).toBeGreaterThan(120); expect(aiTopicAsk(id, ru).length).toBeGreaterThan(8); }
    }
  });

  it('states the owner prizes: runner 110, flame 310, penguin 210, dragon 210, puzzle 110, calendar 110', () => {
    expect(aiTopicAnswer('ex-runner', false)).toContain('10.000 de puncte = 110 💎');
    expect(aiTopicAnswer('ex-jump', false)).toContain('20.000 de puncte = 310 💎');
    expect(aiTopicAnswer('ex-dash', false)).toContain('15.000 de puncte = 210 💎');
    expect(aiTopicAnswer('ex-swing', false)).toContain('15.000 de puncte = 210 💎');
    expect(aiTopicAnswer('ex-puzzle', false)).toContain('10 poze = 110 💎');
    expect(aiTopicAnswer('flame', false)).toContain('7 zile la rând = 110 💎');
    expect(aiTopicAnswer('calendar', false)).toContain('50 de monede');
    expect(aiTopicAnswer('wallet', false)).toContain('500, 1000, 1500, 2000, 2500 sau 6000 💎');
  });

  it('links only to pages the chat can turn into buttons', () => {
    for (const id of AI_TOPIC_IDS) {
      const link = /\]\(https:\/\/exgame\.app(\/[^)]*)\)/.exec(aiTopicAnswer(id, false));
      if (link) expect(Object.keys(AI_APP_PAGES)).toContain(link[1]);
    }
  });

  it('keeps the held item as a marker that is never treated as a file', () => {
    const stored = [aiTopicMark('ex-runner')];
    expect(aiTopicOf(stored)).toBe('ex-runner');
    expect(parseAttachments(stored, '00000000-0000-4000-8000-000000000000')).toEqual([]);
    expect(aiTopicOf([{ kind: 'topic', id: 'not-a-topic' }])).toBeNull();
  });
});
