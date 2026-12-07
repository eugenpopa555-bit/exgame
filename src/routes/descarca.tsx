import { createFileRoute } from '@tanstack/react-router';
import { DownloadLanding } from '@/components/download/DownloadLanding';
import { downloadHead } from '@/lib/download-seo';

export const Route = createFileRoute('/descarca')({
  staticData: { sitemap: true },
  head: () => downloadHead('ro'),
  component: () => <DownloadLanding lang="ro" />,
});
