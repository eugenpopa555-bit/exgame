/** EX AI start cards: a rotating set of three, ordered by what the player asked about before. */
export type AiTopic = 'music' | 'movies' | 'freefire' | 'phone' | 'image' | 'photo' | 'anime' | 'games';
/** [icon, title, hint, prompt]; an empty prompt opens the attach menu. */
export type AiIdea = { topic: AiTopic; icon: string; title: string; hint: string; prompt: string };

const TOPIC_WORDS: Record<AiTopic, string[]> = {
  music: ['muzic', 'piesă', 'piesa', 'piese', 'cântec', 'cantec', 'melodi', 'song', 'rap', 'музык', 'песн', 'трек', 'песен', 'спотифай', 'spotify'],
  movies: ['film', 'serial', 'movie', 'netflix', 'фильм', 'сериал', 'кино', 'мультфильм'],
  freefire: ['free fire', 'freefire', 'ff ', 'sensi', 'senzitiv', 'sensibil', 'headshot', 'hud', 'фри фаер', 'чувствит', 'хедшот', 'garena'],
  phone: ['telefon', 'iphone', 'samsung', 'xiaomi', 'redmi', 'poco', 'dpi', 'fps', 'baterie', 'телефон', 'айфон', 'батаре'],
  image: ['generează', 'genereaza', 'desenează', 'deseneaza', 'imagine', 'poză cu', 'нарисуй', 'картинк', 'изображен', 'logo', 'лого'],
  photo: ['analizează', 'analizeaza', 'ce e în poz', 'разбери', 'что на фото'],
  anime: ['anime', 'naruto', 'itachi', 'аниме', 'наруто'],
  games: ['joc', 'jocuri', 'game', 'pubg', 'minecraft', 'roblox', 'игр', 'майнкрафт'],
};

/** Counts how often each topic appears in the player's own earlier questions (most recent first is fine). */
export function aiInterests(questions: string[]): AiTopic[] {
  const score = new Map<AiTopic, number>();
  for (const raw of questions) {
    const text = ` ${raw.toLowerCase()} `;
    for (const [topic, words] of Object.entries(TOPIC_WORDS) as [AiTopic, string[]][]) {
      if (words.some((word) => text.includes(word))) score.set(topic, (score.get(topic) ?? 0) + 1);
    }
  }
  return [...score.entries()].sort((a, b) => b[1] - a[1]).map(([topic]) => topic);
}

/** Phone name from a saved FF SENSI profile, e.g. "Xiaomi Redmi Note 12"; empty when unknown. */
export function aiPhoneName(device: unknown): string {
  if (!device || typeof device !== 'object') return '';
  const d = device as Record<string, unknown>;
  const brand = typeof d['brand'] === 'string' ? d['brand'].trim() : '';
  const model = typeof d['model'] === 'string' ? d['model'].trim() : '';
  const name = model.toLowerCase().startsWith(brand.toLowerCase()) ? model : `${brand} ${model}`.trim();
  return name.replace(/[^\p{L}\p{N} .+()-]/gu, '').slice(0, 40).trim();
}

