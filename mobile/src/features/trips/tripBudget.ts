// The Trip budget card's numbers (owner decisions 2026-12-06). Pure, so every case is tested without rendering.
// The catalogue's day estimate is per person (entry tickets and meals; stays and local transport are not in it),
// so the trip estimate is the sum of the days times the travellers.

import type { PlanDay } from '../../services/backendTypes';

export type PriceSide = 'resident' | 'foreigner';

export const SIDE_LABELS: Record<PriceSide, string> = { resident: 'Local prices', foreigner: 'Visitor prices' };

export type TripEstimate =
  /** No day has a price on this side. */
  | { kind: 'none' }
  /** Days priced in different currencies: no sum without conversion. */
  | { kind: 'mixed' }
  /** `partial`: some day is unpriced or incomplete, so the amount is a floor ("From ₹X"). */
  | { kind: 'sum'; currency: string; lowMinor: number; highMinor: number; partial: boolean };

/** Adds up one side of every day's estimate, for all travellers. Unknown is never counted as zero. */
export function tripEstimate(days: readonly PlanDay[], side: PriceSide, travellers: number): TripEstimate {
  const sides = days.filter(day => !day.free_day).map(day => day.cost?.[side] ?? null);
  const known = sides.filter(s => s !== null);
  if (known.length === 0) {
    return { kind: 'none' };
  }
  const currencies = new Set(known.map(s => s.currency));
  if (currencies.size > 1) {
    return { kind: 'mixed' };
  }
  const partial = known.length < sides.length || known.some(s => !s.complete);
  return {
    kind: 'sum',
    currency: known[0].currency,
    lowMinor: known.reduce((total, s) => total + s.low_minor, 0) * travellers,
    highMinor: known.reduce((total, s) => total + s.high_minor, 0) * travellers,
    partial,
  };
}

/** The device's region ("IN" from "en-IN"), or null when the locale names none. */
export function deviceRegion(locale: string = Intl.DateTimeFormat().resolvedOptions().locale): string | null {
  return /[-_]([A-Z]{2})(?:$|[-_])/.exec(locale)?.[1] ?? null;
}

/** Local prices when the device's region is the destination's country, otherwise visitor prices. */
export function defaultSide(region: string | null, countryIso: string | null): PriceSide {
  return region !== null && countryIso !== null && region.toUpperCase() === countryIso.toUpperCase() ? 'resident' : 'foreigner';
}

export type BudgetStatus =
  | { kind: 'no-estimate' }
  | { kind: 'mixed-days' }
  | { kind: 'other-currency' }
  /** Same currency, even the highest estimate fits: `leftMinor` is what stays unspent at worst. */
  | { kind: 'compared'; state: 'within'; leftMinor: number; share: number }
  /** `over`: even the lowest estimate is above the budget, by `overMinor` for sure. `may-go-over`: only the highest
   * is, by up to `overMinor`. */
  | { kind: 'compared'; state: 'may-go-over' | 'over'; overMinor: number; share: number };

/** Compares the estimate with the budget, only when both are in one currency (there is no conversion). */
export function budgetStatus(estimate: TripEstimate, budgetMinor: number, budgetCurrency: string): BudgetStatus {
  if (estimate.kind === 'none') {
    return { kind: 'no-estimate' };
  }
  if (estimate.kind === 'mixed') {
    return { kind: 'mixed-days' };
  }
  if (estimate.currency !== budgetCurrency) {
    return { kind: 'other-currency' };
  }
  const share = budgetMinor > 0 ? Math.min(estimate.highMinor / budgetMinor, 1) : 1;
  if (estimate.lowMinor > budgetMinor) {
    return { kind: 'compared', state: 'over', overMinor: estimate.lowMinor - budgetMinor, share };
  }
  if (estimate.highMinor > budgetMinor) {
    return { kind: 'compared', state: 'may-go-over', overMinor: estimate.highMinor - budgetMinor, share };
  }
  return { kind: 'compared', state: 'within', leftMinor: budgetMinor - estimate.highMinor, share };
}
