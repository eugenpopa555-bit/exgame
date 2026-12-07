import { createFileRoute } from '@tanstack/react-router';
import { DownloadLanding } from '@/components/download/DownloadLanding';
import { downloadHead } from '@/lib/download-seo';

// Russian address of the public download page, so Google can show a Russian result.
export const Route = createFileRoute('/skachat')({
  staticData: { sitemap: true },
  head: () => downloadHead('ru'),
  component: () => <DownloadLanding lang="ru" />,
});
