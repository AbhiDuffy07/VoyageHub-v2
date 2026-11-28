import type { ViewStyle } from 'react-native';

export type ElevationLevel = 1 | 2 | 3;

type ElevationStyle = Required<Pick<ViewStyle, 'elevation' | 'shadowColor' | 'shadowOffset' | 'shadowOpacity' | 'shadowRadius'>>;

// DESIGN.md "Elevation & Depth": light uses soft shadows in ink (17,24,39); dark is tonal (a 1 dp outline-variant border,
// added by the component), with a black shadow only at levels 2 and 3.
// React Native has one shadow per view, so each CSS pair becomes the nearest single shadow; Android `elevation` is the nearest step.
const INK = '#111827';
const BLACK = '#000000';

const NONE: ElevationStyle = { elevation: 0, shadowColor: BLACK, shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0, shadowRadius: 0 };

const LIGHT: Record<ElevationLevel, ElevationStyle> = {
  1: { elevation: 2, shadowColor: INK, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.07, shadowRadius: 10 },
  2: { elevation: 8, shadowColor: INK, shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.14, shadowRadius: 18 },
  3: { elevation: 12, shadowColor: INK, shadowOffset: { width: 0, height: -6 }, shadowOpacity: 0.1, shadowRadius: 12 },
};

const DARK: Record<ElevationLevel, ElevationStyle> = {
  1: NONE,
  2: { elevation: 8, shadowColor: BLACK, shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.45, shadowRadius: 18 },
  3: { elevation: 12, shadowColor: BLACK, shadowOffset: { width: 0, height: -6 }, shadowOpacity: 0.4, shadowRadius: 12 },
};

/** Level 1: cards and chips. Level 2: things over a photo or floating (nav bar, hero card). Level 3: sheets. */
export function elevation(scheme: 'light' | 'dark', level: ElevationLevel): ElevationStyle {
  return (scheme === 'dark' ? DARK : LIGHT)[level];
}
