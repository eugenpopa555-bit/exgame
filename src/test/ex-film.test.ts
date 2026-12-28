import { describe, expect, it } from 'vitest';
import { FILM_MAX_SCENES, FILM_MINUTES, filmDurationQuestion, filmDurationSource, videoLength, needsFilmDuration, filmLength, filmMessagePaths, filmScenePath, filmScenePrompt, filmScenes, hasFilm, parseFilmPlan } from '@/lib/ex-film';
import { hasVideo, videoShownBody } from '@/lib/ex-video';

const owner = '11111111-1111-4111-8111-111111111111', id = '22222222-2222-4222-8222-222222222222';
describe('EX AI film length', () => {
  it('reads the length the person names in Romanian, Russian and English', () => {
    expect(filmLength('fă-mi un film cu un dragon de 5 minute')).toBe(300);
    expect(filmLength('desene animate 2 min despre o pisică')).toBe(120);
    expect(filmLength('мультфильм про кота на 3 минуты')).toBe(180);
    expect(filmLength('a cartoon about a fox, 1 minute 30 seconds')).toBe(90);
    expect(filmLength('un filmuleț de un minut')).toBe(60);
    expect(filmLength('30 de secunde cu o mașină')).toBe(30);
    expect(filmLength('cartoon for 2 minutes')).toBe(120);
    expect(filmLength('film de două minute')).toBe(120);
    expect(filmLength('five minutes about a fox')).toBe(300);
  });
  it('distinguishes missing duration from an explicitly requested short clip', () => {
    expect(filmLength('un dragon de cristal zboară')).toBeNull();
    expect(filmLength('clip de 5 secunde')).toBeNull();
    expect(filmLength('un câine minunat aleargă')).toBeNull();
    expect(videoLength('un câine minunat aleargă')).toBeNull();
    expect(videoLength('clip de 5 secunde')).toBe(5);
  });
  it('offers all five minute choices and hides the saved question marker', () => {
    expect(FILM_MINUTES).toEqual([1, 2, 3, 4, 5]);
    for (const lang of ['ro', 'ru', 'en'] as const) {
      const body = filmDurationQuestion(lang);
      expect(needsFilmDuration(body)).toBe(true);
      expect(videoShownBody(body)).not.toContain(':::');
      expect(videoShownBody(body)).toContain('?');
    }
  });
  it('continues the original saved story and photos only after a duration answer', () => {
    const story = { role: 'user', body: 'Un dragon găsește o vulpe', attachments: ['own-photo'] };
    const rows = [story, { role: 'assistant', body: filmDurationQuestion('ro'), attachments: [] }];
    for (const minute of FILM_MINUTES) {
      expect(filmDurationSource(rows, `${minute} minute`)).toBe(story);
      expect(filmDurationSource(rows, String(minute))).toBe(story);
    }
    expect(filmDurationSource(rows, 'salut')).toBeNull();
    expect(filmDurationSource([...rows, { role: 'user', body: 'altă poveste', attachments: [] }], '2 minute')).toBeNull();
    expect(filmDurationSource([story], '2 minute')).toBeNull();
  });
  it('cuts a longer wish to five minutes: 60 sequences', () => {
    expect(filmLength('film de 20 minute')).toBe(300);
    expect(filmScenes(300)).toBe(60);
    expect(FILM_MAX_SCENES).toBe(60);
    expect(filmScenes(120)).toBe(24);
    expect(filmScenes(12)).toBe(3);
  });
});
describe('EX AI film sequences', () => {
  const plan = { bible: 'Cartoon. Mira, a girl with red hair and a green coat.', scenes: ['Mira opens the door.', 'Mira steps into the snow.', 'Mira finds a fox.'] };
  it('repeats the same description in every sequence and links each to the one before', () => {
    const first = filmScenePrompt(plan, 0, false, 0), third = filmScenePrompt(plan, 2, true, 0);
    expect(first).toContain(plan.bible); expect(third).toContain(plan.bible);
    expect(first).toContain('opening sequence'); expect(first).toContain('NOW SHOW: Mira opens the door.');
    expect(third).toContain('The previous sequence was: Mira steps into the snow.');
    expect(third).toContain('attached video is the previous sequence');
    expect(filmScenePrompt(plan, 1, false, 2)).toContain('attached photos');
  });
  it('accepts only a screenplay with a description and at least two scenes, cut to the ordered count', () => {
    expect(parseFilmPlan({ title: 'T', bible: 'B', scenes: ['a', 'b', 'c'] }, 2)).toEqual({ title: 'T', bible: 'B', scenes: ['a', 'b'] });
    expect(parseFilmPlan({ title: 'T', bible: '', scenes: ['a', 'b'] }, 2)).toBeNull();
    expect(parseFilmPlan({ bible: 'B', scenes: ['a', 7, ''] }, 5)).toBeNull();
    expect(parseFilmPlan('text', 5)).toBeNull();
  });
  it('keeps every sequence in the owner folder and hides the marker from the chat text', () => {
    const body = ':::exai-film\nun film de 2 minute';
    expect(hasFilm(body)).toBe(true); expect(hasVideo(body)).toBe(false); expect(videoShownBody(body)).toBe('');
    expect(filmScenePath(owner, id, 3)).toBe(`${owner}/film-${id}-03.mp4`);
    const paths = filmMessagePaths(owner, { id, body });
    expect(paths).toHaveLength(60); expect(paths.every((path) => path.startsWith(`${owner}/film-${id}-`))).toBe(true);
    expect(filmMessagePaths(owner, { id, body: 'salut' })).toEqual([]);
    expect(filmMessagePaths('x', { id, body })).toEqual([]);
  });
});
