import { createFileRoute } from '@tanstack/react-router';
import { DownloadLanding } from '@/components/download/DownloadLanding';
import { downloadHead } from '@/lib/download-seo';

// Russian address of the public download page, written in Cyrillic so Russian speakers read a real word.
export const Route = createFileRoute('/скачать')({
  staticData: { sitemap: true },
  head: () => downloadHead('ru'),
  component: () => <DownloadLanding lang="ru" />,
});
