import { createFileRoute, redirect } from '@tanstack/react-router';

// Old Latin-letter address: links already shared keep working and land on the Cyrillic one.
export const Route = createFileRoute('/skachat')({
  staticData: { sitemap: false },
  beforeLoad: () => {
    throw redirect({ to: '/скачать', statusCode: 301 });
  },
});
