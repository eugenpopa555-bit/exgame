import { STUDIO, STUDIO_IDS, type StudioId } from './ex-ai-studio';

/** UI-only aliases reuse the existing chat tools; they are not new server modes. */
export const TOOL_IDS = [...STUDIO_IDS, 'maps', 'document'] as const;
export type ToolId = (typeof TOOL_IDS)[number];
type Three = [string, string, string];
export const TOOL_NAMES: Record<ToolId, Three> = {
  general: ['EX AI', 'EX AI', 'EX AI'], school: ['Școală', 'Учёба', 'School'],
  sport: ['Sport', 'Спорт', 'Sport'], computer: ['Computer', 'Компьютер', 'Computer'],
  music: ['Muzică', 'Музыка', 'Music'], gaming: ['Jocuri', 'Игры', 'Gaming'],
  developer: ['Coduri', 'Код', 'Code'], creative: ['Imagini', 'Изображения', 'Images'],
  video: ['Video', 'Видео', 'Video'], calendar: ['Calendar', 'Календарь', 'Calendar'],
  maps: ['Hărți', 'Карты', 'Maps'], document: ['Documente', 'Документы', 'Documents'],
};
export function parseTool(value: unknown): ToolId | null { return typeof value === 'string' && (TOOL_IDS as readonly string[]).includes(value) ? value as ToolId : null; }
export function toolName(id: ToolId, lang: 'ro' | 'ru' | 'en') { return TOOL_NAMES[id][lang === 'ru' ? 1 : lang === 'en' ? 2 : 0]; }
export function toolHint(id: ToolId, lang: 'ro' | 'ru' | 'en') {
  const hints: Three = id === 'maps' ? ['Adrese și trasee în chat', 'Адреса и маршруты в чате', 'Addresses and routes in chat']
    : id === 'document' ? ['PDF, Word, Excel și PowerPoint în chat', 'PDF, Word, Excel и PowerPoint в чате', 'PDF, Word, Excel and PowerPoint in chat'] : STUDIO[id].hint;
  return hints[lang === 'ru' ? 1 : lang === 'en' ? 2 : 0];
}
const normal = (text: string) => text.toLowerCase().normalize('NFC').replace(/[ăâ]/gu, 'a').replace(/î/gu, 'i').replace(/[șş]/gu, 's').replace(/[țţ]/gu, 't').slice(0, 12_000);
const words = (text: string, pattern: string) => new RegExp(`(?:^|[^\\p{L}\\p{N}])(?:${pattern})(?=$|[^\\p{L}\\p{N}])`, 'u').test(text);
/** Explicit creation only: watching/social links must never accidentally start a paid video job. */
export function wantsVideoCreation(text: string) {
  const t = normal(text);
  if (/https?:\/\//u.test(t) || words(t, 'nu|not|dont|не')) return false;
  return words(t, 'video|videou|videouri|videoclip(?:uri)?|clip|animation|animatie|видео|видеоролик|ролик|анимаци[яю]')
    && words(t, 'creeaza|creaza|genereaza|fa(?:-mi)?|anima|transforma|create|generate|make|animate|сделай|создай|сгенерируй|оживи');
}
/** Conservative local hints. Unknown/ambiguous text stays with the universal assistant. */
export function detectTool(text: string): ToolId | null {
  const t = normal(text);
  if (t.trim().length < 3) return null;
  if (words(t, 'memento|reaminteste(?:-mi)?|aminteste(?:-mi)?|eveniment|calendar|ziua de nastere|remind(?:er)?|appointment|birthday|event|напомни|напоминани[ея]|календарь|день рождения|событи[ея]|встреча')) return 'calendar';
  if (words(t, 'pdf|document(?:e)?|word|excel|powerpoint|pptx|docx|xlsx|документ(?:ы)?|презентаци[яю]')) return 'document';
  if (words(t, 'adresa|traseu|harta|harti|navigatie|route|directions|address|maps?|маршрут|адрес|карт[ауы]|навигация')) return 'maps';
  if (wantsVideoCreation(text) || words(t, 'video|videou|videouri|videoclip(?:uri)?|youtube|tiktok|видео|ролик')) return 'video';
  if (words(t, 'imagine|imagini|poza|poze|logo|deseneaza|image|picture|photo|draw|изображени[ея]|картинк[ауи]|фото|нарисуй|логотип')) return 'creative';
  if (words(t, 'cod(?:uri)?|programare|python|javascript|typescript|html|css|react|coding|code|function|код|программировани[ея]')) return 'developer';
  if (words(t, 'free fire|pubg|minecraft|fortnite|gaming|joc(?:uri)?|games?|игр[ауые]|гейминг')) return 'gaming';
  if (words(t, 'fotbal|meci(?:uri)?|echip[ae]|sport|antrenament|football|soccer|match(?:es)?|teams?|workout|футбол|матч(?:и)?|команд[ауы]|спорт|тренировк[ауи]')) return 'sport';
  if (words(t, 'melodi[aei]|melodii|muzica|artist(?:i)?|cantaret|versuri|acorduri|music|songs?|lyrics|singer|artist|музык[ауи]|песн[яию]|песни|исполнитель|артист')) return 'music';
  if (words(t, 'tema|lecti[aei]|lectii|scoala|matematica|formula|homework|lesson|school|math|домашн(?:ее|яя)|урок(?:ом|и|а)?|школа|формул[ауы]|математик[ау]')) return 'school';
  if (words(t, 'computer|calculator|windows|macos|linux|android|iphone|telefon|laptop|компьютер|телефон|ноутбук')) return 'computer';
  return null;
}
export function selectedTool(text: string, manual: ToolId | null, automatic: boolean): ToolId {
  return manual ?? (automatic ? detectTool(text) : null) ?? 'general';
}
/** Existing universal tools handle maps/docs/calendar and video analysis. */
export function requestMode(tool: ToolId, text: string, manual: ToolId | null): StudioId {
  if (tool === 'maps' || tool === 'document' || tool === 'calendar') return 'general';
  if (tool === 'video' && manual !== 'video' && !wantsVideoCreation(text)) return 'general';
  return tool;
}
