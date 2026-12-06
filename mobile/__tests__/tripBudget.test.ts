import { budgetStatus, defaultSide, deviceRegion, tripEstimate, type TripEstimate } from '../src/features/trips/tripBudget';
import type { DayCostSide, PlanDay } from '../src/services/backendTypes';

const side = (low: number, high: number, currency = 'INR', complete = true): DayCostSide => ({
  currency,
  low_minor: low,
  high_minor: high,
  complete,
});

const day = (n: number, resident: DayCostSide | null, foreigner: DayCostSide | null = resident, free = false): PlanDay => ({
  day: n,
  title: `Day ${n}`,
  title_from_ai: false,
  free_day: free,
  minutes: 0,
  blocks: [],
  cost: resident || foreigner ? { label: 'estimate', resident, foreigner } : null,
});

describe('tripEstimate', () => {
  test('adds the days and multiplies by travellers', () => {
    const days = [day(1, side(1000, 2000)), day(2, side(500, 700))];
    expect(tripEstimate(days, 'resident', 2)).toEqual({ kind: 'sum', currency: 'INR', lowMinor: 3000, highMinor: 5400, partial: false });
  });

  test('reads the chosen side only', () => {
    const days = [day(1, side(100, 100), side(900, 900))];
    expect(tripEstimate(days, 'foreigner', 1)).toMatchObject({ lowMinor: 900, highMinor: 900 });
  });

  test('an unpriced day makes the sum a floor, never zero for that day', () => {
    const days = [day(1, side(1000, 1000)), day(2, null)];
    expect(tripEstimate(days, 'resident', 1)).toEqual({ kind: 'sum', currency: 'INR', lowMinor: 1000, highMinor: 1000, partial: true });
  });

  test('an incomplete day makes the sum a floor', () => {
    expect(tripEstimate([day(1, side(1000, 1000, 'INR', false))], 'resident', 1)).toMatchObject({ partial: true });
  });

  test('a free day does not count as missing', () => {
    expect(tripEstimate([day(1, side(1000, 1000)), day(2, null, null, true)], 'resident', 1)).toMatchObject({ partial: false });
  });

  test('no priced day at all is "none"', () => {
    expect(tripEstimate([day(1, null)], 'resident', 2)).toEqual({ kind: 'none' });
    expect(tripEstimate([], 'resident', 2)).toEqual({ kind: 'none' });
  });

  test('days in different currencies are not added', () => {
    expect(tripEstimate([day(1, side(1, 1, 'INR')), day(2, side(1, 1, 'EUR'))], 'resident', 1)).toEqual({ kind: 'mixed' });
  });
});

describe('deviceRegion and defaultSide', () => {
  test.each([
    ['en-IN', 'IN'],
    ['hi-Latn-IN', 'IN'],
    ['en_GB', 'GB'],
    ['en', null],
    ['fr-FR-u-ca-gregory', 'FR'],
  ])('%s -> %s', (locale, region) => {
    expect(deviceRegion(locale)).toBe(region);
  });

  test('local prices only when the region is the destination country', () => {
    expect(defaultSide('IN', 'in')).toBe('resident');
    expect(defaultSide('IN', 'FR')).toBe('foreigner');
    expect(defaultSide(null, 'IN')).toBe('foreigner');
    expect(defaultSide('IN', null)).toBe('foreigner');
  });
});

describe('budgetStatus', () => {
  const sum = (low: number, high: number, currency = 'INR'): TripEstimate => ({ kind: 'sum', currency, lowMinor: low, highMinor: high, partial: false });
  const floor = (low: number, high: number): TripEstimate => ({ kind: 'sum', currency: 'INR', lowMinor: low, highMinor: high, partial: true });

  test('owner emulator case: Jaipur, 2 people, ₹12,000, one day unpriced: the bar uses the "From" figure, no over claim', () => {
    // Found on the emulator: "From ₹8,880 of ₹12,000", full red bar, "May go over budget by up to ₹7,400".
    // The total showed the low end (₹4,440 × 2) but the bar and warning used the high end (₹9,700 × 2 = ₹19,400).
    const estimate = tripEstimate([day(1, side(444000, 970000)), day(2, null)], 'resident', 2);
    expect(estimate).toEqual({ kind: 'sum', currency: 'INR', lowMinor: 888000, highMinor: 1940000, partial: true });
    expect(budgetStatus(estimate, 1200000, 'INR')).toEqual({ kind: 'compared', state: 'unknown', share: 0.74 });
  });

  test('with prices missing, a floor inside the budget makes no claim, even when the high end is above it', () => {
    expect(budgetStatus(floor(400, 500), 1000, 'INR')).toEqual({ kind: 'compared', state: 'unknown', share: 0.4 });
    expect(budgetStatus(floor(800, 1200), 1000, 'INR')).toEqual({ kind: 'compared', state: 'unknown', share: 0.8 });
  });

  test('with prices missing, over only when the known prices alone are over, and then "at least"', () => {
    expect(budgetStatus(floor(1100, 1200), 1000, 'INR')).toEqual({ kind: 'compared', state: 'over', overMinor: 100, atLeast: true, share: 1 });
  });

  test('within budget, with what is left', () => {
    expect(budgetStatus(sum(400, 500), 1000, 'INR')).toEqual({ kind: 'compared', state: 'within', leftMinor: 500, share: 0.5 });
  });

  test('may go over by up to the high end above the budget', () => {
    expect(budgetStatus(sum(800, 1200), 1000, 'INR')).toEqual({ kind: 'compared', state: 'may-go-over', overMinor: 200, share: 1 });
  });

  test('over by the low end above the budget, the amount that is sure', () => {
    // Found on the emulator: "From ₹6,760 … Over budget by ₹11,550" used the high end.
    expect(budgetStatus(sum(1100, 1600), 1000, 'INR')).toEqual({ kind: 'compared', state: 'over', overMinor: 100, atLeast: false, share: 1 });
  });

  test('different currencies are never compared', () => {
    expect(budgetStatus(sum(1, 1, 'EUR'), 1000, 'INR')).toEqual({ kind: 'other-currency' });
  });

  test('no estimate and mixed days have their own states', () => {
    expect(budgetStatus({ kind: 'none' }, 1000, 'INR')).toEqual({ kind: 'no-estimate' });
    expect(budgetStatus({ kind: 'mixed' }, 1000, 'INR')).toEqual({ kind: 'mixed-days' });
  });
});
