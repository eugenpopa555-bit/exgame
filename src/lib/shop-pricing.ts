/** Photograph prices rounded to payable USD cents. */
const FIRST_PURCHASE_CENTS: Readonly<Record<number, number>> = {
  110: 84, 341: 251, 572: 420, 1166: 840, 2398: 1679, 6160: 4197,
};

export function shopPricing(diamonds: number, regularPrice: number | null, hasVerifiedPaidPurchase: boolean) {
  const cents = FIRST_PURCHASE_CENTS[diamonds];
  const offer = cents === undefined ? null : cents / 100;
  const discounted = !hasVerifiedPaidPurchase && regularPrice !== null && offer !== null && offer < regularPrice;
  return { price: discounted ? offer : regularPrice, original: discounted ? regularPrice : null };
}