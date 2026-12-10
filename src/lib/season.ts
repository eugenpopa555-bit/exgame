export function winterEnabled(settings: { winter_enabled?: boolean } | null | undefined) {
  // Off until the saved setting says otherwise, so the plain look never flashes winter while loading.
  return settings?.winter_enabled === true;
}

export function seasonInput(input: { enabled: boolean }) {
  if (typeof input?.enabled !== 'boolean') throw new Error('Invalid season');
  return { enabled: input.enabled };
}