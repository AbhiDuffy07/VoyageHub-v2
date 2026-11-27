import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';
import { useTheme, type ColorName } from '../theme/useTheme';
import { Text } from './Text';

type Variant = 'primary' | 'tonal' | 'text' | 'danger';

interface ButtonProps {
  label: string;
  onPress: () => void;
  /** primary: the one main action per screen. tonal: secondary. text: minor, on cards. danger: destroys data. */
  variant?: Variant;
  loading?: boolean;
  disabled?: boolean;
}

// DESIGN.md: the button's touch target is 48dp; the pill is 48dp tall for primary.
const MIN_TARGET = 48;
// shortcut: whole-button 38% opacity stands in for DESIGN.md's 38% content / 12% container, until the state layers are built.
const DISABLED_OPACITY = 0.38;

const COLOURS: Record<Variant, { background: ColorName | null; content: ColorName }> = {
  primary: { background: 'primary', content: 'onPrimary' },
  tonal: { background: 'primaryContainer', content: 'onPrimaryContainer' },
  text: { background: null, content: 'primary' },
  danger: { background: 'error', content: 'onError' },
};

export function Button({ label, onPress, variant = 'primary', loading = false, disabled = false }: ButtonProps) {
  const theme = useTheme();
  const { background, content } = COLOURS[variant];
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      style={[
        styles.base,
        {
          backgroundColor: background ? theme.colors[background] : undefined,
          borderRadius: theme.rounded.pill,
          paddingHorizontal: theme.spacing[6],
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
  base: { minHeight: MIN_TARGET, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: DISABLED_OPACITY },
});
