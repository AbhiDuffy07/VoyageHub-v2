import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { elevation } from '../theme/elevation';
import { useTheme } from '../theme/useTheme';
import { IconChevronRight, strokeFor, type AppIcon } from './icons';
import { Text } from './Text';

interface SectionHeaderProps {
  title: string;
  /** A category icon on a small white disc. */
  icon?: AppIcon;
  /** Shows "See all ›" at the end. */
  onSeeAll?: () => void;
  /** A real count shown instead of the words "See all" ("64 ›", City's category rows). */
  count?: number;
}

const BADGE = 36;
const BADGE_ICON = 18;
const CHEVRON = 18;
const TARGET = 48;
const LARGE_TEXT_SCALE = 1.3;
// A long title may shrink to 80% before it wraps past two lines: still well above body size at any scale.
const MIN_TITLE_SCALE = 0.8;

/** A section title on the page ("Beaches & islands", "Cities to explore"), with an optional "See all". */
export function SectionHeader({ title, icon: Icon, onSeeAll, count }: SectionHeaderProps) {
  const { colors, rounded, spacing, scheme } = useTheme();
  // Large text (DESIGN.md: hold at 200%): "See all" becomes its chevron, so the title keeps the width.
  const largeText = useWindowDimensions().fontScale >= LARGE_TEXT_SCALE;
  return (
    <View style={[styles.row, { gap: spacing[3], paddingHorizontal: spacing.gutter }]}>
      {Icon ? (
        <View
          style={[
            styles.badge,
            { borderRadius: rounded.pill, backgroundColor: colors.surfaceContainerLowest },
            elevation(scheme, 1),
            scheme === 'dark' && { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.outlineVariant },
          ]}
        >
          <Icon size={BADGE_ICON} strokeWidth={strokeFor(BADGE_ICON)} color={colors.onSurface} />
        </View>
      ) : null}
      <Text
        variant="titleLarge"
        accessibilityRole="header"
        numberOfLines={2}
        adjustsFontSizeToFit
        minimumFontScale={MIN_TITLE_SCALE}
        style={styles.title}
      >
        {title}
      </Text>
      {onSeeAll ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={count === undefined ? `See all: ${title}` : `See all ${count}: ${title}`}
          onPress={onSeeAll}
          style={[styles.seeAll, { gap: spacing[1] }]}
        >
          {count !== undefined ? (
            <Text variant="labelLarge" color="onSurfaceVariant" style={styles.tabular}>
              {count}
            </Text>
          ) : null}
          {count === undefined && !largeText ? (
            <Text variant="labelLarge" color="onSurfaceVariant">
              See all
            </Text>
          ) : null}
          <IconChevronRight size={CHEVRON} strokeWidth={strokeFor(CHEVRON)} color={colors.onSurfaceVariant} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  badge: { width: BADGE, height: BADGE, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1 },
  tabular: { fontVariant: ['tabular-nums'] },
  seeAll: { minHeight: TARGET, minWidth: TARGET, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' },
});
