// Built once: Intl.NumberFormat is slow to build on Hermes (see MoneyText).
let format: Intl.NumberFormat | null = null;

/** A whole count with the device's digit grouping: 27,053, never 27053. */
export function formatCount(count: number): string {
  format ??= new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });
  return format.format(count);
}
