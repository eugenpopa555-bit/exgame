/**
 * App-written explanations EX AI gives when a player holds a finger on a game or a Home menu button.
 * They are fixed text (no paid AI call). Keep prizes and rules in step with the owner's decisions.
 */
type Pair = [ro: string, ru: string];
type Topic = { name: Pair; page?: string; how: Pair };

const APP = 'https://exgame.app';
const WALLET: Pair = ['Premiul intră singur în Portofel.', 'Приз сам попадает в Кошелёк.'];

export const AI_TOPICS = {
  'lucky-wheel': { name: ['Roata norocului', 'Колесо удачи'], page: '/gaming/roata-norocului', how: [
    `**Roata norocului** este gratuită.\n\n1. Apasă **START** și roata se învârte singură.\n2. Ai **o rotire la 24 de ore**.\n3. Poți nimeri 110, 572, 1166 sau 2398 💎 ori „mai încearcă”. Premiile mari sunt rare.\n\n${WALLET[0]}`,
    `**Колесо удачи** бесплатное.\n\n1. Нажми **START** — колесо крутится само.\n2. Один спин **раз в 24 часа**.\n3. Может выпасть 110, 572, 1166 или 2398 💎 либо «попробуй ещё». Крупные призы редкие.\n\n${WALLET[1]}`] },
  'diamond-racing': { name: ['EX DIAMOND RACING', 'EX DIAMOND RACING'], page: '/gaming/diamond-racing', how: [
    'În **EX DIAMOND RACING** conduci o mașină pe o pistă de iarnă timp de 60 de secunde.\n\n1. Întoarce telefonul pe orizontală ca să înceapă cursa.\n2. Virezi cu volanul sau înclinând telefonul; ai gaz și frână.\n3. DIAMOND are dificultate extremă: obstacole în plus, diamante care cer precizie, ⚡ și 🧲 mai scurte.\n\nÎn modul DIAMOND, dacă ajungi la finiș cu cel puțin 100 de diamante, cursa este verificată și diamantele strânse (100–160 💎) intră automat în portofel, o dată la 24 de ore; când jocul scrie „doar de probă” sau joci DEMO cu prietenii, nu sunt premii reale.',
    'В **EX DIAMOND RACING** ты ведёшь машину по зимней трассе 60 секунд.\n\n1. Поверни телефон горизонтально, чтобы начать гонку.\n2. Рули рулём или наклоном телефона; есть газ и тормоз.\n3. В DIAMOND экстремальная сложность: больше препятствий, алмазы требуют точности, ⚡ и 🧲 действуют меньше.\n\nВ режиме DIAMOND, если ты финишируешь минимум со 100 алмазами, гонка проверяется и собранные алмазы (100–160 💎) автоматически попадают в кошелёк, раз в 24 часа; когда игра пишет «только проба» или ты играешь DEMO с друзьями, реальных призов нет.'] },
  'ex-runner': { name: ['EX RUNNER', 'EX RUNNER'], page: '/gaming/ex-runner', how: [
    `În **EX RUNNER** dragonul aleargă singur.\n\n1. Atinge ecranul ca să sari; ține apăsat pentru un salt înalt.\n2. Dificultate extremă: viteză mai mare, cristale mai dese și mai mulți lilieci roșii. Alege precis saltul scurt sau înalt.\n3. Cerul se schimbă la fiecare 700 de puncte.\n\n**10.000 de puncte = 110 💎**, o dată la 24 de ore. ${WALLET[0]}`,
    `В **EX RUNNER** дракон бежит сам.\n\n1. Коснись экрана, чтобы прыгнуть; удерживай для высокого прыжка.\n2. Экстремальная сложность: выше скорость, чаще кристаллы и красные летучие мыши. Точно выбирай короткий или высокий прыжок.\n3. Небо меняется каждые 700 очков.\n\n**10 000 очков = 110 💎**, раз в 24 часа. ${WALLET[1]}`] },
  'ex-jump': { name: ['EX FLAME JUMP', 'EX FLAME JUMP'], page: '/gaming/ex-jump', how: [
    `În **EX FLAME JUMP** foculețul sare singur, iar tu îl duci din treaptă în treaptă, tot mai sus.\n\n1. Apasă în stânga sau în dreapta ecranului ca să-l muți.\n2. Ferește-te de picăturile de apă sau sari pe ele de sus.\n3. Dificultate extremă: trepte înguste și rapide, mai multe picături de apă. Treptele crăpate cad.\n\n**20.000 de puncte = 310 💎**, o dată la 24 de ore. ${WALLET[0]}`,
    `В **EX FLAME JUMP** огонёк прыгает сам, а ты ведёшь его со ступеньки на ступеньку, всё выше.\n\n1. Нажимай слева или справа на экране, чтобы двигать его.\n2. Уворачивайся от капель воды или прыгай на них сверху.\n3. Экстремальная сложность: узкие быстрые ступеньки и больше капель воды. Треснувшие ступеньки падают.\n\n**20 000 очков = 310 💎**, раз в 24 часа. ${WALLET[1]}`] },
  'ex-dash': { name: ['EX PENGUIN DASH', 'EX PENGUIN DASH'], page: '/gaming/ex-dash', how: [
    `În **EX PENGUIN DASH** pinguinul aleargă pe o pârtie cu trei benzi.\n\n1. Atinge stânga sau dreapta (ori glisează) ca să schimbi banda.\n2. Glisează în sus ca să sari peste bușteanul de gheață.\n3. Dificultate extremă: ai două inimi, viteză mare și obstacole dese. Strânge diamantele și urmează drumul liber.\n\n**15.000 de puncte = 210 💎**, o dată la 24 de ore. ${WALLET[0]}`,
    `В **EX PENGUIN DASH** пингвин бежит по трассе с тремя полосами.\n\n1. Коснись слева или справа (или проведи), чтобы сменить полосу.\n2. Проведи вверх, чтобы перепрыгнуть ледяное бревно.\n3. Экстремальная сложность: два сердца, высокая скорость и частые препятствия. Собирай алмазы и следуй свободному пути.\n\n**15 000 очков = 210 💎**, раз в 24 часа. ${WALLET[1]}`] },
  'ex-swing': { name: ['EX DRAGON SWING', 'EX DRAGON SWING'], page: '/gaming/ex-swing', how: [
    `În **EX DRAGON SWING** dragonul zboară peste prăpastie agățat de o frânghie de lumină.\n\n1. Tu alegi clipa în care aruncă frânghia spre un cristal și clipa în care îi dă drumul.\n2. Ferește-te de minele cu țepi și nu cădea; ai 2 inimi.\n3. Dificultate extremă: mine dese și cristale mobile rapide. Cristalele portocalii țin 0,6 secunde. 35 diamante la rând pornesc „Furia dragonului” pentru 1,75 secunde.\n\n**15.000 de puncte = 210 💎**, o dată la 24 de ore. ${WALLET[0]}`,
    `В **EX DRAGON SWING** дракон летит над пропастью на световой верёвке.\n\n1. Ты выбираешь момент, когда он бросает верёвку к кристаллу и когда отпускает её.\n2. Уворачивайся от шипастых мин и не падай; у тебя 2 сердца.\n3. Экстремальная сложность: больше мин и быстрые подвижные кристаллы. Оранжевые кристаллы держат 0,6 секунды. 35 алмазов подряд включают «Ярость дракона» на 1,75 секунды.\n\n**15 000 очков = 210 💎**, раз в 24 часа. ${WALLET[1]}`] },
  'ex-puzzle': { name: ['EX PUZZLE', 'EX PUZZLE'], page: '/gaming/ex-puzzle', how: [
    `În **EX PUZZLE** aduni 10 poze la rând.\n\n1. Glisează o piesă în sus, în jos, la stânga sau la dreapta: își schimbă locul cu piesa de lângă ea.\n2. Multe piese sunt cu capul în jos, chiar de la prima poză: apasă piesa, apoi **Întoarce**.\n3. Fiecare poză are timpul ei, de la 38 de secunde la 5 minute și 20 de secunde. Dacă timpul se termină, ai pierdut.\n\n**Toate cele 10 poze = 110 💎**, o dată la 24 de ore. ${WALLET[0]}`,
    `В **EX PUZZLE** нужно собрать 10 картинок подряд.\n\n1. Проведи по кусочку вверх, вниз, влево или вправо — он меняется местами с соседним.\n2. Многие кусочки перевёрнуты уже с первой картинки: нажми на кусочек, затем **Повернуть**.\n3. У каждой картинки своё время, от 38 секунд до 5 минут 20 секунд. Время вышло — проигрыш.\n\n**Все 10 картинок = 110 💎**, раз в 24 часа. ${WALLET[1]}`] },
  'piano-tiles': { name: ['EX PIANO TILES', 'EX PIANO TILES'], page: '/gaming/piano-tiles', how: [
    'În **EX PIANO TILES** clapele coboară pe patru coloane, tot mai repede.\n\n1. Atinge fiecare clapă înainte să iasă din ecran.\n2. Nu rata nicio clapă.\n3. Ține ritmul până la **3 coroane**, la viteză maximă.\n\n3 coroane aduc **voucherul săptămânal** (o dată la 7 zile), livrat de administrator pe ID-ul tău Free Fire. În modul de probă nu sunt premii.',
    'В **EX PIANO TILES** клавиши спускаются по четырём дорожкам всё быстрее.\n\n1. Нажимай каждую клавишу, пока она не ушла с экрана.\n2. Не пропускай клавиши.\n3. Держи ритм до **3 корон** на максимальной скорости.\n\n3 короны дают **недельный ваучер** (раз в 7 дней), его доставляет администратор на твой Free Fire ID. В пробном режиме призов нет.'] },
  'last-zone': { name: ['EX LAST ZONE', 'EX LAST ZONE'], page: '/gaming/last-zone', how: [
    '**EX LAST ZONE** este un Battle Royale 3D pe tot ecranul.\n\n1. Intri în lobby-ul 3D și pornești meciul.\n2. Controalele apar pe ecran când pornește meciul.\n3. Rămâi în zona sigură, care se strânge, și fii ultimul în picioare.\n\nEste un joc pentru distracție; nu promite diamante.',
    '**EX LAST ZONE** — это 3D-королевская битва на весь экран.\n\n1. Заходишь в 3D-лобби и запускаешь матч.\n2. Управление появляется на экране, когда начинается матч.\n3. Оставайся в безопасной зоне, которая сужается, и останься последним.\n\nЭто игра для удовольствия; алмазы за неё не обещаны.'] },
  'combat-3d': { name: ['EX COMBAT 3D', 'EX COMBAT 3D'], page: '/gaming/combat-3d', how: [
    '**EX COMBAT 3D** este un antrenament 1 VS 1 cu soldați 3D.\n\n1. Pornești Training și intri în arenă.\n2. Controalele apar pe ecran în arenă.\n3. Exersezi cât vrei; portofelul nu se modifică.\n\nEste fără premii. Meciurile competitive între jucători nu sunt încă disponibile.',
    '**EX COMBAT 3D** — тренировка 1 VS 1 с 3D-бойцами.\n\n1. Запускаешь Training и выходишь на арену.\n2. Управление появляется на экране на арене.\n3. Тренируйся сколько хочешь; кошелёк не меняется.\n\nПризов нет. Соревновательные матчи между игроками пока недоступны.'] },
  'russian-draughts': { name: ['EX Dame rusești', 'EX Русские шашки'], page: '/gaming/dame', how: [
    '**EX Dame rusești** se joacă 1 VS 1, gratis.\n\n1. Alegi **Ușor** sau **Greu** contra robotului ori joci cu alt jucător în lobby, cu chat și spectatori.\n2. Piesele merg pe diagonală; capturarea este obligatorie, iar piesa ajunsă la capăt devine damă.\n3. Sus alegi cum muți: **Glisare** sau **Apăsare**.\n\nVictorie pe Ușor = **voucher de o săptămână** (o dată la 7 zile); pe Greu = **voucher de o lună** (o dată la 30 de zile). Între timp joci fără premii.',
    '**EX Русские шашки** — игра 1 VS 1, бесплатно.\n\n1. Выбери **Лёгкий** или **Сложный** против робота либо играй с другим игроком в лобби, с чатом и зрителями.\n2. Шашки ходят по диагонали; бить обязательно, а шашка, дошедшая до края, становится дамкой.\n3. Сверху выбираешь способ хода: **Свайп** или **Нажатие**.\n\nПобеда на лёгком = **ваучер на неделю** (раз в 7 дней); на сложном = **ваучер на месяц** (раз в 30 дней). В остальное время играешь без призов.'] },
  'retakes-io': { name: ['RETAKES.IO', 'RETAKES.IO'], page: '/gaming/retakes-io', how: [
    '**RETAKES.IO** este un shooter multiplayer făcut de alt studio; se deschide pe pagina lui oficială Y8, în afara EX GAMING.\n\nJoci în browser cu jucători din toată lumea. Nu are legătură cu portofelul și nu aduce diamante în EX GAMING.',
    '**RETAKES.IO** — онлайн-шутер другой студии; открывается на его официальной странице Y8, вне EX GAMING.\n\nИграешь в браузере с игроками со всего мира. С кошельком не связан и алмазов в EX GAMING не даёт.'] },
  shop: { name: ['Magazin', 'Магазин'], page: '/shop', how: [
    '**Magazinul** arată pachetele de diamante Free Fire.\n\n1. Alegi pachetul și contul Free Fire care îl primește.\n2. Cumpărarea este posibilă doar când magazinul arată că plata este disponibilă.\n3. Sus vezi tranzacțiile tale.\n\nDiamantele câștigate la jocuri nu se cumpără de aici: ele sunt în Portofel.',
    '**Магазин** показывает пакеты алмазов Free Fire.\n\n1. Выбираешь пакет и аккаунт Free Fire, который его получит.\n2. Покупка возможна только когда магазин показывает, что оплата доступна.\n3. Сверху видны твои транзакции.\n\nВыигранные в играх алмазы здесь не покупаются — они в Кошельке.'] },
  gaming: { name: ['Gaming', 'Игры'], page: '/gaming', how: [
    '**Gaming** este pagina cu toate jocurile EX GAMING, gratuite.\n\n1. Apeși pe un joc ca să-l deschizi.\n2. Sub fiecare joc vezi câți jucători l-au jucat.\n3. La jocurile cu diamante poți câștiga premiul o dată la 24 de ore, iar el intră singur în Portofel.\n\nȚine apăsat pe orice joc și îți explic cum se joacă.',
    '**Игры** — страница со всеми играми EX GAMING, бесплатными.\n\n1. Нажми на игру, чтобы открыть её.\n2. Под каждой игрой видно, сколько игроков в неё играли.\n3. В играх с алмазами приз можно выиграть раз в 24 часа, и он сам попадает в Кошелёк.\n\nУдерживай палец на любой игре — и я объясню, как играть.'] },
  sensi: { name: ['FF Sensitivity', 'FF Sensitivity'], page: '/sensi', how: [
    '**FF Sensitivity** îți calculează setări de sensibilitate pentru telefonul tău.\n\n1. Apasă butonul de detectare a telefonului sau completează singur toate câmpurile.\n2. Apasă pe generare și barele se umplu cu valorile recomandate.\n3. Copiază valorile în setările din Free Fire. Profilurile (până la 10) se salvează singure.\n\nSunt recomandări estimate, nu o formulă oficială Garena și nu garantează headshot-uri.',
    '**FF Sensitivity** подбирает чувствительность под твой телефон.\n\n1. Нажми кнопку определения телефона или заполни все поля сам.\n2. Нажми «сгенерировать» — полосы заполнятся рекомендованными значениями.\n3. Перенеси значения в настройки Free Fire. Профили (до 10) сохраняются сами.\n\nЭто оценочные рекомендации, не официальная формула Garena, хедшоты не гарантируются.'] },
  calendar: { name: ['Misiuni', 'Миссии'], how: [
    '**Misiunile zilnice** se deschid din butonul cu calendar și îți dau monede pentru bancă.\n\n1. **Free Fire:** fă **10 kill-uri** și joacă **5 meciuri** Battle Royale azi, după ce ai deschis aplicația. Progresul vine din statisticile reale ale jocului, cu o mică întârziere.\n2. **EX GAME:** două misiuni din aplicație care se schimbă în fiecare zi — videouri, story-uri, like-uri, prieteni.\n3. Butonul **Revendică** se aprinde doar când ai terminat un grup: **50 de monede** pentru Free Fire, **20** pentru EX GAME, o dată pe zi fiecare.\n\nMonedele cad în Banca ta și se pot juca la șașki 1 la 1.',
    '**Ежедневные миссии** открываются кнопкой с календарём и дают монеты в банк.\n\n1. **Free Fire:** сделай **10 киллов** и сыграй **5 матчей** Battle Royale сегодня, после входа в приложение. Прогресс берётся из реальной статистики игры, с небольшой задержкой.\n2. **EX GAME:** две миссии в приложении, которые меняются каждый день — видео, сторис, лайки, друзья.\n3. Кнопка **Забрать** загорается только когда группа выполнена: **50 монет** за Free Fire, **20** за EX GAME, раз в день каждая.\n\nМонеты падают в твой Банк, на них можно играть в шашки 1 на 1.'] },
  flame: { name: ['Flacăra', 'Пламя'], how: [
    '**Flacăra** arată câte zile la rând ai fost activ în aplicație.\n\n1. Stai **5 minute pe zi** în aplicație și ziua se numără singură.\n2. **7 zile la rând = 110 💎**, o singură dată pe cont; intră singure în Portofel.\n3. Dacă ratezi o zi, numărătoarea începe de la capăt.\n\nFlacăra se deschide din Acasă → butonul cu patru pătrate.',
    '**Пламя** показывает, сколько дней подряд ты был активен в приложении.\n\n1. Проведи **5 минут в день** в приложении — день засчитается сам.\n2. **7 дней подряд = 110 💎**, один раз на аккаунт; они сами попадают в Кошелёк.\n3. Пропустишь день — счёт начнётся заново.\n\nПламя открывается с Главной → кнопка с четырьмя квадратами.'] },
  posts: { name: ['Postări', 'Посты'], page: '/stiri', how: [
    '**Postări** este fluxul comunității.\n\n1. Vezi poze și clipuri de la jucători și glisezi printre ele.\n2. Poți aprecia, comenta și reposta; comentariile se deschid peste clip, fără să-l oprească.\n3. Poți publica și tu poze sau clipuri.\n\nPrimești alerte doar pentru postările prietenilor, aprecieri și urmăriri.',
    '**Посты** — лента сообщества.\n\n1. Смотри фото и клипы игроков и листай их.\n2. Можно ставить лайки, комментировать и делать репосты; комментарии открываются поверх клипа, не останавливая его.\n3. Можешь публиковать свои фото и клипы.\n\nУведомления приходят только о постах друзей, лайках и подписках.'] },
  wallet: { name: ['Portofel', 'Кошелёк'], how: [
    '**Portofelul** ține diamantele reale câștigate la jocuri și la calendar.\n\n1. Premiile intră singure, imediat ce le câștigi.\n2. Retragi doar în pachete fixe: **500, 1000, 1500, 2000, 2500 sau 6000 💎**; sumele mai mici rămân salvate.\n3. Confirmi contul tău Free Fire și administratorul livrează manual, deci poate dura puțin.\n\nVoucherele apar separat de diamante. Portofelul se deschide din Acasă → butonul cu patru pătrate.',
    '**Кошелёк** хранит реальные алмазы, выигранные в играх и в календаре.\n\n1. Призы попадают сами, сразу после выигрыша.\n2. Вывод только фиксированными пакетами: **500, 1000, 1500, 2000, 2500 или 6000 💎**; меньшие суммы остаются сохранёнными.\n3. Подтверждаешь свой аккаунт Free Fire, и администратор доставляет вручную — это может занять немного времени.\n\nВаучеры показаны отдельно от алмазов. Кошелёк открывается с Главной → кнопка с четырьмя квадратами.'] },
  tickets: { name: ['Cartonașe', 'Билеты'], page: '/cartonase', how: [
    '**Cartonașele** le primești din cubul de la intrarea în aplicație.\n\n1. O dată pe zi spargi cubul de gheață cu câteva apăsări și el îți dă sigur **1 cartonaș**; cu noroc pot cădea 2, 3, 4 sau maximum 5.\n2. Cartonașele se strâng și nu expiră.\n3. Pe pagina Cartonașe le schimbi: **10 cartonașe = 5 💎**, doar în loturi întregi.\n\nDiamantele din schimb intră imediat în Portofel. Pagina se deschide din Acasă → butonul cu patru pătrate.',
    '**Билеты** ты получаешь из куба при входе в приложение.\n\n1. Раз в день ты разбиваешь ледяной куб несколькими нажатиями, и он точно даёт **1 билет**; если повезёт, выпадет 2, 3, 4 или максимум 5.\n2. Билеты копятся и не сгорают.\n3. На странице Билеты ты их меняешь: **10 билетов = 5 💎**, только целыми наборами.\n\nАлмазы после обмена сразу попадают в Кошелёк. Страница открывается с Главной → кнопка с четырьмя квадратами.'] },
  bank: { name: ['Banca de monede', 'Банк монет'], page: '/banca', how: [
    '**Banca** ține monedele tale cu F.\n\n1. În fiecare zi, la intrarea în aplicație, după roată și cub vine antrenamentul de reacție: monedele pe care le prinzi (până la 10) cad în bancă.\n2. La **Dame rusești → MONEDE** joci 1 la 1 pe monede: alegi miza (1, 3, 5 sau cât vrei din ce ai), iar câștigătorul ia toate monedele. La remiză fiecare își primește miza înapoi.\n3. Dacă nu ai destule monede pentru miză, partida nu pornește.\n\nMonedele nu sunt diamante: nu se retrag și nu se schimbă. Banca se deschide din Acasă → butonul cu patru pătrate.',
    '**Банк** хранит твои монеты с F.\n\n1. Каждый день при входе в приложение после колеса и куба идёт тренировка реакции: пойманные монеты (до 10) падают в банк.\n2. В **Русских шашках → МОНЕТЫ** ты играешь 1 на 1 на монеты: выбираешь ставку (1, 3, 5 или сколько хочешь из своих), и победитель забирает все монеты. При ничьей ставки возвращаются.\n3. Если монет на ставку не хватает, партия не начнётся.\n\nМонеты — не алмазы: их нельзя вывести или обменять. Банк открывается с Главной → кнопка с четырьмя квадратами.'] },
  music: { name: ['YouTube Music', 'YouTube Music'], page: '/muzica', how: [
    '**Muzica** este playlistul comun al comunității.\n\n1. În **Playlist** asculți piesele adăugate la favorite de jucători și cele alese de administrator.\n2. Sus cauți orice piesă; inimioara o salvează în **Favorite**.\n3. Piesa continuă într-o fereastră mică și pe celelalte pagini.\n\nRedarea este prin playerul oficial YouTube, deci reclamele lui rămân.',
    '**Музыка** — общий плейлист сообщества.\n\n1. В **Плейлисте** слушаешь треки, добавленные игроками в избранное, и выбранные администратором.\n2. Сверху ищешь любой трек; сердечко сохраняет его в **Избранное**.\n3. Трек продолжает играть в маленьком окне и на других страницах.\n\nВоспроизведение идёт через официальный плеер YouTube, поэтому его реклама остаётся.'] },
  ai: { name: ['EX AI', 'EX AI'], how: [
    '**EX AI** sunt eu, asistentul tău din EX GAMING.\n\n1. Mă întrebi orice: despre aplicație, Free Fire, teme, traduceri, muzică sau filme.\n2. Cu **+** îmi trimiți poze sau fișiere, iar eu pot crea imagini direct în chat.\n3. Conversațiile se salvează; din meniul din stânga le poți fixa, redenumi, arhiva sau proteja cu cod.\n\nȚine apăsat pe un joc sau pe un buton din meniul de pe Acasă și îți explic imediat ce face.',
    '**EX AI** — это я, твой помощник в EX GAMING.\n\n1. Спрашивай что угодно: о приложении, Free Fire, уроках, переводах, музыке или фильмах.\n2. Через **+** отправляй фото и файлы, а я могу создавать картинки прямо в чате.\n3. Чаты сохраняются; в меню слева их можно закрепить, переименовать, архивировать или защитить кодом.\n\nУдерживай палец на игре или кнопке меню на Главной — и я сразу объясню, что это.'] },
} as const satisfies Record<string, Topic>;

