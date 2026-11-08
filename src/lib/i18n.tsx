import { extra } from "./i18n-extra";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type Lang = "ro" | "ru";

/** First-visit language follows the phone; unsupported languages use Romanian. */
export function detectPhoneLanguage(languages: readonly string[]): Lang {
  const preferred = languages.find((language) => /^(ru|ro|mo)/i.test(language ?? ""));
  return preferred && /^ru/i.test(preferred) ? "ru" : "ro";
}

const base = {
  home: { ro: "Acasă", ru: "Главная" },
  tournament: { ro: "Turneu", ru: "Турнир" },
  messages: { ro: "Mesaje", ru: "Сообщения" },
  clans: { ro: "Clanuri", ru: "Кланы" },
  profile: { ro: "Profil", ru: "Профиль" },
  community: { ro: "Comunitatea Free Fire", ru: "Сообщество Free Fire" },
  weeklyPrize: { ro: "Premiul săptămânii", ru: "Приз недели" },
  diamonds: { ro: "Diamante", ru: "Алмазов" },
  prizeNotSet: { ro: "Premiul nu a fost stabilit încă", ru: "Приз ещё не назначен" },
  endsIn: { ro: "Se încheie în:", ru: "Заканчивается через:" },
  days: { ro: "Zile", ru: "Дни" },
  hours: { ro: "Ore", ru: "Часы" },
  minutes: { ro: "Minute", ru: "Минуты" },
  seconds: { ro: "Secunde", ru: "Секунды" },
  weekEnded: { ro: "Săptămână încheiată", ru: "Неделя завершена" },
  awaitingValidation: { ro: "Așteptăm validarea rezultatului", ru: "Ожидаем подтверждения результата" },
  noRound: { ro: "Nicio rundă activă momentan", ru: "Сейчас нет активного раунда" },
  top3: { ro: "Top 3 clanuri", ru: "Топ-3 кланов" },
  lastWinner: { ro: "Câștigătorul săptămânii trecute", ru: "Победитель прошлой недели" },
  noWinner: { ro: "Niciun câștigător confirmat încă", ru: "Победитель ещё не подтверждён" },
  pointsUnavailable: { ro: "Punctele oficiale nu sunt disponibile momentan", ru: "Официальные очки сейчас недоступны" },
  rules: { ro: "Reguli", ru: "Правила" },
  prizes: { ro: "Premii", ru: "Призы" },
  winners: { ro: "Câștigători", ru: "Победители" },
  fullRules: { ro: "Regulament complet", ru: "Полные правила" },
  rulesSummary: {
    ro: "Clanurile aprobate concurează cu punctele oficiale din Free Fire. Câștigătorul este confirmat manual de administrator.",
    ru: "Одобренные кланы соревнуются по официальным очкам Free Fire. Победителя подтверждает администратор вручную.",
  },
  botWarning: {
    ro: "Utilizarea boților pentru acumularea artificială de puncte este interzisă.",
    ru: "Использование ботов для искусственного набора очков запрещено.",
  },
  important: { ro: "Important", ru: "Важно" },
  botWarningFull: {
    ro: "Boții cumpărați de pe Telegram sau din alte surse nu se iau în calcul. Clanurile care folosesc boți pot fi excluse din turneu.",
    ru: "Боты, купленные в Telegram или где-либо ещё, не засчитываются. Кланы, которые используют ботов, могут быть исключены из турнира.",
  },
  clanRanking: { ro: "Clasament clanuri", ru: "Рейтинг кланов" },
  rankUnavailable: { ro: "Clasamentul nu este disponibil încă", ru: "Рейтинг пока недоступен" },
  rankHint: {
    ro: "Va apărea după aprobarea primelor clanuri și sincronizarea punctelor oficiale.",
    ru: "Появится после одобрения первых кланов и синхронизации официальных очков.",
  },
  activePrize: { ro: "Premiu activ", ru: "Активный приз" },
  winnersHistory: { ro: "Istoric câștigători", ru: "История победителей" },
  empty: { ro: "Nimic de afișat încă", ru: "Пока ничего нет" },
  clanChat: { ro: "Chatul clanului", ru: "Чат клана" },
  chatLocked: { ro: "Chatul este disponibil doar membrilor verificați ai unui clan aprobat.", ru: "Чат доступен только проверенным участникам одобренного клана." },
  writeMessage: { ro: "Scrie un mesaj…", ru: "Напишите сообщение…" },
  approvedClans: { ro: "Clanuri aprobate", ru: "Одобренные кланы" },
  noClans: { ro: "Niciun clan aprobat încă", ru: "Пока нет одобренных кланов" },
  applyLeader: { ro: "Înregistrează clanul tău", ru: "Зарегистрируйте свой клан" },
  applyHint: { ro: "Introdu Guild ID și regiunea. Cererea este verificată de administrator.", ru: "Введите Guild ID и регион. Заявку проверяет администратор." },
  signIn: { ro: "Conectează-te", ru: "Войти" },
  guest: { ro: "Vizitator", ru: "Гость" },
  guestHint: { ro: "Creează un cont și asociază UID-ul tău Free Fire.", ru: "Создайте аккаунт и привяжите свой UID Free Fire." },
  settings: { ro: "Setări", ru: "Настройки" },
  language: { ro: "Schimbă limba", ru: "Сменить язык" },
  privacy: { ro: "Confidențialitate", ru: "Конфиденциальность" },
  logout: { ro: "Deconectare", ru: "Выйти" },
  soon: { ro: "În curând", ru: "Скоро" },
} as const;

const dict = { ...base, ...extra };

export type Key = keyof typeof dict;

const Ctx = createContext<{ lang: Lang; setLang: (l: Lang) => void; t: (k: Key) => string }>({
  lang: "ro",
  setLang: () => {},
  t: (k) => dict[k].ro,
});

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("ro");
  useEffect(() => {
    const s = localStorage.getItem("exg-lang");
    if (s === "ro" || s === "ru") setLangState(s);
    else {
      const langs = navigator.languages?.length ? navigator.languages : [navigator.language];
      setLangState(detectPhoneLanguage(langs));
    }
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    localStorage.setItem("exg-lang", l);
  }, []);
  const t = useCallback((k: Key) => dict[k][lang], [lang]);
  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useI18n = () => useContext(Ctx);
