import { createServerFn } from '@tanstack/react-start';
import { scanUid } from './account-scan';
import { scanForAccount } from './account-scan.server';
import { allowAction, callerKey } from './rate-limit.server';

/** Public: tells a signed-out player whether a Free Fire ID is registered, before recovery. */
export const findAccountForRecovery = createServerFn({ method: 'POST' })
  .validator((input: unknown) => scanUid.parse(input))
  .handler(async ({ data }) => {
    if (!(await allowAction(`scan:${callerKey()}`, 12, 60))) throw new Error('Rate limited');
    return scanForAccount(data.uid);
  });
