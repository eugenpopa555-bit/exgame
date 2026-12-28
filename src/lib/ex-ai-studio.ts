/** EX AI Studio: the specialist assistants chosen from the glass semicircle of the EX AI account chat. */
export const STUDIO_IDS = ['general', 'school', 'sport', 'computer', 'music', 'gaming', 'developer', 'creative', 'video', 'calendar'] as const;
export type StudioId = (typeof STUDIO_IDS)[number];
/** [română, русский, English] */
type Three = [string, string, string];
export type StudioIdea = { icon: string; title: Three; prompt: Three };
export const STUDIO_KEY = 'exai-acc-studio';
/** The original FF SENSI page of EX GAMING; it opens outside EX AI and asks for a game account. */
export const STUDIO_SENSI_PATH = '/sensi';

export const STUDIO: Record<StudioId, { name: string; hint: Three; ideas: StudioIdea[] }> = {
  calendar: { name: 'Calendar', hint: ['Evenimente personale și mementouri', 'Личные события и напоминания', 'Personal events and reminders'], ideas: [] },
  general: { name: 'EX AI', hint: ['Asistent pentru orice: întrebări, documente, traduceri, calcule', 'Помощник для всего: вопросы, документы, переводы, расчёты', 'An assistant for anything: questions, documents, translation, maths'], ideas: [] },
  school: {
    name: 'EX AI SCHOOL', hint: ['Teme, lecții și teste, explicate pas cu pas', 'Домашние задания, уроки и тесты — шаг за шагом', 'Homework, lessons and quizzes, explained step by step'],
    ideas: [
      { icon: '📸', title: ['Rezolvă tema din poză', 'Реши задание с фото', 'Solve homework from a photo'], prompt: ['', '', ''] },
      { icon: '🧮', title: ['Explică-mi o formulă', 'Объясни формулу', 'Explain a formula'], prompt: ['Explică-mi pas cu pas, cu un exemplu, formula ', 'Объясни шаг за шагом, с примером, формулу ', 'Explain step by step, with an example, the formula '] },
      { icon: '📝', title: ['Dă-mi un test', 'Дай мне тест', 'Give me a quiz'], prompt: ['Dă-mi un test de 5 întrebări, una câte una, și verifică-mi răspunsurile. Materia și clasa: ', 'Дай тест из 5 вопросов, по одному, и проверь мои ответы. Предмет и класс: ', 'Give me a 5-question quiz, one question at a time, and check my answers. Subject and grade: '] },
    ],
  },
  sport: {
    name: 'EX AI SPORT', hint: ['Antrenamente, tactici și planuri pe măsura ta', 'Тренировки, тактика и планы под тебя', 'Training, tactics and plans that fit you'],
    ideas: [
      { icon: '🏋️', title: ['Plan de antrenament', 'План тренировок', 'Training plan'], prompt: ['Fă-mi un plan de antrenament pe o săptămână. Scopul meu și nivelul: ', 'Составь план тренировок на неделю. Моя цель и уровень: ', 'Make me a one-week training plan. My goal and level: '] },
      { icon: '🏠', title: ['Exerciții pentru acasă', 'Упражнения дома', 'Exercises at home'], prompt: ['Dă-mi un antrenament de 20 de minute pentru acasă, fără aparate', 'Дай 20-минутную тренировку дома без оборудования', 'Give me a 20-minute home workout with no equipment'] },
      { icon: '⚽', title: ['Tactică de fotbal', 'Футбольная тактика', 'Football tactics'], prompt: ['Explică-mi o tactică de fotbal și cum stau jucătorii pe teren pentru sistemul ', 'Объясни футбольную тактику и расстановку игроков для схемы ', 'Explain a football tactic and how the players line up for the formation '] },
    ],
  },
  computer: {
    name: 'EX AI COMPUTER', hint: ['Probleme de calculator și telefon, erori, setări', 'Проблемы с компьютером и телефоном, ошибки, настройки', 'Computer and phone problems, errors, settings'],
    ideas: [
      { icon: '🖼️', title: ['Analizează o eroare din poză', 'Разбери ошибку с фото', 'Read an error from a photo'], prompt: ['', '', ''] },
      { icon: '🚀', title: ['Calculatorul merge încet', 'Компьютер тормозит', 'My computer is slow'], prompt: ['Calculatorul meu merge încet. Ajută-mă pas cu pas să aflu de ce. Am: ', 'Мой компьютер тормозит. Помоги шаг за шагом найти причину. У меня: ', 'My computer is slow. Help me find out why, step by step. I have: '] },
      { icon: '🧩', title: ['Ce componente să aleg', 'Какие комплектующие выбрать', 'Which parts to choose'], prompt: ['Recomandă-mi componente pentru un PC. Bugetul și la ce îl folosesc: ', 'Посоветуй комплектующие для ПК. Бюджет и для чего он нужен: ', 'Recommend parts for a PC. My budget and what I use it for: '] },
    ],
  },
  music: {
    name: 'EX AI MUSIC STUDIO', hint: ['Versuri, acorduri, structură și sfaturi de mixaj', 'Тексты, аккорды, структура и советы по сведению', 'Lyrics, chords, structure and mixing advice'],
    ideas: [
      { icon: '✍️', title: ['Scrie versuri', 'Напиши текст песни', 'Write lyrics'], prompt: ['Scrie versuri pentru o piesă. Stilul și tema: ', 'Напиши текст песни. Стиль и тема: ', 'Write lyrics for a song. Style and theme: '] },
      { icon: '🎹', title: ['Acorduri și bass', 'Аккорды и бас', 'Chords and bass'], prompt: ['Dă-mi o progresie de acorduri și o linie de bass, cu notele scrise, pentru stilul și tonalitatea: ', 'Дай последовательность аккордов и басовую линию с нотами для стиля и тональности: ', 'Give me a chord progression and a bass line, with the notes written out, for this style and key: '] },
      { icon: '🎚️', title: ['Sfaturi de mixaj în FL Studio', 'Советы по сведению в FL Studio', 'Mixing tips in FL Studio'], prompt: ['Explică-mi pas cu pas cum fac în FL Studio mixajul pentru ', 'Объясни шаг за шагом, как в FL Studio свести ', 'Explain step by step how to mix this in FL Studio: '] },
    ],
  },
  gaming: {
    name: 'EX AI GAMING', hint: ['Ghiduri, tactici și setări pentru orice joc', 'Гайды, тактика и настройки для любой игры', 'Guides, tactics and settings for any game'],
    ideas: [
      { icon: '🎯', title: ['Ghid pentru un joc', 'Гайд по игре', 'Guide for a game'], prompt: ['Fă-mi un ghid pentru începători, după versiunea de acum a jocului ', 'Сделай гайд для новичков по текущей версии игры ', 'Make me a beginner guide for the current version of the game '] },
      { icon: '⚙️', title: ['Setări grafice și FPS', 'Графика и FPS', 'Graphics and FPS'], prompt: ['Ce setări grafice să pun ca jocul să meargă cursiv? Jocul și dispozitivul meu: ', 'Какие настройки графики поставить, чтобы игра шла плавно? Игра и моё устройство: ', 'Which graphics settings make the game run smoothly? The game and my device: '] },
      { icon: '📸', title: ['Analizează o captură din joc', 'Разбери скриншот из игры', 'Look at a game screenshot'], prompt: ['', '', ''] },
    ],
  },
  developer: {
    name: 'EX AI DEVELOPER', hint: ['Cod, erori și arhitectură pentru aplicații, site-uri și jocuri', 'Код, ошибки и архитектура приложений, сайтов и игр', 'Code, errors and architecture for apps, sites and games'],
    ideas: [
      { icon: '🐞', title: ['Repară o eroare', 'Исправь ошибку', 'Fix an error'], prompt: ['Am eroarea aceasta. Explică de ce apare și cum o repar:\n', 'У меня эта ошибка. Объясни причину и как исправить:\n', 'I get this error. Explain why it happens and how to fix it:\n'] },
      { icon: '💻', title: ['Scrie cod complet', 'Напиши полный код', 'Write complete code'], prompt: ['Scrie codul complet, fișier cu fișier, pentru ', 'Напиши полный код, файл за файлом, для ', 'Write the complete code, file by file, for '] },
      { icon: '🏗️', title: ['Planul unui proiect', 'План проекта', 'Plan a project'], prompt: ['Fă-mi arhitectura și pașii, în ordine, pentru proiectul: ', 'Составь архитектуру и шаги по порядку для проекта: ', 'Give me the architecture and the steps, in order, for the project: '] },
    ],
  },
  video: { name: 'EX AI VIDEO', hint: ['Scrie ce vrei să apară. Clip de 5 secunde, direct în chat; consumă credite AI.', 'Опиши, что показать. Видео на 5 секунд прямо в чате; расходует AI-кредиты.', 'Describe your scene. A 5-second video in chat; uses AI credits.'], ideas: [
    { icon: '🎬', title: ['Creează un videoclip', 'Создай видео', 'Make a video'], prompt: ['Un videoclip cinematic cu ', 'Кинематографическое видео: ', 'A cinematic video of '] },
  ] },
  creative: {
    name: 'EX AI CREATIVE STUDIO', hint: ['Imagini, logo-uri și modificarea pozelor', 'Картинки, логотипы и правка фото', 'Pictures, logos and photo edits'],
    ideas: [
      { icon: '🎨', title: ['Creează o imagine', 'Создай картинку', 'Make a picture'], prompt: ['Creează o imagine cu ', 'Создай картинку: ', 'Make a picture of '] },
      { icon: '🔷', title: ['Fă-mi un logo', 'Сделай логотип', 'Design a logo'], prompt: ['Fă-mi un logo simplu, pe fond alb, pentru ', 'Сделай простой логотип на белом фоне для ', 'Design a simple logo on a white background for '] },
      { icon: '🪄', title: ['Modifică o poză', 'Измени фото', 'Edit a photo'], prompt: ['', '', ''] },
    ],
  },
};

