import { z } from 'zod';

export const purchaseFilters = z.object({
  admin: z.boolean().default(false),
  mode: z.enum(['sandbox', 'live']).default('sandbox'),
  search: z.string().max(100).default(''),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal('')).default(''),
  until: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal('')).default(''),
  status: z.enum(['', 'created', 'paid', 'failed', 'cancelled', 'refunded']).default(''),
  delivery: z.enum(['', 'pending', 'delivered', 'failed', 'not_applicable']).default(''),
  page: z.number().int().min(0).max(100000).default(0),
});
export type PurchaseFilters = z.infer<typeof purchaseFilters>;
export function safeReceipt(url: string | null | undefined) {
  if (!url) return null;
  try { const u = new URL(url); return u.protocol === 'https:' && !u.username && !u.password ? u.toString() : null; } catch { return null; }
}