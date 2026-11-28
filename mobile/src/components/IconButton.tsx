import { Pressable, StyleSheet } from 'react-native';
import { useTheme } from '../theme/useTheme';
import { strokeFor, type AppIcon } from './icons';

interface IconButtonProps {
  icon: AppIcon;
  /** Shown instead of `icon` while `selected` (a filled heart). Without it the outline icon is filled with the primary colour. */
  selectedIcon?: AppIcon;
  /** Read out by screen readers; every icon button needs one. */
  label: string;
  onPress: () => void;
  /** On a photo the button sits on light glass (DESIGN.md "Glass and photo"). */
  onPhoto?: boolean;
  disabled?: boolean;
  /** A toggle that is on (a saved heart): filled icon in primary, announced as selected. */
  selected?: boolean;
  /** 28dp visible (the (i) credit button); the hit area still reaches 48dp. */
  compact?: boolean;
}

// DESIGN.md: icon buttons are 44dp circles; the touch target is always 48dp.
const SIZE = 44;
const COMPACT_SIZE = 28;
const TARGET = 48;
const ICON_SIZE = 22;
const COMPACT_ICON_SIZE = 16;
// shortcut: whole-button 38% opacity, like Button, until the state layers are built.
const DISABLED_OPACITY = 0.38;

export function IconButton({ icon, selectedIcon, label, onPress, onPhoto = false, disabled = false, selected = false, compact = false }: IconButtonProps) {
  const { colors, rounded } = useTheme();
  const Icon = selected && selectedIcon ? selectedIcon : icon;
  const size = compact ? COMPACT_SIZE : SIZE;
  const iconSize = compact ? COMPACT_ICON_SIZE : ICON_SIZE;
  const inset = (TARGET - size) / 2;
  const idle = onPhoto ? colors.onGlass : colors.onSurface;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={{ top: inset, bottom: inset, left: inset, right: inset }}
      style={[
        styles.base,
        { width: size, height: size, borderRadius: rounded.pill, backgroundColor: onPhoto ? colors.glass : undefined },
        disabled && styles.disabled,
      ]}
    >
      <Icon
        size={iconSize}
        strokeWidth={strokeFor(iconSize)}
        color={selected ? colors.primary : idle}
        fill={selected && !selectedIcon ? colors.primary : undefined}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: DISABLED_OPACITY },
});
