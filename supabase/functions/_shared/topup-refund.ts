// How much of a charge has been taken back: 1 for a dispute or full refund, otherwise the refunded share.
export function refundedFraction(charge: { amount?: number; amount_refunded?: number; disputed?: boolean; refunded?: boolean } | null | undefined): number {
  if (!charge) return 0;
  if (charge.disputed || charge.refunded) return 1;
  const total = Number(charge.amount || 0);
  if (total <= 0) return 0;
  return Math.min(1, Math.max(0, Number(charge.amount_refunded || 0) / total));
}

