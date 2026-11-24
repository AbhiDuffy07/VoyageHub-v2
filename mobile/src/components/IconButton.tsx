import type { LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet } from 'react-native';
import { useTheme } from '../theme/useTheme';

interface IconButtonProps {
  icon: LucideIcon;
  /** Read out by screen readers; every icon button needs one. */
  label: string;
  onPress: () => void;
  /** On a photo the button gets a scrim disc and a white icon. */
  onPhoto?: boolean;
  disabled?: boolean;
}

// DESIGN.md: icon button is a 48dp circle.
const SIZE = 48;
const ICON_SIZE = 24;
// shortcut: whole-button 38% opacity, like Button, until the state layers are built.
const DISABLED_OPACITY = 0.38;

export function IconButton({ icon: Icon, label, onPress, onPhoto = false, disabled = false }: IconButtonProps) {
  const { colors, rounded } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.base,
        { borderRadius: rounded.pill, backgroundColor: onPhoto ? colors.scrim : undefined },
        disabled && styles.disabled,
      ]}
    >
      <Icon size={ICON_SIZE} color={onPhoto ? colors.onHeaderBand : colors.onSurface} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: DISABLED_OPACITY },
});
