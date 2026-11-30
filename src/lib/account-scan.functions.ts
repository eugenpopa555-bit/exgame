import { createServerFn } from '@tanstack/react-start';
import { scanUid } from './account-scan';
import { scanForAccount } from './account-scan.server';

/** Public: tells a signed-out player whether a Free Fire ID is registered, before recovery. */
export const findAccountForRecovery = createServerFn({ method: 'POST' })
  .validator((input: unknown) => scanUid.parse(input))
  .handler(({ data }) => scanForAccount(data.uid));
