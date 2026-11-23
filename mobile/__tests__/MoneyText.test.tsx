import { render, screen } from '@testing-library/react-native';
import { formatMoney, MoneyText, spokenMoney } from '../src/components/MoneyText';
import { colors } from '../src/theme/tokens.generated';

describe('formatMoney', () => {
  test('INR uses Indian grouping and drops zero paise', () => {
    expect(formatMoney(12345600, 'INR')).toBe('₹1,23,456');
    expect(formatMoney(640000, 'INR')).toBe('₹6,400');
    expect(formatMoney(99900, 'INR')).toBe('₹999');
  });

  test('INR shows paise when they are not zero', () => {
    expect(formatMoney(123450, 'INR')).toBe('₹1,234.50');
    expect(formatMoney(5, 'INR')).toBe('₹0.05');
  });

  test('other currencies follow the given locale', () => {
    expect(formatMoney(123450, 'EUR', 'en-US')).toBe('€1,234.50');
    expect(formatMoney(123400, 'EUR', 'de-DE')).toMatch(/^1\.234\s€$/);
  });

  test('uses the currency\'s own minor unit (JPY has none)', () => {
    expect(formatMoney(1500, 'JPY', 'en-US')).toBe('¥1,500');
  });

  test('negative amounts use the true minus sign', () => {
    expect(formatMoney(-640000, 'INR')).toBe('−₹6,400');
    expect(formatMoney(-123450, 'EUR', 'en-US')).toBe('−€1,234.50');
  });

  test('zero is shown, not hidden', () => {
    expect(formatMoney(0, 'INR')).toBe('₹0');
  });

  test('refuses a float amount', () => {
    expect(() => formatMoney(12.5, 'INR')).toThrow(RangeError);
  });

  test('refuses integers too big to be exact', () => {
    expect(() => formatMoney(Number.MAX_SAFE_INTEGER + 2, 'INR')).toThrow(RangeError);
  });

  test('negative zero is just zero', () => {
    expect(formatMoney(-0, 'EUR', 'en-US')).toBe('€0');
  });

  test('refuses NaN and Infinity', () => {
    expect(() => formatMoney(NaN, 'INR')).toThrow(RangeError);
    expect(() => formatMoney(Infinity, 'INR')).toThrow(RangeError);
  });

  test('refuses anything that is not an ISO 4217 style code', () => {
    expect(() => formatMoney(100, 'rupees')).toThrow(RangeError);
    expect(() => formatMoney(100, 'inr')).toThrow(RangeError);
  });
});

describe('spokenMoney', () => {
  test('says the amount and the currency in words, not symbols', () => {
    expect(spokenMoney(640000, 'INR', 'en-US')).toBe('6,400 Indian rupees');
  });

  test('keeps a hyphen inside a currency name', () => {
    expect(spokenMoney(500, 'BAM', 'en-US')).toBe('5 Bosnia-Herzegovina convertible marks');
  });

  test('says "minus" for negative amounts', () => {
    expect(spokenMoney(-640000, 'INR', 'en-US')).toBe('minus 6,400 Indian rupees');
  });
});

describe('MoneyText', () => {
  test('shows the formatted amount in the money ink colour, with tabular figures', async () => {
    await render(<MoneyText amountMinor={12345600} currency="INR" />);

    const amount = screen.getByText('₹1,23,456');
    expect(amount).toHaveStyle({ color: colors.light.moneyFigure });
    expect(amount).toHaveStyle({ fontVariant: ['tabular-nums'] });
  });

  test('screen readers hear the full amount and currency', async () => {
    await render(<MoneyText amountMinor={640000} currency="INR" />);

    expect(screen.getByLabelText(/Indian rupees/)).toBeOnTheScreen();
  });

  test('says the amount is unavailable instead of showing a made-up number', async () => {
    await render(<MoneyText amountMinor={12.5} currency="INR" />);

    expect(screen.getByText('Amount unavailable')).toBeOnTheScreen();
    expect(screen.queryByText(/₹/)).not.toBeOnTheScreen();
  });
});
