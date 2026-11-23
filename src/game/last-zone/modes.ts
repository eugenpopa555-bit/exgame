export type LastZoneModeId =
  | 'battle-royale'
  | 'ranked'
  | 'clash-squad'
  | 'duel-1v1'
  | 'duo-2v2'
  | 'training'
  | 'custom';

export type SquadSize = 'solo' | 'duo' | 'squad';

export interface LastZoneMode {
  id: LastZoneModeId;
  category: 'official' | 'custom';
  featured?: boolean;
  titleRo: string;
  titleRu: string;
  subtitleRo: string;
  subtitleRu: string;
  mapRo: string;
  mapRu: string;
  squads: SquadSize[];
  minPlayers: number;
  maxPlayers: number;
  offlineReady?: boolean;
  accent: 'gold' | 'violet' | 'cyan' | 'rose';
}

export const LAST_ZONE_MODES: LastZoneMode[] = [
  {
    id: 'ranked',
    category: 'official',
    featured: true,
    titleRo: 'ARENA FURTUNII · RANKED',
    titleRu: 'ШТОРМОВАЯ АРЕНА · РЕЙТИНГ',
    subtitleRo: 'Hărți aleatorii · Clasament',
    subtitleRu: 'Случайные карты · Рейтинг',
    mapRo: 'Insula Furtunii',
    mapRu: 'Штормовой остров',
    squads: ['solo', 'duo', 'squad'],
    minPlayers: 2,
    maxPlayers: 20,
    accent: 'violet',
  },
  {
    id: 'battle-royale',
    category: 'official',
    titleRo: 'BATTLE ROYALE',
    titleRu: 'КОРОЛЕВСКАЯ БИТВА',
    subtitleRo: 'Hartă aleatorie · Zona finală',
    subtitleRu: 'Случайная карта · Последняя зона',
    mapRo: 'Insula Last Zone',
    mapRu: 'Остров Last Zone',
    squads: ['solo', 'duo', 'squad'],
    minPlayers: 2,
    maxPlayers: 24,
    accent: 'gold',
  },
  {
    id: 'clash-squad',
    category: 'official',
    titleRo: 'CLASH SQUAD',
    titleRu: 'БИТВА ОТРЯДОВ',
    subtitleRo: '4 vs 4 · Runde rapide',
    subtitleRu: '4 на 4 · Быстрые раунды',
    mapRo: 'Arena Centrală',
    mapRu: 'Центральная арена',
    squads: ['squad'],
    minPlayers: 2,
    maxPlayers: 8,
    accent: 'cyan',
  },
  {
    id: 'duel-1v1',
    category: 'official',
    titleRo: 'DUEL 1 VS 1',
    titleRu: 'УЛЬТИМАТУМ 1 VS 1',
    subtitleRo: 'Cușca de oțel · Duel rapid',
    subtitleRu: 'Стальная клетка · Быстрая дуэль',
    mapRo: 'Cușca de Oțel',
    mapRu: 'Стальная клетка',
    squads: ['solo'],
    minPlayers: 2,
    maxPlayers: 2,
    accent: 'rose',
  },
  {
    id: 'duo-2v2',
    category: 'official',
    titleRo: 'LUPTĂ 2 VS 2',
    titleRu: 'БОЙ 2 VS 2',
    subtitleRo: 'Echipe de 2 · Tactici',
    subtitleRu: 'Команды по 2 · Тактика',
    mapRo: 'Baza de Nord',
    mapRu: 'Северная база',
    squads: ['duo'],
    minPlayers: 2,
    maxPlayers: 4,
    accent: 'cyan',
  },
  {
    id: 'training',
    category: 'official',
    titleRo: 'ANTRENAMENT',
    titleRu: 'ТРЕНИРОВКА',
    subtitleRo: 'Ținte · Arme · Offline',
    subtitleRu: 'Мишени · Оружие · Офлайн',
    mapRo: 'Poligon EX',
    mapRu: 'Полигон EX',
    squads: ['solo'],
    minPlayers: 1,
    maxPlayers: 1,
    offlineReady: true,
    accent: 'gold',
  },
  {
    id: 'custom',
    category: 'custom',
    titleRo: 'MECI PERSONALIZAT',
    titleRu: 'ПОЛЬЗОВАТЕЛЬСКАЯ ИГРА',
    subtitleRo: 'Cameră cu prieteni și clan',
    subtitleRu: 'Комната с друзьями и кланом',
    mapRo: 'Insula Last Zone',
    mapRu: 'Остров Last Zone',
    squads: ['solo', 'duo', 'squad'],
    minPlayers: 2,
    maxPlayers: 16,
    accent: 'violet',
  },
];

export function getLastZoneMode(id: LastZoneModeId): LastZoneMode {
  return LAST_ZONE_MODES.find((m) => m.id === id) ?? LAST_ZONE_MODES[1]!;
}

export interface LastZoneSettings {
  sensitivityGeneral: number;
  sensitivityX: number;
  sensitivityY: number;
  sensitivityRedDot: number;
  sensitivity2x: number;
  sensitivity4x: number;
  sensitivitySniper: number;
  graphics: 'low' | 'medium' | 'high';
  autoSprint: boolean;
  soundEnabled: boolean;
  soundVolume: number;
}

export const DEFAULT_LAST_ZONE_SETTINGS: LastZoneSettings = {
  sensitivityGeneral: 65,
  sensitivityX: 60,
  sensitivityY: 55,
  sensitivityRedDot: 55,
  sensitivity2x: 45,
  sensitivity4x: 35,
  sensitivitySniper: 25,
  graphics: 'medium',
  autoSprint: true,
  soundEnabled: true,
  soundVolume: 80,
};

const SETTINGS_KEY = 'exg-last-zone-settings-v1';

export function loadLastZoneSettings(userId?: string | null): LastZoneSettings {
  if (typeof window === 'undefined') return DEFAULT_LAST_ZONE_SETTINGS;
  try {
    const raw = window.localStorage.getItem(`${SETTINGS_KEY}:${userId ?? 'guest'}`);
    if (!raw) return DEFAULT_LAST_ZONE_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<LastZoneSettings>;
    return { ...DEFAULT_LAST_ZONE_SETTINGS, ...parsed };
  } catch {
    return DEFAULT_LAST_ZONE_SETTINGS;
  }
}

export function saveLastZoneSettings(userId: string | null | undefined, next: LastZoneSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${SETTINGS_KEY}:${userId ?? 'guest'}`, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
}