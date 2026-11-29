import { Pressable, StyleSheet, View } from 'react-native';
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
}

const BADGE = 36;
const BADGE_ICON = 18;
const CHEVRON = 18;
const TARGET = 48;

/** A section title on the page ("Beaches & islands", "Cities to explore"), with an optional "See all". */
export function SectionHeader({ title, icon: Icon, onSeeAll }: SectionHeaderProps) {
  const { colors, rounded, spacing, scheme } = useTheme();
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
      <Text variant="titleLarge" accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      {onSeeAll ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`See all: ${title}`}
          onPress={onSeeAll}
          style={[styles.seeAll, { gap: spacing[1] }]}
        >
          <Text variant="labelLarge" color="onSurfaceVariant">
            See all
          </Text>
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
  seeAll: { minHeight: TARGET, flexDirection: 'row', alignItems: 'center' },
});
