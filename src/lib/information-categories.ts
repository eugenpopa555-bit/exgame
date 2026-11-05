export function entriesInCategory<T extends { category_id: string | null }>(entries: T[], categoryId: string | null): T[] {
  return entries.filter((entry) => entry.category_id === categoryId);
}