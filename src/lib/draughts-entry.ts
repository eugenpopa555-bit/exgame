/** Entry choices never authorize funds. DEMO is free; a coin game is only requested here — the database checks and holds the coins. */
export function draughtsEntryMode(choice: unknown): 'demo' | 'coins' | null {
  return choice === 'demo' || choice === 'coins' ? choice : null;
}
