import { StyleSheet } from 'react-native';
import type { ColorName, TypographyName } from '../theme/useTheme';
import { Text } from './Text';

const CURRENCY_CODE = /^[A-Z]{3}$/;
const MINUS = '−';
const INR_MINOR_PER_MAJOR = 100;
const DEFAULT_MINOR_DIGITS = 2;

function assertMoney(amountMinor: number, currency: string): void {
  if (!Number.isSafeInteger(amountMinor)) {
    throw new RangeError('Money amount must be a safe integer in minor units (paise, cents).');
  }
  if (!CURRENCY_CODE.test(currency)) {
    throw new RangeError('Currency must be an upper-case ISO 4217 code, e.g. "INR".');
  }
}

// Indian grouping: the last three digits, then pairs (1,23,456). Hand-rolled so it does not depend on the device's ICU data.
function groupIndian(whole: number): string {
  const digits = String(whole);
  if (digits.length <= 3) {
    return digits;
  }
  return `${digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${digits.slice(-3)}`;
}

function formatInr(amountMinor: number): string {
  const abs = Math.abs(amountMinor);
  const paise = abs % INR_MINOR_PER_MAJOR;
  const whole = groupIndian(Math.trunc(abs / INR_MINOR_PER_MAJOR));
  const fraction = paise === 0 ? '' : `.${String(paise).padStart(2, '0')}`;
  return `${amountMinor < 0 ? MINUS : ''}₹${whole}${fraction}`;
}

const formatters = new Map<string, Intl.NumberFormat>();

// Intl.NumberFormat is slow to build on Hermes and a price list renders many amounts, so build each variant once.
function numberFormat(locale: string | undefined, currency: string, display: 'symbol' | 'name', minimumFractionDigits?: number) {
  const key = `${locale ?? ''}|${currency}|${display}|${minimumFractionDigits ?? ''}`;
  let format = formatters.get(key);
  if (!format) {
    format = new Intl.NumberFormat(locale, { style: 'currency', currency, currencyDisplay: display, minimumFractionDigits });
    formatters.set(key, format);
  }
  return format;
}

// Formats the absolute amount; the caller adds the sign, so currency names containing "-" are never touched.
function intlFormat(amountMinor: number, currency: string, locale: string | undefined, display: 'symbol' | 'name'): string {
  const minorDigits = numberFormat(locale, currency, 'symbol').resolvedOptions().maximumFractionDigits ?? DEFAULT_MINOR_DIGITS;
  const major = Math.abs(amountMinor) / 10 ** minorDigits;
  return numberFormat(locale, currency, display, Number.isInteger(major) ? 0 : minorDigits).format(major);
}

/**
 * The only money formatter. Input is an integer in minor units plus an ISO currency code.
 * INR gets Indian grouping; other currencies follow `locale` (the device locale by default).
 */
export function formatMoney(amountMinor: number, currency: string, locale?: string): string {
  assertMoney(amountMinor, currency);
  if (currency === 'INR') {
    return formatInr(amountMinor);
  }
  return `${amountMinor < 0 ? MINUS : ''}${intlFormat(amountMinor, currency, locale, 'symbol')}`;
}

/** What a screen reader says: "6,400 Indian rupees", "minus 6,400 Indian rupees". */
export function spokenMoney(amountMinor: number, currency: string, locale?: string): string {
  assertMoney(amountMinor, currency);
  return `${amountMinor < 0 ? 'minus ' : ''}${intlFormat(amountMinor, currency, locale, 'name')}`;
}

interface MoneyTextProps {
  amountMinor: number;
  currency: string;
  variant?: TypographyName;
  /** Only for a state the amount itself carries, such as `overBudget`; always with words beside it. */
  color?: ColorName;
}

// If the device cannot say the currency in words, the screen reader reads the printed text instead of the screen crashing.
function safeSpokenMoney(amountMinor: number, currency: string): string | undefined {
  try {
    return spokenMoney(amountMinor, currency);
  } catch {
    return undefined;
  }
}

export function MoneyText({ amountMinor, currency, variant = 'titleSmall', color = 'moneyFigure' }: MoneyTextProps) {
  try {
    const printed = formatMoney(amountMinor, currency);
    return (
      <Text
        variant={variant}
        color={color}
        accessibilityLabel={safeSpokenMoney(amountMinor, currency)}
        style={styles.tabular}
      >
        {printed}
      </Text>
    );
  } catch (error) {
    if (error instanceof RangeError) {
      // A bad amount from the backend must never turn into a made-up number on screen.
      return (
        <Text variant={variant} color="onSurfaceVariant">
          Amount unavailable
        </Text>
      );
    }
    throw error;
  }
}

const styles = StyleSheet.create({ tabular: { fontVariant: ['tabular-nums'] } });
