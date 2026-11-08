import { useColorScheme } from 'react-native';
import { colors, rounded, spacing, typography } from './tokens.generated';

export type ColorName = keyof typeof colors.light;
export type TypographyName = keyof typeof typography;

// shortcut: follows the system only; the Profile theme setting (System/Light/Dark) arrives with S33.
export function useTheme() {
  const scheme: 'light' | 'dark' = useColorScheme() === 'dark' ? 'dark' : 'light';
  return { scheme, colors: colors[scheme], typography, rounded, spacing };
}

export type Theme = ReturnType<typeof useTheme>;
