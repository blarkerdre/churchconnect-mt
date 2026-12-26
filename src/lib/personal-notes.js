const SYMBOL = { gbp: "£", usd: "$", eur: "€" };

// "£2.99 a month" from the plan the platform owner set.
export function formatPlanPrice(plan) {
  if (!plan) return "";
  const amount = (Number(plan.amount_minor || 0) / 100).toFixed(2);
  return `${SYMBOL[plan.currency] || ""}${amount} a ${plan.billing_interval === "year" ? "year" : "month"}`;
}
