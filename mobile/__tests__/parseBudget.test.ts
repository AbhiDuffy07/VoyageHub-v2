import { CURRENCIES, parseBudget } from '../src/features/planner/budget';

describe('parseBudget', () => {
  test('turns rupees into paise without floats', () => {
    expect(parseBudget('15000', 'INR')).toEqual({ ok: true, minor: 1500000 });
    expect(parseBudget('1,50,000.50', 'INR')).toEqual({ ok: true, minor: 15000050 });
    expect(parseBudget('0.1', 'INR')).toEqual({ ok: true, minor: 10 });
  });

  test('a currency with no minor unit takes whole amounts only', () => {
    expect(parseBudget('50000', 'JPY')).toEqual({ ok: true, minor: 50000 });
    expect(parseBudget('500.5', 'JPY')).toEqual({ ok: false, message: 'JPY has no decimals.' });
  });

  test('too many decimals is refused, not rounded', () => {
    expect(parseBudget('10.999', 'USD')).toEqual({ ok: false, message: 'Use at most 2 decimal places for USD.' });
  });

  test('empty, zero, negative and non-numbers are refused', () => {
    expect(parseBudget('', 'INR')).toEqual({ ok: false, message: 'Enter your budget.' });
    expect(parseBudget('  ', 'INR')).toEqual({ ok: false, message: 'Enter your budget.' });
    expect(parseBudget('0', 'INR')).toEqual({ ok: false, message: 'Enter an amount above 0.' });
    expect(parseBudget('0.00', 'INR')).toEqual({ ok: false, message: 'Enter an amount above 0.' });
    expect(parseBudget('-5', 'INR')).toEqual({ ok: false, message: 'Enter an amount using digits only.' });
    expect(parseBudget('12abc', 'INR')).toEqual({ ok: false, message: 'Enter an amount using digits only.' });
    expect(parseBudget('1.2.3', 'INR')).toEqual({ ok: false, message: 'Enter an amount using digits only.' });
  });

  test('a comma is only accepted as digit grouping, never silently dropped as a decimal comma', () => {
    const useDot = { ok: false, message: 'Use a dot for decimals, for example 25.50.' };
    for (const typed of ['25,50', '1,5', '1,2,3', ',500', '1,0000', '1,50,000,000', '25,', '1,000.5,0']) {
      expect(parseBudget(typed, 'EUR')).toEqual(useDot);
    }
  });

  test('accepts both Western and Indian digit grouping', () => {
    expect(parseBudget('25,000', 'INR')).toEqual({ ok: true, minor: 2500000 });
    expect(parseBudget('1,000,000', 'USD')).toEqual({ ok: true, minor: 100000000 });
    expect(parseBudget('1,00,00,000', 'INR')).toEqual({ ok: true, minor: 10 ** 9 });
    expect(parseBudget('25 000', 'EUR')).toEqual({ ok: true, minor: 2500000 });
  });

  test('stays below the backend limit of 10^12 minor units', () => {
    expect(parseBudget('10000000000', 'INR')).toEqual({ ok: true, minor: 10 ** 12 });
    expect(parseBudget('10000000001', 'INR')).toEqual({ ok: false, message: 'That amount is too large.' });
    expect(parseBudget('99999999999999999999', 'INR')).toEqual({ ok: false, message: 'That amount is too large.' });
  });
});

describe('CURRENCIES', () => {
  test('lists the fixed set with INR first as the default', () => {
    expect(CURRENCIES.map(c => c.code)).toEqual(['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'THB', 'JPY']);
    expect(CURRENCIES.find(c => c.code === 'JPY')?.exponent).toBe(0);
  });
});
