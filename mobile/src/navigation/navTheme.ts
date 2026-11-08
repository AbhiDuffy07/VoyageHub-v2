import { DarkTheme, DefaultTheme, type Theme as NavigationTheme } from '@react-navigation/native';
import type { Theme } from '../theme/useTheme';

/** React Navigation's theme (headers, tab bar, screen background) built from our tokens. */
export function navTheme({ scheme, colors, typography }: Theme): NavigationTheme {
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const fontFamily = typography.bodyMedium.fontFamily;
  return {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.primary,
      background: colors.surface,
      card: colors.surfaceContainerLowest,
      text: colors.onSurface,
      border: colors.outlineVariant,
      notification: colors.error,
    },
    fonts: {
      regular: { ...base.fonts.regular, fontFamily },
      medium: { ...base.fonts.medium, fontFamily },
      bold: { ...base.fonts.bold, fontFamily },
      heavy: { ...base.fonts.heavy, fontFamily },
    },
  };
}
