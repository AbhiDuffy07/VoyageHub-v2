import { Pressable, StyleSheet, View } from 'react-native';
import { IconLayoutCards, IconMap2, strokeFor } from '../../components/icons';
import { notify } from '../../services/notify';
import { useTheme } from '../../theme/useTheme';

// DESIGN.md: pills, and every target at least 48dp.
const SEGMENT_WIDTH = 64;
const SEGMENT_HEIGHT = 48;
const ICON = 20;
const OFF_OPACITY = 0.38;

/**
 * Cards · Map. Map mode arrives with the City map in the next release (one map preview, built once), so here it
 * is shown but switched off: tapping it says so instead of doing nothing.
 */
export function ModeToggle() {
  const { colors, rounded, spacing, scheme } = useTheme();
  const onBackground = scheme === 'dark' ? colors.navActive : colors.surfaceContainerLowest;
  const onIcon = scheme === 'dark' ? colors.onNavActive : colors.onSurface;
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel="Explore view"
      style={[styles.row, { padding: spacing[1], borderRadius: rounded.pill, backgroundColor: colors.surfaceContainerHigh }]}
    >
      <View
        accessible
        accessibilityRole="tab"
        accessibilityLabel="Cards"
        accessibilityState={{ selected: true }}
        style={[styles.segment, { borderRadius: rounded.pill, backgroundColor: onBackground }]}
      >
        <IconLayoutCards size={ICON} strokeWidth={strokeFor(ICON)} color={onIcon} />
      </View>
      <Pressable
        accessibilityRole="tab"
        accessibilityLabel="Map, coming soon"
        accessibilityState={{ selected: false, disabled: true }}
        onPress={() => notify('Map coming soon')}
        style={[styles.segment, styles.off, { borderRadius: rounded.pill }]}
      >
        <IconMap2 size={ICON} strokeWidth={strokeFor(ICON)} color={colors.onSurfaceVariant} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  segment: { width: SEGMENT_WIDTH, height: SEGMENT_HEIGHT, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: OFF_OPACITY },
});
