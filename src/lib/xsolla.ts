/** Pure Xsolla helpers shared by the server function, webhook and tests. */
export type XsollaMode = 'sandbox' | 'live';
export const xsollaMode = (v: string | undefined): XsollaMode => (v === 'live' ? 'live' : 'sandbox');
export const payStationUrl = (token: string, mode: XsollaMode) =>
  `https://${mode === 'sandbox' ? 'sandbox-secure' : 'secure'}.xsolla.com/paystation4/?token=${encodeURIComponent(token)}`;
/** Sandbox (dry_run) payments are never delivered; live paid orders wait for verified delivery. */
export const deliveryFor = (sandbox: boolean, dryRun: boolean) => (sandbox || dryRun ? 'not_applicable' : 'pending') as 'not_applicable' | 'pending';