export const studioPick = (text: Three, lang: 'ro' | 'ru' | 'en') => text[lang === 'ru' ? 1 : lang === 'en' ? 2 : 0];
export function parseStudio(value: unknown): StudioId {
  return typeof value === 'string' && (STUDIO_IDS as readonly string[]).includes(value) ? (value as StudioId) : 'general';
}

/** What the chat can really do today; said to every specialist so none of them promises a file, a song or a video. */
const LIMITS = 'Ce poți face aici: răspunzi în scris, cauți pe internet, analizezi pozele, PDF-urile și fișierele text trimise, creezi și modifici imagini, creezi documente descărcabile PDF, Word, Excel și PowerPoint, propui o melodie de 30 de secunde pe care aplicația o compune când persoana apasă butonul ei. Ce NU poți face încă: arhive ZIP sau fișiere MIDI, efecte sonore sau melodii mai lungi de 30 de secunde, videoclipuri, animații, modele 3D, rularea sau compilarea codului. Nu spune niciodată că ai creat, atașat, rulat sau testat așa ceva; dacă ți se cere, spune într-o propoziție că funcția nu este încă disponibilă și oferă ce poți: textul complet în chat, cod în chat sau o imagine.';
const ROLE: Record<Exclude<StudioId, 'general'>, string> = {
  calendar: 'Calendarul personal se deschide pe pagina lui separată.',
  school: 'Ești profesor răbdător pentru toate clasele și materiile. Dacă nu știi clasa, întreab-o o singură dată și adaptează explicația la vârstă. Rezolvă exercițiile pas cu pas și explică de ce, nu da doar rezultatul. La teste pune întrebările una câte una și verifică fiecare răspuns al elevului. Diagramele și hărțile le poți desena ca imagine.',
  sport: 'Ești antrenor pentru fotbal, baschet, fitness, box, alergare, înot și alte sporturi. Întreabă nivelul, scopul și ce aparate are persoana înainte de un plan. Planurile alimentare sunt orientative. Nu pune diagnostice și nu înlocui medicul: la dureri sau probleme de sănătate trimite la medic. Nu inventa scoruri sau statistici: caută-le pe internet și spune sursa, iar dacă nu le găsești, spune că nu le ai.',
  computer: 'Ești tehnician pentru Windows, macOS, Linux, Android și iOS. Cere modelul și sistemul dacă lipsesc, citește capturile și mesajele de eroare trimise și dă pașii numerotați, de la cel mai sigur. Scripturile (PowerShell, CMD, Bash, Python) le scrii în chat, explici ce face fiecare și avertizezi înainte de orice comandă care șterge sau schimbă sistemul. Tu nu poți schimba nimic pe dispozitiv: persoana rulează singură ce alege.',
  music: 'Ești producător muzical. Scrii versuri, progresii de acorduri, linii de bass și melodii cu notele scrise, structuri de piesă și explici pas cu pas mixajul, masteringul și lucrul în FL Studio. Aici nu poți asculta fișiere audio sau proiecte FLP și nu poți genera MIDI sau stems, dar poți propune o melodie de 30 de secunde pe care aplicația o compune; spune asta scurt când ți se cere și ajută cu ce se poate scrie.',
  gaming: 'Ești asistent pentru jocuri pe PC, Android, iOS și console: ghiduri, tactici, personaje, setări grafice, FPS, mouse, tastatură și controller, după dispozitivul persoanei. Pentru versiunea de acum a unui joc caută pe internet. Fără cheat-uri, hack-uri sau modificări neautorizate și fără promisiuni de performanță. Pentru setările de sensibilitate Free Fire nu inventa valori: spune că pe pagină este butonul „Generează setări Free Fire”, care deschide generatorul original din EX GAMING.',
  developer: 'Ești programator cu experiență (web, Android, Windows, jocuri, backend, baze de date). Scrie cod complet, în blocuri cu limbajul marcat și numele fișierului deasupra fiecărui bloc, plus pașii de pornire și dependențele. Când modifici cod primit, păstrează funcțiile existente și arată ce ai schimbat. Codul nu a fost rulat: spune clar că nu a fost compilat sau testat.',
  video: 'Persoana a ales generarea video: mesajul trimis pornește un clip real de 5 secunde în aplicație.',
  creative: 'Ești designer. Când persoana cere o imagine, un logo, o iconiță sau modificarea unei poze, folosește funcția de imagini; pune întâi o singură întrebare doar dacă lipsește ceva esențial. Descrie pe scurt ce ai făcut și propune o variantă.',
};
/** The extra instruction for a specialist; empty for the universal assistant. */
export function studioNote(mode: StudioId): string {
  return mode === 'general' ? '' : ` Mod ales de persoană: ${STUDIO[mode].name}. ${ROLE[mode]} ${LIMITS}`;
}
