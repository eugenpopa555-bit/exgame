export interface PianoSong {
  id: string;
  titleRo: string;
  titleRu: string;
  difficultyRo: string;
  difficultyRu: string;
  baseSpeed: number; // tiles per second
  notes: number[]; // MIDI note numbers
}

export const CROWNS_FOR_VOUCHER = 3;

export const PIANO_SONGS: PianoSong[] = [
  {
    id: 'fur-elise',
    titleRo: 'Für Elise',
    titleRu: 'К Элизе',
    difficultyRo: 'Ușor · Nivel 1',
    difficultyRu: 'Легко · Уровень 1',
    baseSpeed: 2.7,
    notes: [
      76, 75, 76, 75, 76, 71, 74, 72, 69,
      60, 64, 69, 71, 64, 68, 71, 72,
      64, 76, 75, 76, 75, 76, 71, 74, 72, 69,
      60, 64, 69, 71, 64, 72, 71, 69,
    ],
  },
  {
    id: 'ode-to-joy',
    titleRo: 'Oda Bucuriei',
    titleRu: 'Ода к радости',
    difficultyRo: 'Moderat · Nivel 2',
    difficultyRu: 'Средне · Уровень 2',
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
    id: 'turkish-march',
    titleRo: 'Marșul Turcesc',
    titleRu: 'Турецкий марш',
    difficultyRo: 'Mediu · Nivel 3',
    difficultyRu: 'Сложнее · Уровень 3',
    baseSpeed: 3.4,
    notes: [
      71, 69, 68, 69, 72, 74, 72, 71, 72, 76,
      77, 76, 75, 76, 83, 81, 80, 81, 83, 81, 80, 81, 84,
      81, 84, 79, 81, 83, 81, 79, 81, 83, 81, 79, 78, 76,
    ],
  },
  {
    id: 'canon-in-d',
    titleRo: 'Canon în Re',
    titleRu: 'Канон в ре мажоре',
    difficultyRo: 'Greu · Nivel 4',
    difficultyRu: 'Сложно · Уровень 4',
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
    id: 'bumblebee',
    titleRo: 'Zborul Bondarului',
    titleRu: 'Полёт шмеля',
    difficultyRo: 'Foarte greu · Nivel 5',
    difficultyRu: 'Очень сложно · Уровень 5',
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
    id: 'moonlight-presto',
    titleRo: 'Sonata Lunii · Presto',
    titleRu: 'Лунная соната · Престо',
    difficultyRo: 'Extrem · Nivel 6',
    difficultyRu: 'Экстрим · Уровень 6',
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