import { z } from 'zod';

const amount = z.number().int();
export const WALLET_ISSUE_CODES = ['banned', 'unverified', 'balance_mismatch', 'negative_balance', 'not_banked', 'flag_without_credit', 'credit_without_prize', 'paid_twice', 'withdrawal_without_debit', 'refund_missing', 'supplier_open'] as const;
export type WalletIssueCode = (typeof WALLET_ISSUE_CODES)[number];

export const walletAuditSchema = z.object({
  player: z.object({ id: z.string().uuid(), uid: z.string().nullable(), nickname: z.string().nullable(), level: z.number().nullable(), avatar: z.string().nullable(), banned: z.boolean() }),
  balance: amount, totalWon: amount, credited: amount, toSend: amount, sent: amount,
  vouchersPending: amount, giftPending: amount.nullable(),
  issues: z.array(z.object({ code: z.enum(WALLET_ISSUE_CODES), count: amount, amount })),
  prizes: z.array(z.object({ id: z.string().uuid(), game: z.string(), diamonds: amount, label: z.string().nullable(), status: z.string(), banked: z.boolean(), created_at: z.string() })),
  withdrawals: z.array(z.object({ id: z.string().uuid(), amount, status: z.string(), created_at: z.string() })),
});
export type WalletAudit = z.infer<typeof walletAuditSchema>;

/** Issues that mean diamonds were lost or counted wrongly, as opposed to account notes. */
export function isWalletError(code: WalletIssueCode) {
  return code !== 'banned' && code !== 'unverified' && code !== 'supplier_open';
}

export function walletIssueText(code: WalletIssueCode, count: number, amountValue: number, ru: boolean): string {
  const d = `${Math.abs(amountValue)} 💎`;
  const t: Record<WalletIssueCode, [string, string]> = {
    banned: ['Contul este blocat: câștigurile nu intră în portofel cât timp este blocat.', 'Аккаунт заблокирован: выигрыши не поступают в кошелёк.'],
    unverified: ['Contul Free Fire nu este verificat: jucătorul nu poate cere retragere.', 'Аккаунт Free Fire не подтверждён: игрок не может запросить вывод.'],
    balance_mismatch: [`Soldul nu se potrivește cu istoricul: diferență ${d}.`, `Баланс не совпадает с историей: разница ${d}.`],
    negative_balance: [`Sold negativ: ${amountValue} 💎.`, `Отрицательный баланс: ${amountValue} 💎.`],
    not_banked: [`${count} premii (${d}) nu au intrat în portofel.`, `${count} приз(ов) (${d}) не попали в кошелёк.`],
    flag_without_credit: [`${count} premii (${d}) sunt marcate în portofel, dar lipsesc din istoric.`, `${count} приз(ов) (${d}) отмечены в кошельке, но их нет в истории.`],
    credit_without_prize: [`${count} intrări (${d}) din istoric nu au un premiu corespunzător.`, `${count} запис(ей) (${d}) в истории без соответствующего приза.`],
    paid_twice: [`${count} premii (${d}) sunt și în portofel, și marcate ca trimise direct.`, `${count} приз(ов) (${d}) и в кошельке, и отмечены как отправленные напрямую.`],
    withdrawal_without_debit: [`${count} cereri de retragere (${d}) nu au scăzut soldul.`, `${count} заявок на вывод (${d}) не уменьшили баланс.`],
    refund_missing: [`${count} cereri respinse (${d}) nu au fost returnate în portofel.`, `${count} отклонённых заявок (${d}) не возвращены в кошелёк.`],
    supplier_open: [`${count} premii (${d}) sunt în livrare automată la furnizor.`, `${count} приз(ов) (${d}) доставляются поставщиком автоматически.`],
  };
  return t[code][ru ? 1 : 0];
}
