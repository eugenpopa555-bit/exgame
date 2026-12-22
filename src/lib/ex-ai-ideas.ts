/** EX AI start cards: a rotating set of three, ordered by what the player asked about before. */
export type AiTopic = 'music' | 'movies' | 'freefire' | 'phone' | 'image' | 'photo' | 'anime' | 'games' | 'life';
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
  life: ['rețet', 'retet', 'recipe', 'рецепт', 'tradu', 'translate', 'перевед', 'temă', 'homework', 'домашн', 'antrenament', 'workout', 'трениров'],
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

export type AiLang = 'ro' | 'ru' | 'en';
/** What the EX AI Android app tells its own page about the phone: its name and the games installed on it. */
export type AiPhoneFacts = { name: string; games: string[] };

const cleanName = (value: unknown, max: number) => (typeof value === 'string' ? value.replace(/[^\p{L}\p{N} .+:&'-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, max).trim() : '');

/** Reads the app's phone note; anything unexpected becomes "unknown phone, no games". Names are trimmed to plain words because they end up in a suggested question. */
export function aiPhoneFacts(raw: unknown): AiPhoneFacts {
  if (!raw || typeof raw !== 'object') return { name: '', games: [] };
  const d = raw as Record<string, unknown>;
  const brand = cleanName(d['brand'], 20), model = cleanName(d['model'], 30);
  const name = aiPhoneName({ brand: brand ? brand[0]!.toUpperCase() + brand.slice(1) : '', model });
  const list = Array.isArray(d['games']) ? d['games'] : [];
  const games = [...new Set(list.map((item) => cleanName(item, 30)).filter((item) => item.length > 1))].slice(0, 8);
  return { name, games };
}

/**
 * Start cards of the separate EX AI app: everyday ideas in the page language, not tied to one game.
 * When the app reports the phone, the phone card names it and the game cards use the games found on it.
 */
export function aiAccountIdeaCards(lang: AiLang, phone: AiPhoneFacts): AiIdea[] {
  const L = (ro: string, ru: string, en: string) => (lang === 'ru' ? ru : lang === 'en' ? en : ro);
  const [first, second] = phone.games;
  const mine = phone.games.slice(0, 6).join(', ');
  const p = phone.name;
  const cards: AiIdea[] = [
    { topic: 'image', icon: '🎨', title: L('Generează o imagine', 'Нарисуй картинку', 'Create a picture'), hint: L('Descrie ce vrei să vezi și o creez pe loc', 'Опиши, что хочешь увидеть, и я создам изображение', 'Describe what you want to see and I make it'), prompt: L('Generează o imagine cu ', 'Нарисуй ', 'Create a picture of ') },
    first
      ? { topic: 'games', icon: '🎮', title: L(`Sfaturi pentru ${first}`, `Советы для ${first}`, `Tips for ${first}`), hint: L('Am văzut jocul pe telefonul tău', 'Я вижу эту игру на твоём телефоне', 'I found this game on your phone'), prompt: L(`Dă-mi cele mai bune sfaturi ca să joc mai bine ${first}`, `Дай лучшие советы, как лучше играть в ${first}`, `Give me the best tips to play ${first} better`) }
      : { topic: 'games', icon: '🎮', title: L('Jocuri pentru telefon', 'Игры на телефон', 'Games for your phone'), hint: L('Cinci jocuri bune de încercat', 'Пять хороших игр, которые стоит попробовать', 'Five good games worth trying'), prompt: L(`Recomandă-mi 5 jocuri bune de telefon${p ? ` care merg bine pe ${p}` : ''}`, `Посоветуй 5 хороших мобильных игр${p ? `, которые хорошо идут на ${p}` : ''}`, `Recommend 5 good phone games${p ? ` that run well on ${p}` : ''}`) },
    { topic: 'movies', icon: '🎬', title: L('Recomandă-mi 3 filme', 'Посоветуй 3 фильма', 'Recommend 3 films'), hint: L('Acțiune, comedie sau groază, pentru diseară', 'Боевики, комедии или ужасы — на вечер', 'Action, comedy or horror for tonight'), prompt: L('Recomandă-mi 3 filme bune pentru diseară, cu o descriere scurtă și trailer pe YouTube', 'Посоветуй 3 хороших фильма на вечер с коротким описанием и трейлером на YouTube', 'Recommend 3 good films for tonight, with a short description and a trailer on YouTube') },
    { topic: 'phone', icon: '📱', title: p ? L(`Sfaturi pentru ${p}`, `Советы для ${p}`, `Tips for ${p}`) : L('Telefon mai rapid', 'Телефон быстрее', 'A faster phone'), hint: L('Viteză, baterie și setări utile', 'Скорость, батарея и полезные настройки', 'Speed, battery and useful settings'), prompt: L(`Dă-mi sfaturi ca ${p || 'telefonul meu'} să meargă mai repede și să țină bateria mai mult`, `Дай советы, чтобы ${p || 'мой телефон'} работал быстрее и дольше держал батарею`, `Give me tips to make ${p || 'my phone'} faster and its battery last longer`) },
    { topic: 'photo', icon: '📸', title: L('Analizează o poză', 'Разбери фото', 'Explain a photo'), hint: L('Apasă + și trimite o poză sau un fișier, îți explic ce e în ea', 'Нажми + и отправь фото или файл — объясню, что на нём', 'Tap + and send a photo or a file, I explain what is in it'), prompt: '' },
    { topic: 'music', icon: '🎵', title: L('Recomandă-mi 5 piese', 'Посоветуй 5 песен', 'Recommend 5 songs'), hint: L('Muzică pentru o stare bună', 'Музыка для хорошего настроения', 'Music for a good mood'), prompt: L('Recomandă-mi 5 piese bune, cu linkuri pe YouTube', 'Посоветуй 5 хороших песен со ссылками на YouTube', 'Recommend 5 good songs, with YouTube links') },
    { topic: 'life', icon: '📚', title: L('Ajutor la teme', 'Помощь с уроками', 'Help with homework'), hint: L('Scrie exercițiul și ți-l explic pas cu pas', 'Напиши задание — объясню шаг за шагом', 'Write the exercise and I explain it step by step'), prompt: L('Explică-mi pas cu pas: ', 'Объясни шаг за шагом: ', 'Explain step by step: ') },
    ...(first ? [{ topic: 'games' as const, icon: '🕹️', title: L('Jocuri noi pentru tine', 'Новые игры для тебя', 'New games for you'), hint: L('După jocurile pe care le ai în telefon', 'По играм, которые есть в твоём телефоне', 'Based on the games on your phone'), prompt: L(`Am aceste jocuri în telefon: ${mine}. Recomandă-mi 5 jocuri noi care mi-ar plăcea`, `У меня в телефоне эти игры: ${mine}. Посоветуй 5 новых игр, которые мне понравятся`, `I have these games on my phone: ${mine}. Recommend 5 new games I would like`) }] : []),
    { topic: 'life', icon: '🍳', title: L('Rețetă pentru azi', 'Рецепт на сегодня', 'A recipe for today'), hint: L('Ceva simplu, din ce ai în casă', 'Что-то простое из того, что есть дома', 'Something simple from what you have at home'), prompt: L('Dă-mi o rețetă simplă și rapidă cu ', 'Дай простой и быстрый рецепт из ', 'Give me a simple, quick recipe with ') },
    { topic: 'movies', icon: '🍿', title: L('Serial pentru weekend', 'Сериал на выходные', 'A series for the weekend'), hint: L('Găsesc un serial care te prinde', 'Найду сериал, который затянет', 'I find a series that hooks you'), prompt: L('Recomandă-mi 3 seriale populare, cu trailer pe YouTube', 'Посоветуй 3 популярных сериала с трейлерами на YouTube', 'Recommend 3 popular series, with trailers on YouTube') },
    { topic: 'life', icon: '🌍', title: L('Tradu un text', 'Переведи текст', 'Translate a text'), hint: L('În orice limbă, cu explicații', 'На любой язык, с пояснениями', 'Into any language, with explanations'), prompt: L('Tradu în engleză: ', 'Переведи на английский: ', 'Translate into Spanish: ') },
    { topic: 'life', icon: '📰', title: L('Ce e nou azi', 'Что нового сегодня', 'What is new today'), hint: L('Tehnologie și jocuri, caut pe internet', 'Технологии и игры — ищу в интернете', 'Tech and games, I search the internet'), prompt: L('Care sunt cele mai importante noutăți de azi din tehnologie și jocuri? Caută pe internet', 'Какие сегодня главные новости технологий и игр? Найди в интернете', 'What are today’s most important tech and gaming news? Search the internet') },
    ...(second ? [{ topic: 'games' as const, icon: '🔥', title: L(`Noutăți ${second}`, `Новости ${second}`, `${second} news`), hint: L('Ultima actualizare și evenimentele noi', 'Последнее обновление и новые события', 'The latest update and new events'), prompt: L(`Ce e nou în ultima actualizare ${second}? Caută pe internet`, `Что нового в последнем обновлении ${second}? Найди в интернете`, `What is new in the latest ${second} update? Search the internet`) }] : []),
    { topic: 'life', icon: '✍️', title: L('Scrie un mesaj', 'Напиши сообщение', 'Write a message'), hint: L('O urare, o descriere sau un răspuns', 'Поздравление, подпись или ответ', 'A greeting, a caption or a reply'), prompt: L('Scrie un mesaj scurt pentru ', 'Напиши короткое сообщение для ', 'Write a short message for ') },
    { topic: 'anime', icon: '🍥', title: L('Anime pentru tine', 'Аниме для тебя', 'Anime for you'), hint: L('Trei anime-uri care merită văzute', 'Три аниме, которые стоит посмотреть', 'Three anime worth watching'), prompt: L('Recomandă-mi 3 anime-uri tari, cu o descriere scurtă', 'Посоветуй 3 крутых аниме с коротким описанием', 'Recommend 3 great anime, with a short description') },
    { topic: 'life', icon: '💪', title: L('Antrenament de 10 minute', 'Тренировка на 10 минут', 'A 10-minute workout'), hint: L('Acasă, fără aparate', 'Дома, без тренажёров', 'At home, no equipment'), prompt: L('Fă-mi un antrenament de 10 minute pentru acasă, fără aparate', 'Составь тренировку на 10 минут для дома, без тренажёров', 'Make me a 10-minute home workout with no equipment') },
  ];
  return cards;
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
