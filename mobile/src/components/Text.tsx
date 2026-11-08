import { Text as RNText, type TextProps as RNTextProps } from 'react-native';
import { useTheme, type ColorName, type TypographyName } from '../theme/useTheme';

interface TextProps extends RNTextProps {
  variant?: TypographyName;
  color?: ColorName;
}

/** All app text: a DESIGN.md type role plus a colour token. */
export function Text({ variant = 'bodyMedium', color = 'onSurface', style, ...rest }: TextProps) {
  const theme = useTheme();
  return <RNText style={[theme.typography[variant], { color: theme.colors[color] }, style]} {...rest} />;
}
