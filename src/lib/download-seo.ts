import androidApk from '@/assets/exgame-android-1.6.apk.asset.json';
import shareImage from '@/assets/free-fire-poster-share.jpg.asset.json';

export type DownloadLang = 'ro' | 'ru';

const ORIGIN = 'https://exgame.app';
export const DOWNLOAD_PATHS: Record<DownloadLang, '/descarca' | '/скачать'> = { ro: '/descarca', ru: '/скачать' };

const COPY: Record<DownloadLang, { title: string; description: string; short: string; locale: string }> = {
  ro: {
    title: 'EX GAME — Descarcă aplicația EX GAMING pentru Android și iPhone',
    description: 'Descarcă EX GAME (EX GAMING) de pe exgame.app: aplicația APK pentru Android și pașii de instalare pe iPhone din Safari. Comunitatea Free Fire cu clanuri, turnee, jocuri și chat.',
    short: 'Comunitatea Free Fire cu clanuri, turnee, jocuri și chat. APK pentru Android; instalare pe iPhone din Safari.',
    locale: 'ro_RO',
  },
  ru: {
    title: 'Скачать EX GAME — приложение EX GAMING на Android и iPhone',
    description: 'Скачай EX GAME (EX GAMING) с exgame.app: приложение APK для Android и установка на iPhone через Safari. Сообщество Free Fire с кланами, турнирами, играми и чатом.',
    short: 'Сообщество Free Fire с кланами, турнирами, играми и чатом. APK для Android; установка на iPhone через Safari.',
    locale: 'ru_RU',
  },
};

/** One head per language URL, so Google shows each searcher the description in their own language. */
export function downloadHead(lang: DownloadLang) {
  const copy = COPY[lang];
  const url = encodeURI(`${ORIGIN}${DOWNLOAD_PATHS[lang]}`);
  const other: DownloadLang = lang === 'ro' ? 'ru' : 'ro';
  return {
    meta: [
      { title: copy.title },
      { name: 'description', content: copy.description },
      { property: 'og:title', content: copy.title },
      { property: 'og:description', content: copy.description },
      { property: 'og:type', content: 'website' },
      { property: 'og:url', content: url },
      { property: 'og:locale', content: copy.locale },
      { property: 'og:locale:alternate', content: COPY[other].locale },
      { property: 'og:image', content: `${ORIGIN}${shareImage.url}` },
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'twitter:image', content: `${ORIGIN}${shareImage.url}` },
    ],
    links: [
      { rel: 'canonical', href: url },
      { rel: 'alternate', hrefLang: 'ro', href: `${ORIGIN}${DOWNLOAD_PATHS.ro}` },
      { rel: 'alternate', hrefLang: 'ru', href: encodeURI(`${ORIGIN}${DOWNLOAD_PATHS.ru}`) },
      { rel: 'alternate', hrefLang: 'x-default', href: `${ORIGIN}${DOWNLOAD_PATHS.ro}` },
    ],
    scripts: [{ type: 'application/ld+json', children: JSON.stringify({
      '@context': 'https://schema.org', '@type': 'SoftwareApplication',
      name: 'EX GAMING', alternateName: 'EX GAME',
      url,
      inLanguage: lang,
      downloadUrl: `${ORIGIN}${androidApk.url}`,
      installUrl: url,
      applicationCategory: 'SocialNetworkingApplication',
      operatingSystem: 'Android, iOS',
      description: copy.short,
    }) }],
  };
}
