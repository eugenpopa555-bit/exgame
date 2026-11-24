/** Entry choices never authorize funds or create stakes. Only free DEMO is available. */
export function draughtsEntryMode(choice: unknown): 'demo' | null {
  return choice === 'demo' ? 'demo' : null;
}