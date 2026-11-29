import { Pressable, StyleSheet, View } from 'react-native';
import { IconAdjustmentsHorizontal, IconSearch, strokeFor } from '../../components/icons';
import { Text } from '../../components/Text';
import { elevation } from '../../theme/elevation';
import { useTheme } from '../../theme/useTheme';

interface SearchPillProps {
  onPress: () => void;
}

// DESIGN.md Search: a 56dp white pill at level 1, with a 44dp ink button inside at the end.
const HEIGHT = 56;
const BUTTON = 44;
const ICON = 22;
const BUTTON_INSET = (HEIGHT - BUTTON) / 2;

/**
 * Looks like a search field but is one button: typing happens on Explore (screen-plan S06).
 * The round end is part of the same button: there are no separate filters yet, so it is not its own target.
 */
export function SearchPill({ onPress }: SearchPillProps) {
  const { colors, rounded, spacing, scheme } = useTheme();
  return (
    <Pressable
      accessibilityRole="search"
      accessibilityLabel="Search cities and places"
      accessibilityHint="Opens search on Explore"
      onPress={onPress}
      style={[
        styles.pill,
        {
          backgroundColor: colors.surfaceContainerLowest,
          borderRadius: rounded.pill,
          paddingLeft: spacing[5],
          paddingRight: BUTTON_INSET,
          gap: spacing[3],
          marginHorizontal: spacing.gutter,
        },
        elevation(scheme, 1),
        scheme === 'dark' && { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.outlineVariant },
      ]}
    >
      <IconSearch size={ICON} strokeWidth={strokeFor(ICON)} color={colors.onSurfaceVariant} />
      <Text variant="bodyLarge" color="onSurfaceVariant" numberOfLines={1} style={styles.fill}>
        Search cities and places
      </Text>
      <View style={[styles.button, { borderRadius: rounded.pill, backgroundColor: colors.navActive }]}>
        <IconAdjustmentsHorizontal size={ICON} strokeWidth={strokeFor(ICON)} color={colors.onNavActive} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: { minHeight: HEIGHT, flexDirection: 'row', alignItems: 'center' },
  fill: { flex: 1 },
  button: { width: BUTTON, height: BUTTON, alignItems: 'center', justifyContent: 'center' },
});
