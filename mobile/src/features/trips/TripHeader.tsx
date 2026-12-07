import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CatalogueImage } from '../../components/CatalogueImage';
import { CreditSheet } from '../../components/CreditSheet';
import { GlassView } from '../../components/GlassView';
import { IconButton } from '../../components/IconButton';
import { IconArrowLeft, IconCalendar, IconInfoCircle, IconTrash, IconUsers, strokeFor } from '../../components/icons';
import { Text } from '../../components/Text';
import type { Photo } from '../../services/catalogue/types';
import { useTheme } from '../../theme/useTheme';

interface TripHeaderProps {
  title: string;
  /** The city's cover photo, or null for the placeholder. */
  cover: Photo | null;
  cityTitle: string;
  /** Already formatted ("12–15 Mar 2027"), or null when the trip has no dates. */
  dates: string | null;
  days: number;
  travellers: number;
  onBack: () => void;
  /** Opens the delete confirmation. Left out: no delete button (the draft has none). */
  onDelete?: () => void;
  deleting?: boolean;
}

// Mockup 18: the cover is about three quarters as tall as it is wide, and the title bar overlaps its bottom edge.
export const COVER_RATIO = 1.3;
const FACT_ICON = 18;

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** DESIGN.md Trip header: the cover photo under the status bar, with a dark glass title bar (title, dates, travellers). */
export function TripHeader({ title, cover, cityTitle, dates, days, travellers, onBack, onDelete, deleting = false }: TripHeaderProps) {
  const { colors, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const [creditOpen, setCreditOpen] = useState(false);
  const when = dates ?? `${plural(days, 'day', 'days')} · no dates yet`;
  const who = plural(travellers, 'traveller', 'travellers');
  return (
    <View>
      <CatalogueImage photo={cover} aspectRatio={COVER_RATIO} accessibilityLabel={`Photo of ${cover?.caption ?? cityTitle}`} />
      <View style={[styles.topRow, { top: insets.top + spacing[2], left: spacing.gutter, gap: spacing[2] }]}>
        <IconButton onPhoto icon={IconArrowLeft} label="Back" onPress={onBack} />
        {cover ? <IconButton onPhoto compact icon={IconInfoCircle} label="Photo credit" onPress={() => setCreditOpen(true)} /> : null}
      </View>
      {onDelete ? (
        <View style={[styles.topRight, { top: insets.top + spacing[2], right: spacing.gutter }]}>
          <IconButton onPhoto icon={IconTrash} label="Delete trip" onPress={onDelete} disabled={deleting} />
        </View>
      ) : null}
      <GlassView
        tone="ink"
        style={[styles.bar, { left: spacing.gutter, right: spacing.gutter, bottom: spacing[3], padding: spacing[4], gap: spacing[1] }]}
      >
        <Text variant="headlineSmall" color="onGlassInk" accessibilityRole="header" numberOfLines={2}>
          {title}
        </Text>
        <View style={[styles.facts, { columnGap: spacing[3], rowGap: spacing[1] }]}>
          <View style={[styles.fact, { gap: spacing[1] }]} accessible accessibilityLabel={dates ? `Dates: ${dates}` : when}>
            <IconCalendar size={FACT_ICON} strokeWidth={strokeFor(FACT_ICON)} color={colors.onGlassInk} />
            <Text color="onGlassInk">{when}</Text>
          </View>
          <View style={[styles.fact, { gap: spacing[1] }]} accessible accessibilityLabel={who}>
            <IconUsers size={FACT_ICON} strokeWidth={strokeFor(FACT_ICON)} color={colors.onGlassInk} />
            <Text color="onGlassInk">{who}</Text>
          </View>
        </View>
      </GlassView>
      {cover ? <CreditSheet visible={creditOpen} onClose={() => setCreditOpen(false)} photo={cover} name={cover.caption ?? cityTitle} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  topRow: { position: 'absolute', alignItems: 'flex-start' },
  topRight: { position: 'absolute' },
  bar: { position: 'absolute' },
  facts: { flexDirection: 'row', flexWrap: 'wrap' },
  fact: { flexDirection: 'row', alignItems: 'center' },
});
