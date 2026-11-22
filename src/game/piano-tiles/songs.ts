import artistSongAsset from '@/assets/ya-tonu-v-tvoih-glazah.mp3.asset.json';

export type SongStyle = 'classical' | 'modern-bass' | 'edm' | 'phonk';

export interface PianoSong {
  id: string;
  titleRo: string;
  titleRu: string;
  difficultyRo: string;
  difficultyRu: string;
  style: SongStyle;
  baseSpeed: number; // tiles per second
  notes: number[]; // MIDI note numbers
  bassNotes?: number[]; // optional MIDI bass root per note
  audioUrl?: string; // optional real backing track (artist song) played under the tiles
}

export const CROWNS_FOR_VOUCHER = 3;
export const COUNTDOWN_SECONDS = 3;
export const COUNTDOWN_STEP_MS = 750;

export const PIANO_SONGS: PianoSong[] = [
  {
    id: 'fur-elise',
    titleRo: 'Für Elise',
    titleRu: 'К Элизе',
    difficultyRo: 'Ușor · Nivel 1',
    difficultyRu: 'Легко · Уровень 1',
    style: 'classical',
    baseSpeed: 2.7,
    notes: [
      76, 75, 76, 75, 76, 71, 74, 72, 69,
      60, 64, 69, 71, 64, 68, 71, 72,
      64, 76, 75, 76, 75, 76, 71, 74, 72, 69,
      60, 64, 69, 71, 64, 72, 71, 69,
    ],
  },
  {
    id: 'ya-tonu',
    titleRo: 'Я тону в твоих глазах',
    titleRu: 'Я тону в твоих глазах',
    difficultyRo: 'Piesa artistului · Bass real',
    difficultyRu: 'Песня автора · Настоящий бас',
    style: 'modern-bass',
    baseSpeed: 3.1,
    audioUrl: artistSongAsset.url,
    notes: [
      69, 72, 76, 74, 72, 69, 67, 64,
      65, 69, 72, 74, 72, 69, 65, 64,
      62, 65, 69, 72, 71, 69, 65, 62,
      64, 67, 71, 74, 76, 74, 71, 67,
      69, 72, 76, 79, 76, 74, 72, 69,
    ],
    bassNotes: [
      45, 45, 45, 45, 45, 45, 45, 45,
      41, 41, 41, 41, 41, 41, 41, 41,
      38, 38, 38, 38, 38, 38, 38, 38,
      40, 40, 40, 40, 40, 40, 40, 40,
      45, 45, 45, 45, 45, 45, 45, 45,
    ],
  },
  {
    id: 'neon-bass',
    titleRo: 'Neon Bass Drop',
    titleRu: 'Неоновый бас',
    difficultyRo: 'Bass Modern · Nivel 2',
    difficultyRu: 'Модерн Бас · Уровень 2',
    style: 'modern-bass',
    baseSpeed: 2.95,
    notes: [
      69, 72, 76, 72, 74, 72, 71, 69,
      65, 69, 72, 69, 74, 72, 69, 65,
      60, 64, 67, 72, 71, 67, 64, 60,
      67, 71, 74, 79, 76, 74, 71, 67,
      69, 72, 76, 81, 79, 76, 72, 69,
    ],
    bassNotes: [
      45, 45, 45, 45, 45, 45, 45, 45,
      41, 41, 41, 41, 41, 41, 41, 41,
      36, 36, 36, 36, 36, 36, 36, 36,
      43, 43, 43, 43, 43, 43, 43, 43,
      45, 45, 45, 45, 45, 45, 45, 45,
    ],
  },
  {
    id: 'ode-to-joy',
    titleRo: 'Oda Bucuriei',
    titleRu: 'Ода к радости',
    difficultyRo: 'Moderat · Nivel 3',
    difficultyRu: 'Средне · Уровень 3',
    style: 'classical',
    baseSpeed: 3.05,
    notes: [
      64, 64, 65, 67, 67, 65, 64, 62,
      60, 60, 62, 64, 64, 62, 62,
      64, 64, 65, 67, 67, 65, 64, 62,
      60, 60, 62, 64, 62, 60, 60,
      62, 62, 64, 60, 62, 64, 65, 64, 60,
    ],
  },
  {
    id: 'midnight-phonk',
    titleRo: 'Midnight Phonk',
    titleRu: 'Ночной фонк',
    difficultyRo: 'Phonk Bass · Nivel 4',
    difficultyRu: 'Фонк Бас · Уровень 4',
    style: 'phonk',
    baseSpeed: 3.25,
    notes: [
      64, 67, 71, 72, 71, 67, 64, 63,
      64, 67, 71, 76, 74, 71, 67, 64,
      60, 64, 67, 71, 67, 64, 60, 59,
      62, 66, 69, 74, 71, 69, 66, 62,
      64, 67, 71, 76, 79, 76, 71, 64,
    ],
    bassNotes: [
      40, 40, 40, 40, 40, 40, 40, 39,
      40, 40, 40, 40, 40, 40, 40, 40,
      36, 36, 36, 36, 36, 36, 36, 35,
      38, 38, 38, 38, 38, 38, 38, 38,
      40, 40, 40, 40, 40, 40, 40, 40,
    ],
  },
  {
    id: 'turkish-march',
    titleRo: 'Marșul Turcesc',
    titleRu: 'Турецкий марш',
    difficultyRo: 'Mediu · Nivel 5',
    difficultyRu: 'Сложнее · Уровень 5',
    style: 'classical',
    baseSpeed: 3.4,
    notes: [
      71, 69, 68, 69, 72, 74, 72, 71, 72, 76,
      77, 76, 75, 76, 83, 81, 80, 81, 83, 81, 80, 81, 84,
      81, 84, 79, 81, 83, 81, 79, 81, 83, 81, 79, 78, 76,
    ],
  },
  {
    id: 'tokyo-night-bass',
    titleRo: 'Tokyo Night Bass',
    titleRu: 'Токийский бас',
    difficultyRo: 'Trap Bass · Nivel 6',
    difficultyRu: 'Трэп Бас · Уровень 6',
    style: 'modern-bass',
    baseSpeed: 3.6,
    notes: [
      62, 65, 69, 70, 69, 65, 62, 61,
      62, 69, 74, 73, 74, 77, 74, 69,
      70, 74, 77, 74, 70, 69, 65, 62,
      67, 70, 74, 79, 77, 74, 70, 67,
      69, 73, 76, 81, 76, 73, 69, 62,
    ],
    bassNotes: [
      38, 38, 38, 38, 38, 38, 38, 37,
      38, 38, 38, 38, 38, 38, 38, 38,
      46, 46, 46, 46, 46, 46, 46, 46,
      43, 43, 43, 43, 43, 43, 43, 43,
      45, 45, 45, 45, 45, 45, 45, 38,
    ],
  },
  {
    id: 'canon-in-d',
    titleRo: 'Canon în Re',
    titleRu: 'Канон в ре мажоре',
    difficultyRo: 'Greu · Nivel 7',
    difficultyRu: 'Сложно · Уровень 7',
    style: 'classical',
    baseSpeed: 3.75,
    notes: [
      78, 76, 74, 73, 71, 69, 71, 73,
      74, 78, 81, 79, 78, 74, 78, 76,
      74, 71, 74, 73, 71, 69, 67, 69,
      71, 74, 76, 78, 79, 78, 76, 74,
      73, 74, 76, 78, 74, 76, 78, 81,
    ],
  },
  {
    id: 'cyber-pulse-edm',
    titleRo: 'Cyber Pulse EDM',
    titleRu: 'Кибер-пульс EDM',
    difficultyRo: 'EDM Bass · Nivel 8',
    difficultyRu: 'EDM Бас · Уровень 8',
    style: 'edm',
    baseSpeed: 3.95,
    notes: [
      66, 69, 73, 78, 76, 73, 69, 66,
      62, 66, 69, 74, 73, 69, 66, 62,
      69, 73, 76, 81, 78, 76, 73, 69,
      64, 68, 71, 76, 74, 71, 68, 64,
      66, 73, 78, 81, 78, 73, 69, 66,
    ],
    bassNotes: [
      42, 42, 42, 42, 42, 42, 42, 42,
      38, 38, 38, 38, 38, 38, 38, 38,
      45, 45, 45, 45, 45, 45, 45, 45,
      40, 40, 40, 40, 40, 40, 40, 40,
      42, 42, 42, 42, 42, 42, 42, 42,
    ],
  },
  {
    id: 'bumblebee',
    titleRo: 'Zborul Bondarului',
    titleRu: 'Полёт шмеля',
    difficultyRo: 'Foarte greu · Nivel 9',
    difficultyRu: 'Очень сложно · Уровень 9',
    style: 'classical',
    baseSpeed: 4.1,
    notes: [
      76, 75, 74, 73, 72, 71, 70, 69,
      76, 75, 74, 73, 72, 71, 72, 73,
      74, 73, 72, 71, 70, 69, 68, 69,
      70, 71, 72, 73, 74, 75, 76, 77,
      76, 75, 74, 73, 76, 75, 74, 73,
      72, 71, 70, 69,
    ],
  },
  {
    id: 'velvet-trap',
    titleRo: 'Velvet Trap',
    titleRu: 'Вельвет Трэп',
    difficultyRo: 'Phonk Bass · Nivel 10',
    difficultyRu: 'Фонк Бас · Уровень 10',
    style: 'phonk',
    baseSpeed: 4.3,
    notes: [
      60, 63, 67, 72, 70, 67, 63, 60,
      68, 72, 75, 72, 70, 68, 67, 63,
      65, 68, 72, 77, 75, 72, 68, 65,
      67, 70, 74, 79, 77, 74, 70, 67,
      72, 75, 79, 84, 79, 75, 72, 67,
    ],
    bassNotes: [
      36, 36, 36, 36, 36, 36, 36, 36,
      44, 44, 44, 44, 44, 44, 44, 44,
      41, 41, 41, 41, 41, 41, 41, 41,
      43, 43, 43, 43, 43, 43, 43, 43,
      36, 36, 36, 36, 36, 36, 36, 36,
    ],
  },
  {
    id: 'moonlight-presto',
    titleRo: 'Sonata Lunii · Presto',
    titleRu: 'Лунная соната · Престо',
    difficultyRo: 'Extrem · Nivel 11',
    difficultyRu: 'Экстрим · Уровень 11',
    style: 'classical',
    baseSpeed: 4.45,
    notes: [
      61, 64, 68, 73, 61, 64, 68, 73,
      62, 66, 69, 74, 62, 66, 69, 74,
      63, 66, 72, 75, 63, 66, 72, 75,
      64, 68, 73, 76, 68, 73, 76, 80,
      76, 73, 68, 64, 75, 72, 68, 63,
      73, 68, 64, 61,
    ],
  },
  {
    id: 'hyper-bass-rush',
    titleRo: 'Hyper Bass Rush',
    titleRu: 'Гипер-бас Раш',
    difficultyRo: 'Ultra Bass · Nivel 12',
    difficultyRu: 'Ультра Бас · Уровень 12',
    style: 'edm',
    baseSpeed: 4.75,
    notes: [
      67, 70, 74, 79, 77, 74, 70, 67,
      63, 67, 70, 75, 74, 70, 67, 63,
      65, 69, 72, 77, 75, 72, 69, 65,
      62, 66, 69, 74, 72, 69, 66, 62,
      67, 74, 79, 82, 79, 74, 70, 67,
    ],
    bassNotes: [
      43, 43, 43, 43, 43, 43, 43, 43,
      39, 39, 39, 39, 39, 39, 39, 39,
      41, 41, 41, 41, 41, 41, 41, 41,
      38, 38, 38, 38, 38, 38, 38, 38,
      43, 43, 43, 43, 43, 43, 43, 43,
    ],
  },
];

export function crownsForScore(score: number, songLength: number): number {
  if (songLength <= 0 || score <= 0) return 0;
  return Math.min(CROWNS_FOR_VOUCHER, Math.floor(score / songLength));
}

export function speedForProgress(baseSpeed: number, score: number, songLength: number): number {
  if (songLength <= 0) return baseSpeed;
  const completedLaps = Math.floor(score / songLength);
  const lapProgress = (score % songLength) / songLength;
  const multiplier = 1 + completedLaps * 0.45 + lapProgress * 0.2;
  return Number((baseSpeed * Math.min(multiplier, 4.5)).toFixed(3));
}

export function trophiesForScore(score: number, songLength: number): number {
  if (songLength <= 0 || score <= 0) return 0;
  return Math.max(0, Math.floor(score / songLength) - CROWNS_FOR_VOUCHER);
}

export function isWeeklyVoucherWon(score: number, songLength: number): boolean {
  return crownsForScore(score, songLength) >= CROWNS_FOR_VOUCHER;
}

export function nextSongIndex(currentIndex: number): number {
  return (currentIndex + 1) % PIANO_SONGS.length;
}