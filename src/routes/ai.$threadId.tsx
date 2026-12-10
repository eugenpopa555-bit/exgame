import { createFileRoute } from '@tanstack/react-router';

/** A saved conversation; the chat itself is drawn by the /ai layout. */
export const Route = createFileRoute('/ai/$threadId')({ staticData: { sitemap: false }, component: () => null });
