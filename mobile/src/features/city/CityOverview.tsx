import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SectionHeader } from '../../components/SectionHeader';
import { Text } from '../../components/Text';
import type { CategoryKey } from '../../services/catalogue/categories';
import type { CityFile } from '../../services/catalogue/types';
import { openLink } from '../../services/openLink';
import { useTheme } from '../../theme/useTheme';
import { CATEGORY_ICONS, CATEGORY_LABELS } from '../catalogue/categoryDisplay';
import { GridPlaceCard } from '../catalogue/GridPlaceCard';
import { GettingAround } from './CitySections';
import { creditLine, leadSentences, readableText, type CityView } from './cityView';

interface CityOverviewProps {
  city: CityFile;
  view: CityView;
  /** A row's count opens Attractions with that category chosen. */
  onOpenCategory: (key: CategoryKey) => void;
}

const ROW_CARD = 168;
const ROW_LIMIT = 10;
// A one-line link is 20 dp tall; this brings its touch target to 48 dp.
const LINK_SLOP = { top: 14, bottom: 14, left: 8, right: 8 };

function Summary({ city }: { city: CityFile }) {
  const { spacing } = useTheme();
  const [open, setOpen] = useState(false);
  if (!city.summary) {
    return (
      <Text color="onSurfaceVariant" style={{ paddingHorizontal: spacing.gutter }}>
        No summary yet.
      </Text>
    );
  }
  const { credit } = city.summary;
  const full = readableText(city.summary.text);
  const lead = leadSentences(full);
  const canExpand = lead.length < full.length;
  return (
    <View style={{ gap: spacing[2], paddingHorizontal: spacing.gutter }}>
      {/* The credited source text itself, shortened on screen to its first sentences: nothing is reworded or added. */}
      <Text variant="bodyLarge">{open || !canExpand ? full : lead}</Text>
      <View style={[styles.row, styles.wrap, { columnGap: spacing[4], rowGap: spacing[1] }]}>
        {canExpand ? (
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} hitSlop={LINK_SLOP} onPress={() => setOpen(value => !value)}>
            <Text variant="labelLarge" style={styles.underline}>
              {open ? 'Show less' : 'Read more'}
            </Text>
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`Summary: ${credit.attribution}. Opens the source page.`}
          hitSlop={LINK_SLOP}
          onPress={() => openLink(credit.source_url)}
        >
          <Text variant="bodySmall" color="onSurfaceVariant">
            {creditLine(credit)}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

/** City › Overview: the summary, one row per category (each place once), and getting around. */
export function CityOverview({ city, view, onOpenCategory }: CityOverviewProps) {
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing[8], paddingTop: spacing[5] }}>
      <Summary city={city} />
      {view.overviewRows.map(row => (
        <View key={row.key} style={{ gap: spacing[3] }}>
          <SectionHeader title={CATEGORY_LABELS[row.key]} icon={CATEGORY_ICONS[row.key]} count={row.count} onSeeAll={() => onOpenCategory(row.key)} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing[3], paddingHorizontal: spacing.gutter }}>
            {row.places.slice(0, ROW_LIMIT).map(place => (
              <GridPlaceCard key={place.key} place={place} width={ROW_CARD} />
            ))}
          </ScrollView>
        </View>
      ))}
      {view.placeCount === 0 ? (
        <Text color="onSurfaceVariant" style={{ paddingHorizontal: spacing.gutter }}>
          No photographed places yet.
        </Text>
      ) : null}
      <GettingAround data={city.getting_around} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  wrap: { flexWrap: 'wrap' },
  underline: { textDecorationLine: 'underline' },
});