export type AiTopicId = keyof typeof AI_TOPICS;
export const AI_TOPIC_IDS = Object.keys(AI_TOPICS) as [AiTopicId, ...AiTopicId[]];
export const isAiTopic = (value: unknown): value is AiTopicId => typeof value === 'string' && Object.hasOwn(AI_TOPICS, value);
export const aiTopicName = (id: AiTopicId, ru: boolean): string => AI_TOPICS[id].name[ru ? 1 : 0];

/** What the player "asks" after holding a finger on something. */
export const aiTopicAsk = (id: AiTopicId, ru: boolean): string => (ru ? `Объясни: ${aiTopicName(id, true)}` : `Explică-mi: ${aiTopicName(id, false)}`);

/** The fixed explanation, with the page link the chat turns into a button. */
export function aiTopicAnswer(id: AiTopicId, ru: boolean): string {
  const topic: Topic = AI_TOPICS[id];
  const link = topic.page ? `\n\n[${topic.name[ru ? 1 : 0]}](${APP}${topic.page})` : '';
  return `${topic.how[ru ? 1 : 0]}${link}`;
}

/** The held item is stored beside the message as a marker, never inside its text. */
export const aiTopicMark = (id: AiTopicId) => ({ kind: 'topic' as const, id });
export function aiTopicOf(attachments: unknown): AiTopicId | null {
  if (!Array.isArray(attachments)) return null;
  for (const raw of attachments) {
    if (raw && typeof raw === 'object' && (raw as Record<string, unknown>)['kind'] === 'topic') {
      const id = (raw as Record<string, unknown>)['id'];
      if (isAiTopic(id)) return id;
    }
  }
  return null;
}
