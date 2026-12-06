import { countdown, endDate, formatTripDates, formatWeekdayDate, fromIsoDate, toIsoDate } from '../src/features/trips/dates';

const NOV_2026 = new Date(2026, 10, 27);

describe('endDate', () => {
  test('is the start plus days minus one, counting first and last day', () => {
    expect(endDate('2026-03-12', 4)).toBe('2026-03-15');
    expect(endDate('2026-03-12', 1)).toBe('2026-03-12');
  });

  test('crosses month and year ends', () => {
    expect(endDate('2026-03-30', 4)).toBe('2026-04-02');
    expect(endDate('2026-12-28', 7)).toBe('2027-01-03');
  });

  test('knows leap years', () => {
    expect(endDate('2028-02-27', 3)).toBe('2028-02-29');
    expect(endDate('2027-02-27', 3)).toBe('2027-03-01');
  });
});

describe('formatTripDates (DESIGN.md Layout)', () => {
  test('same month, current year: no year', () => {
    expect(formatTripDates('2026-03-12', 4, NOV_2026)).toBe('12–15 Mar');
  });

  test('one day is a single date', () => {
    expect(formatTripDates('2026-03-12', 1, NOV_2026)).toBe('12 Mar');
  });

  test('across months in the same year', () => {
    expect(formatTripDates('2026-03-30', 4, NOV_2026)).toBe('30 Mar – 2 Apr');
  });

  test('another year shows the year', () => {
    expect(formatTripDates('2027-03-12', 4, NOV_2026)).toBe('12–15 Mar 2027');
  });

  test('a range across years shows both years', () => {
    expect(formatTripDates('2026-12-28', 7, NOV_2026)).toBe('28 Dec 2026 – 3 Jan 2027');
  });
});

describe('formatWeekdayDate', () => {
  test('reads weekday, day, short month', () => {
    expect(formatWeekdayDate('2026-03-13')).toBe('Fri 13 Mar');
  });
});

describe('fromIsoDate', () => {
  test('is the local midnight of that calendar day, and round-trips with toIsoDate', () => {
    const date = fromIsoDate('2026-03-05');

    expect([date.getFullYear(), date.getMonth(), date.getDate(), date.getHours()]).toEqual([2026, 2, 5, 0]);
    expect(toIsoDate(date)).toBe('2026-03-05');
  });
});

describe('toIsoDate', () => {
  test('uses the local calendar day, with zero padding', () => {
    expect(toIsoDate(new Date(2026, 2, 5))).toBe('2026-03-05');
  });
});

describe('countdown', () => {
  test.each([
    ['2027-03-12', 4, '2026-11-28', 'In 104 days'],
    ['2100-12-31', 1, '2026-12-06', 'In 27,053 days'], // the latest start date the server takes
    ['2026-11-29', 2, '2026-11-28', 'Tomorrow'],
    ['2026-11-28', 2, '2026-11-28', 'Today'],
    ['2026-11-27', 2, '2026-11-28', 'On now'], // its last day
    ['2026-11-20', 2, '2026-11-28', 'Ended'],
    ['2027-01-01', 1, '2026-12-31', 'Tomorrow'], // across a year end
  ])('%s for %i days, today %s: %s', (start, days, today, text) => {
    expect(countdown(start, days, today)).toBe(text);
  });

  test('an undated trip has no dates yet', () => {
    expect(countdown(null, 3, '2026-11-28')).toBe('No dates yet');
  });
});
