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
// Three labels share one pill: they grow with the user's font size only so far (like the tab bar), so counts stay visible.
const LABEL_MAX_SCALE = 1.3;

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
            style={[styles.segment, { paddingHorizontal: spacing[3], borderRadius: rounded.pill, backgroundColor: selected ? colors.primary : undefined }]}
          >
            <Text variant="labelLarge" color={selected ? 'onPrimary' : 'onSurface'} numberOfLines={1} maxFontSizeMultiplier={LABEL_MAX_SCALE}>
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
  // Sized by the label, then sharing what is left: a long label (large text) is never broken mid-word.
  segment: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', minHeight: MIN_HEIGHT, alignItems: 'center', justifyContent: 'center' },
});
