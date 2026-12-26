// Rules for working out extra-usage charges. Kept separate so they can be tested.

export interface Period { start: Date; next: Date; ps: string; pe: string; closed: boolean }

function month(year: number, monthIndex: number, closed: boolean): Period {
  const start = new Date(Date.UTC(year, monthIndex, 1));
  const next = new Date(Date.UTC(year, monthIndex + 1, 1));
  const last = new Date(Date.UTC(year, monthIndex + 1, 0));
  return { start, next, ps: start.toISOString().split("T")[0], pe: last.toISOString().split("T")[0], closed };
}

/** The current month, and on the 1st also last month so its final day is not missed. */
export function periodsToRun(now: Date): Period[] {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const periods = [month(y, m, false)];
  if (now.getUTCDate() === 1) periods.unshift(month(y, m - 1, true));
  return periods;
}

/**
 * What is still to be charged for a month: the month's extra units so far,
 * less the units already billed for that month. Never negative, so a run
 * repeated the same day (or every day) charges each unit once.
 */
export function unbilledOverage(input: {
  overageUnits: number; unitPrice: number; allowOverage: boolean; billedUnits: number;
}): { units: number; amount: number } {
  const price = Number(input.unitPrice);
  if (!input.allowOverage || !(price > 0)) return { units: 0, amount: 0 };
  const units = Math.max(0, Number(input.overageUnits || 0) - Math.max(0, Number(input.billedUnits || 0)));
  return { units, amount: Math.round(units * price * 100) / 100 };
}
