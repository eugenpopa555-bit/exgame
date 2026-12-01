import sunrise from '@/assets/telegram-morning-sunrise.jpg.asset.json';
import flowers from '@/assets/telegram-morning-flowers.jpg.asset.json';
import mountains from '@/assets/telegram-morning-mountains.jpg.asset.json';

type GreetingKind = 'morning' | 'day' | 'evening';
const wishes: Record<GreetingKind, ReadonlyArray<readonly [string, string]>> = {
  morning: [
    ['☀️ Bună dimineața! Să ai o zi cu zâmbete, energie și oameni dragi aproape.', '☀️ Доброе утро! Пусть день подарит улыбки, силы и тепло близких.'],
    ['🌷 O dimineață frumoasă! Îți dorim liniște în suflet și bucurii mici la fiecare pas.', '🌷 Прекрасного утра! Желаем душевного спокойствия и маленьких радостей на каждом шагу.'],
    ['☕ Bună dimineața! Cafeaua să fie bună, gândurile senine și ziua pe placul tău.', '☕ Доброе утро! Пусть кофе будет вкусным, мысли ясными, а день — приятным.'],
    ['🌅 Un nou răsărit, un nou început! Să ai curaj pentru tot ce ți-ai propus astăzi.', '🌅 Новый рассвет — новое начало! Пусть хватит смелости на всё задуманное сегодня.'],
    ['❄️ Bună dimineața! Îți trimitem un strop de căldură și o îmbrățișare de la EX GAMING.', '❄️ Доброе утро! Посылаем немного тепла и объятия от EX GAMING.'],
    ['🌞 Trezește-te cu un zâmbet! Să ai o dimineață ușoară și o zi plină de vești bune.', '🌞 Начни день с улыбки! Желаем лёгкого утра и хороших новостей.'],
    ['💛 Bună dimineața! Astăzi îți dorim sănătate, răbdare și motive sincere de bucurie.', '💛 Доброе утро! Сегодня желаем здоровья, терпения и искренних поводов для радости.'],
    ['🌲 O dimineață senină din partea EX GAMING! Găsește azi timp și pentru tine.', '🌲 Ясного утра от EX GAMING! Найди сегодня время и для себя.'],
    ['✨ Bună dimineața! Fie ca planurile tale să prindă contur, pas cu pas.', '✨ Доброе утро! Пусть твои планы сбываются, шаг за шагом.'],
    ['🍀 Să începi ziua cu energie bună! Îți dorim o dimineață frumoasă și mult spor.', '🍀 Начни день с хорошей энергией! Желаем прекрасного утра и успехов в делах.'],
    ['🕊️ Bună dimineața! Lasă grijile de ieri în urmă și fă loc unui gând frumos.', '🕊️ Доброе утро! Оставь вчерашние заботы позади и впусти добрую мысль.'],
    ['🌻 Salutări de dimineață! Să ai alături oameni buni și o zi care să te surprindă frumos.', '🌻 Утренний привет! Пусть рядом будут добрые люди, а день приятно удивит.'],
  ],
  day: [
    ['🎮 O zi frumoasă! Când ai o pauză, comunitatea EX GAMING te așteaptă.', '🎮 Хорошего дня! Когда будет перерыв, сообщество EX GAMING ждёт тебя.'],
    ['☀️ Să ai spor în tot ce faci astăzi! Nu uita să iei și o pauză pentru tine.', '☀️ Успехов во всех сегодняшних делах! Не забывай делать перерыв для себя.'],
    ['🌿 Îți dorim o după-amiază liniștită, cu energie bună și gânduri senine.', '🌿 Желаем спокойного дня, хорошей энергии и ясных мыслей.'],
    ['🤝 Salut de la EX GAMING! Sperăm că ziua ta merge bine și că ai motive să zâmbești.', '🤝 Привет от EX GAMING! Надеемся, день идёт хорошо и есть повод улыбнуться.'],
    ['✨ Jumătate de zi, încă multe posibilități! Să-ți iasă tot ce ți-ai propus.', '✨ Полдня позади, впереди ещё столько возможностей! Пусть всё задуманное получится.'],
    ['🍀 O după-amiază cu spor! Îți trimitem gânduri bune din partea comunității.', '🍀 Удачного дня! Посылаем добрые пожелания от сообщества.'],
    ['💛 Să ai o zi ușoară și oameni frumoși în jur. Mulțumim că ești cu noi!', '💛 Пусть день будет лёгким, а рядом — хорошие люди. Спасибо, что ты с нами!'],
  ],
  evening: [
    ['🌙 Seară frumoasă! Lasă grijile zilei deoparte și bucură-te de puțină liniște.', '🌙 Прекрасного вечера! Отложи дневные заботы и насладись спокойствием.'],
    ['✨ O seară liniștită din partea EX GAMING! Îți dorim odihnă și vise frumoase.', '✨ Спокойного вечера от EX GAMING! Желаем отдыха и приятных снов.'],
    ['💫 Mulțumim că ești parte din comunitate! Să închei ziua cu un zâmbet.', '💫 Спасибо, что ты часть сообщества! Пусть день закончится улыбкой.'],
    ['🌌 Seară plăcută! Mâine vine cu un nou început; în seara asta, ai grijă de tine.', '🌌 Приятного вечера! Завтра будет новое начало, а сегодня позаботься о себе.'],
    ['🕯️ Îți dorim o seară caldă, alături de cei dragi, și un somn odihnitor.', '🕯️ Желаем уютного вечера рядом с близкими и крепкого сна.'],
    ['🌠 Să ai o seară senină! Păstrează bucuriile zilei și lasă oboseala în urmă.', '🌠 Ясного вечера! Сохрани радости дня и оставь усталость позади.'],
    ['💜 Noapte bună când vine ora de somn! EX GAMING îți trimite gânduri bune.', '💜 Доброй ночи, когда придёт время спать! EX GAMING посылает добрые пожелания.'],
  ],
};

const originalPrefixes: Record<GreetingKind, readonly [string, string]> = {
  morning: ['☀️ Bună dimineața! EX GAMING', '☀️ Доброе утро! EX GAMING'],
  day: ['🎮 O pauză pentru EX GAMING?', '🎮 Перерыв с EX GAMING?'],
  evening: ['🌙 Seară plăcută din partea EX GAMING!', '🌙 Приятного вечера от EX GAMING!'],
};

/** A queue timestamp fixes the variant across retries and midnight boundaries. */
export function telegramGreeting(image: unknown, text: string, lang: string, createdAt: string) {
  const kind = (['morning', 'day', 'evening'] as const).find(k =>
    image === `https://exgame.app/gaming-notifications/${k}.jpg`
    && originalPrefixes[k].some(prefix => text.startsWith(prefix)),
  );
  const date = new Date(createdAt);
  if (!kind || !Number.isFinite(date.getTime())) return undefined;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Chisinau', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  const number = (type: string) => Number(parts.find(p => p.type === type)?.value);
  const day = Math.floor(Date.UTC(number('year'), number('month') - 1, number('day')) / 86400000);
  const wish = wishes[kind][day % wishes[kind].length];
  if (!wish) return undefined;
  const pictures = [sunrise, flowers, mountains];
  const picture = pictures[day % pictures.length];
  return {
    kind,
    date: `${number('year')}-${String(number('month')).padStart(2, '0')}-${String(number('day')).padStart(2, '0')}`,
    text: `${wish[lang === 'ru' ? 1 : 0]}\n\nEX GAMING`,
    photo: kind === 'morning' && picture ? new URL(picture.url, 'https://exgame.app').href : String(image),
  };
}