type Access = { hasSuperadmin: () => Promise<boolean>; mark: (id: string) => Promise<boolean> };
export type SwingAutopilotResult = { ok: true } | { ok: false; error: 'forbidden' | 'wrong_code' | 'unavailable' };

/** Role first, then the convenience code; only then may the caller's own open attempt be marked. */
export async function swingAutopilotAccess(input: { code: string; id?: string | undefined }, access: Access): Promise<SwingAutopilotResult> {
  if (!await access.hasSuperadmin()) return { ok: false, error: 'forbidden' };
  if (input.code !== '55') return { ok: false, error: 'wrong_code' };
  if (input.id && !await access.mark(input.id)) return { ok: false, error: 'unavailable' };
  return { ok: true };
}
