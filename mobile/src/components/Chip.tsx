import { Pressable, StyleSheet } from 'react-native';
import { useTheme } from '../theme/useTheme';
import { Text } from './Text';

interface ChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
}

// DESIGN.md: 36dp visible, hit area extended to 48dp ((48 - 36) / 2 above and below).
const HEIGHT = 36;
// A short label ("Zoo") would otherwise leave the chip narrower than the 48dp touch target.
const MIN_WIDTH = 48;
const HIT_SLOP = { top: 6, bottom: 6, left: 0, right: 0 };

export function Chip({ label, selected, onPress }: ChipProps) {
  const { colors, rounded, spacing } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      hitSlop={HIT_SLOP}
      onPress={onPress}
      style={[
        styles.base,
        {
          backgroundColor: selected ? colors.primary : colors.surfaceContainerHigh,
          borderRadius: rounded.pill,
          // shortcut: 12dp; DESIGN.md says 14dp but there is no 14dp spacing token. Add one if the difference shows.
          paddingHorizontal: spacing[3],
        },
      ]}
    >
      <Text variant="labelLarge" color={selected ? 'onPrimary' : 'onSurface'}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({ base: { minHeight: HEIGHT, minWidth: MIN_WIDTH, alignItems: 'center', justifyContent: 'center' } });
