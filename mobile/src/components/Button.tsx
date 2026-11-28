import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';
import { useTheme, type ColorName } from '../theme/useTheme';
import { Text } from './Text';

type Variant = 'primary' | 'accent' | 'tonal' | 'text' | 'danger';

interface ButtonProps {
  label: string;
  onPress: () => void;
  /** primary: the one main action per screen. accent: lime, for "Next" and "Get started". tonal: secondary. text: minor, on cards. danger: destroys data. */
  variant?: Variant;
  loading?: boolean;
  disabled?: boolean;
}

// DESIGN.md Buttons: primary 56dp, accent 48dp, tonal 44dp. The touch target is always 48dp.
const TARGET = 48;
const HEIGHTS: Record<Variant, number> = { primary: 56, accent: 48, tonal: 44, text: 48, danger: 48 };
// shortcut: whole-button 38% opacity stands in for DESIGN.md's 38% content / 12% container, until the state layers are built.
const DISABLED_OPACITY = 0.38;

const COLOURS: Record<Variant, { background: ColorName | null; content: ColorName }> = {
  primary: { background: 'primary', content: 'onPrimary' },
  accent: { background: 'accent', content: 'onAccent' },
  tonal: { background: 'primaryContainer', content: 'onPrimaryContainer' },
  text: { background: null, content: 'primary' },
  danger: { background: 'error', content: 'onError' },
};

export function Button({ label, onPress, variant = 'primary', loading = false, disabled = false }: ButtonProps) {
  const theme = useTheme();
  const { background, content } = COLOURS[variant];
  const inactive = disabled || loading;
  const height = HEIGHTS[variant];
  const inset = Math.max(0, (TARGET - height) / 2);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      hitSlop={{ top: inset, bottom: inset, left: 0, right: 0 }}
      onPress={onPress}
      style={[
        styles.base,
        {
          minHeight: height,
          backgroundColor: background ? theme.colors[background] : undefined,
          borderRadius: theme.rounded.pill,
          paddingHorizontal: variant === 'primary' ? theme.spacing[6] : theme.spacing[5],
        },
        disabled && styles.disabled,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={theme.colors[content]} />
      ) : (
        <Text variant="labelLarge" color={content}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: DISABLED_OPACITY },
});
