import { createFileRoute } from '@tanstack/react-router';

/** The chat itself is drawn by the /ai layout. */
export const Route = createFileRoute('/ai/')({ staticData: { sitemap: false }, component: () => null });
