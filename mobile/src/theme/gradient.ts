// CSS gradients built from colour tokens (React Native's `backgroundImage`). Lives in theme/ because it
// turns a token into rgba() strings, which the lint rule keeps out of screens and components.

function rgb(hex: string): [number, number, number] {
  const value = hex.replace('#', '');
  return [0, 2, 4].map(i => parseInt(value.slice(i, i + 2), 16)) as [number, number, number];
}

function withAlpha(hex: string, alpha: number): string {
  const [r, g, b] = rgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

// DESIGN.md Overview, dark mode: at least 0.75 behind the small header text at the top and 0.55 behind large text;
// clear in the middle so the sight shows; then it fades into the page.
const HERO_STOPS: readonly [alpha: number, at: string][] = [
  [0.8, '0%'],
  [0.58, '38%'],
  [0, '58%'],
  [0.35, '82%'],
  [1, '100%'],
];

/** The dark-mode full-bleed hero's fade, from the page colour (`surface`). */
export function heroFade(surfaceHex: string): string {
  return `linear-gradient(to bottom, ${HERO_STOPS.map(([alpha, at]) => `${withAlpha(surfaceHex, alpha)} ${at}`).join(', ')})`;
}

// DESIGN.md Layout: photo heroes run under the status bar "with a soft top gradient behind the status icons".
const STATUS_STOPS: readonly [alpha: number, at: string][] = [
  [0.45, '0%'],
  [0, '22%'],
];

/** The light-mode hero's top fade, from ink (`on-surface`), so white status icons and glass buttons read on a pale sky. */
export function statusFade(inkHex: string): string {
  return `linear-gradient(to bottom, ${STATUS_STOPS.map(([alpha, at]) => `${withAlpha(inkHex, alpha)} ${at}`).join(', ')})`;
}
