import type { ViewStyle } from 'react-native';

export type ElevationLevel = 1 | 2;

type ElevationStyle = Required<Pick<ViewStyle, 'elevation' | 'shadowColor' | 'shadowOffset' | 'shadowOpacity' | 'shadowRadius'>>;

// DESIGN.md "Elevation & Depth": light uses soft shadows in ink (10,12,24); dark is tonal, with a black shadow only at level 2.
// React Native has one shadow per view, so each CSS pair becomes the nearest single shadow; Android `elevation` is the nearest step.
const INK = '#0A0C18';
const BLACK = '#000000';

const NONE: ElevationStyle = { elevation: 0, shadowColor: BLACK, shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0, shadowRadius: 0 };

const LIGHT: Record<ElevationLevel, ElevationStyle> = {
  1: { elevation: 2, shadowColor: INK, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 8 },
  2: { elevation: 6, shadowColor: INK, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.14, shadowRadius: 12 },
};

const DARK: Record<ElevationLevel, ElevationStyle> = {
  1: NONE,
  2: { elevation: 6, shadowColor: BLACK, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.4, shadowRadius: 12 },
};

/** Level 1: cards. Level 2: things over a photo or floating (FAB, sheets, menus). */
export function elevation(scheme: 'light' | 'dark', level: ElevationLevel): ElevationStyle {
  return (scheme === 'dark' ? DARK : LIGHT)[level];
}
