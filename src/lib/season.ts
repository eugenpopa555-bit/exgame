export function winterEnabled(settings: { winter_enabled?: boolean } | null | undefined) {
  return settings?.winter_enabled !== false;
}

export function seasonInput(input: { enabled: boolean }) {
  if (typeof input?.enabled !== 'boolean') throw new Error('Invalid season');
  return { enabled: input.enabled };
}