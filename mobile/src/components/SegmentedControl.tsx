import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '../theme/useTheme';
import { Text } from './Text';

interface SegmentedControlProps<T extends string> {
  /** Names the group for screen readers ("Trips"). */
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

// DESIGN.md: pills, and every target at least 48dp.
const MIN_HEIGHT = 48;

/** A pill with one choice always selected, such as Upcoming · Past · Saved. */
export function SegmentedControl<T extends string>({ label, options, value, onChange }: SegmentedControlProps<T>) {
  const { colors, rounded, spacing } = useTheme();
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={label}
      style={[styles.row, { backgroundColor: colors.surfaceContainerHigh, borderRadius: rounded.pill, padding: spacing[1] }]}
    >
      {options.map(option => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityLabel={option.label}
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            style={[styles.segment, { borderRadius: rounded.pill, backgroundColor: selected ? colors.primary : undefined }]}
          >
            <Text variant="labelLarge" color={selected ? 'onPrimary' : 'onSurface'}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  segment: { flex: 1, minHeight: MIN_HEIGHT, alignItems: 'center', justifyContent: 'center' },
});
