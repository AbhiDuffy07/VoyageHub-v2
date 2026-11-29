import { Pressable, StyleSheet, View } from 'react-native';
import { IconLayoutCards, IconMap2, strokeFor, type AppIcon } from '../../components/icons';
import { useTheme } from '../../theme/useTheme';

export type ExploreMode = 'cards' | 'map';

// DESIGN.md: pills, and every target at least 48dp.
const SEGMENT_WIDTH = 64;
const SEGMENT_HEIGHT = 48;
const ICON = 20;

const SEGMENTS: { mode: ExploreMode; label: string; icon: AppIcon }[] = [
  { mode: 'cards', label: 'Cards', icon: IconLayoutCards },
  { mode: 'map', label: 'Map', icon: IconMap2 },
];

/** Cards · Map: the swipe stack, or the same places as a map preview. */
export function ModeToggle({ mode, onChange }: { mode: ExploreMode; onChange: (mode: ExploreMode) => void }) {
  const { colors, rounded, spacing, scheme } = useTheme();
  const onBackground = scheme === 'dark' ? colors.navActive : colors.surfaceContainerLowest;
  const onIcon = scheme === 'dark' ? colors.onNavActive : colors.onSurface;
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel="Explore view"
      style={[styles.row, { padding: spacing[1], borderRadius: rounded.pill, backgroundColor: colors.surfaceContainerHigh }]}
    >
      {SEGMENTS.map(({ mode: segment, label, icon: Icon }) => {
        const selected = segment === mode;
        return (
          <Pressable
            key={segment}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected }}
            onPress={() => onChange(segment)}
            style={[styles.segment, { borderRadius: rounded.pill }, selected && { backgroundColor: onBackground }]}
          >
            <Icon size={ICON} strokeWidth={strokeFor(ICON)} color={selected ? onIcon : colors.onSurfaceVariant} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  segment: { width: SEGMENT_WIDTH, height: SEGMENT_HEIGHT, alignItems: 'center', justifyContent: 'center' },
});