export function aiIdeaCards(ru: boolean, phone: string): AiIdea[] {
  const p = phone || (ru ? 'моего телефона' : 'telefonul meu');
  return ru ? [
    { topic: 'image', icon: '🎨', title: 'Нарисуй картинку', hint: 'Опиши, что хочешь увидеть, и я создам изображение', prompt: 'Нарисуй ' },
    { topic: 'phone', icon: '📱', title: phone ? `Настройки для ${phone}` : 'Настройки под мой телефон', hint: 'Найду на YouTube чувствительность Free Fire под твой телефон', prompt: `Найди на YouTube лучшие настройки и чувствительность Free Fire для ${p}` },
    { topic: 'music', icon: '🎧', title: 'Послушай эту песню', hint: 'Популярный русский трек — может, понравится', prompt: 'Посоветуй одну популярную русскую песню, которая может мне понравиться, и дай ссылку на YouTube' },
    { topic: 'movies', icon: '🎬', title: 'Посоветуй 3 фильма', hint: 'Боевики, комедии или ужасы — на вечер', prompt: 'Посоветуй 3 хороших фильма на вечер с коротким описанием и трейлером на YouTube' },
    { topic: 'freefire', icon: '🎯', title: 'Советы для Free Fire', hint: 'Чувствительность, тактика и настройки', prompt: 'Дай советы, как лучше играть в Free Fire' },
    { topic: 'music', icon: '🎵', title: 'Посоветуй 5 песен', hint: 'Подборка треков для игры и настроения', prompt: 'Посоветуй 5 песен для игры в Free Fire со ссылками на YouTube' },
    { topic: 'photo', icon: '📸', title: 'Разбери фото', hint: 'Нажми + и отправь фото или файл — объясню, что на нём', prompt: '' },
    { topic: 'movies', icon: '🍿', title: 'Сериал на выходные', hint: 'Найду сериал, который затянет', prompt: 'Посоветуй 3 популярных сериала с трейлерами на YouTube' },
    { topic: 'anime', icon: '🍥', title: 'Аниме для тебя', hint: 'Подборка аниме, похожих на любимые', prompt: 'Посоветуй 3 крутых аниме с коротким описанием' },
    { topic: 'freefire', icon: '🔥', title: 'Новости Free Fire', hint: 'Последнее обновление и новые события', prompt: 'Что нового в последнем обновлении Free Fire? Найди в интернете' },
    { topic: 'games', icon: '🎮', title: 'Похожие игры', hint: 'Игры на телефон, если любишь Free Fire', prompt: 'Посоветуй 5 мобильных игр, похожих на Free Fire' },
    { topic: 'image', icon: '🖼️', title: 'Аватар для профиля', hint: 'Создам картинку в стиле Free Fire', prompt: 'Нарисуй аватар в стиле Free Fire с моим ником' },
  ] : [
    { topic: 'image', icon: '🎨', title: 'Generează o imagine', hint: 'Descrie ce vrei să vezi și o creez pe loc', prompt: 'Generează o imagine cu ' },
    { topic: 'phone', icon: '📱', title: phone ? `Setări pentru ${phone}` : 'Setări pentru telefonul meu', hint: 'Caut pe YouTube sensibilitatea Free Fire pentru telefonul tău', prompt: `Caută pe YouTube cele mai bune setări și sensibilitate Free Fire pentru ${p}` },
    { topic: 'music', icon: '🎧', title: 'Ascultă piesa asta', hint: 'O piesă rusească populară, poate îți place', prompt: 'Recomandă-mi o piesă rusească populară care mi-ar putea plăcea, cu link pe YouTube' },
    { topic: 'movies', icon: '🎬', title: 'Recomandă-mi 3 filme', hint: 'Acțiune, comedie sau groază, pentru diseară', prompt: 'Recomandă-mi 3 filme bune pentru diseară, cu o descriere scurtă și trailer pe YouTube' },
    { topic: 'freefire', icon: '🎯', title: 'Sfaturi pentru Free Fire', hint: 'Sensibilitate, tactici și setări', prompt: 'Dă-mi sfaturi ca să joc mai bine Free Fire' },
    { topic: 'music', icon: '🎵', title: 'Recomandă-mi 5 piese', hint: 'Muzică pentru joc și pentru stare bună', prompt: 'Recomandă-mi 5 piese bune pentru jucat Free Fire, cu linkuri pe YouTube' },
    { topic: 'photo', icon: '📸', title: 'Analizează o poză', hint: 'Apasă + și trimite o poză sau un fișier, îți explic ce e în ea', prompt: '' },
    { topic: 'movies', icon: '🍿', title: 'Serial pentru weekend', hint: 'Găsesc un serial care te prinde', prompt: 'Recomandă-mi 3 seriale populare, cu trailer pe YouTube' },
    { topic: 'anime', icon: '🍥', title: 'Anime pentru tine', hint: 'Anime-uri ca cele preferate', prompt: 'Recomandă-mi 3 anime-uri tari, cu o descriere scurtă' },
    { topic: 'freefire', icon: '🔥', title: 'Noutăți Free Fire', hint: 'Ultima actualizare și evenimentele noi', prompt: 'Ce e nou în ultima actualizare Free Fire? Caută pe internet' },
    { topic: 'games', icon: '🎮', title: 'Jocuri asemănătoare', hint: 'Jocuri de telefon dacă îți place Free Fire', prompt: 'Recomandă-mi 5 jocuri de telefon asemănătoare cu Free Fire' },
    { topic: 'image', icon: '🖼️', title: 'Avatar pentru profil', hint: 'Îți creez o imagine în stil Free Fire', prompt: 'Generează un avatar în stil Free Fire cu numele meu' },
  ];
}

/**
 * Sets of three cards shown one after another. When the player has favourite topics,
 * every set opens with a card from them (rotating through the favourites); the other
 * slots cycle through the remaining cards. Never repeats a card inside one set.
 */
export function aiIdeaSets(cards: AiIdea[], interests: AiTopic[], size = 3): AiIdea[][] {
  if (!cards.length) return [];
  const liked = interests.flatMap((topic) => cards.filter((card) => card.topic === topic)).slice(0, 6);
  const rest = cards.filter((card) => !liked.includes(card));
  const others = rest.length ? rest : cards;
  const count = Math.ceil(cards.length / size) + (liked.length ? 1 : 0);
  const sets: AiIdea[][] = [];
  let cursor = 0;
  for (let i = 0; i < count; i++) {
    const set: AiIdea[] = [];
    if (liked.length) set.push(liked[i % liked.length]!);
    for (let guard = 0; set.length < Math.min(size, cards.length) && guard < others.length * 2 + cards.length; guard++) {
      const card = others[cursor++ % others.length]!;
      if (!set.includes(card)) set.push(card);
      if (guard >= others.length) { const extra = cards.find((c) => !set.includes(c)); if (extra) set.push(extra); }
    }
    sets.push(set);
  }
  return sets;
}

/** Official logo a start card shows: the game's own mark for Free Fire ideas, otherwise the platform its prompt searches on; none for plain chat ideas. */
export function aiIdeaBrand(idea: Pick<AiIdea, 'topic' | 'prompt'>): 'freefire' | 'youtube' | 'google' | null {
  if (idea.topic === 'freefire') return 'freefire';
  const text = idea.prompt.toLowerCase();
  if (text.includes('youtube')) return 'youtube';
  if (text.includes('internet') || text.includes('интернет')) return 'google';
  return null;
}
