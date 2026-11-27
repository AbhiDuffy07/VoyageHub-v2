/** The currencies the Planner offers. `exponent` is the number of minor-unit digits (paise, cents; yen has none). */
export interface CurrencyOption {
  code: string;
  exponent: number;
}

// INR is the default: there is no profile home currency yet (PRODUCT.md: India first).
export const CURRENCIES: readonly CurrencyOption[] = [
  { code: 'INR', exponent: 2 },
  { code: 'USD', exponent: 2 },
  { code: 'EUR', exponent: 2 },
  { code: 'GBP', exponent: 2 },
  { code: 'AED', exponent: 2 },
  { code: 'SGD', exponent: 2 },
  { code: 'THB', exponent: 2 },
  { code: 'JPY', exponent: 0 },
];

// api-contract.md: budget_minor is at most 10^12.
const MAX_MINOR = 10 ** 12;
const MAX_MINOR_DIGITS = String(MAX_MINOR).length;

export type BudgetResult = { ok: true; minor: number } | { ok: false; message: string };

const fail = (message: string): BudgetResult => ({ ok: false, message });

/**
 * Typed text to integer minor units, by string maths (never a float). The amount is stored as typed,
 * in the typed currency, so too many decimals is an error rather than a silent rounding.
 */
export function parseBudget(text: string, currencyCode: string): BudgetResult {
  const exponent = CURRENCIES.find(c => c.code === currencyCode)?.exponent ?? 2;
  const cleaned = text.replace(/[,\s]/g, ''); // Indian grouping (1,50,000) is allowed
  if (cleaned === '') {
    return fail('Enter your budget.');
  }
  if (!/^\d+(\.\d*)?$/.test(cleaned)) {
    return fail('Enter an amount using digits only.');
  }
  const [whole, fraction = ''] = cleaned.split('.');
  if (fraction.length > exponent) {
    return fail(exponent === 0 ? `${currencyCode} has no decimals.` : `Use at most ${exponent} decimal places for ${currencyCode}.`);
  }
  const digits = (whole + fraction.padEnd(exponent, '0')).replace(/^0+(?=\d)/, '');
  if (/^0+$/.test(digits)) {
    return fail('Enter an amount above 0.');
  }
  if (digits.length > MAX_MINOR_DIGITS || Number(digits) > MAX_MINOR) {
    return fail('That amount is too large.');
  }
  return { ok: true, minor: Number(digits) };
}
