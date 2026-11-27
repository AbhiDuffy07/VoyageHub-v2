import { StyleSheet, View } from 'react-native';
import { CatalogueImage } from '../../components/CatalogueImage';
import { MoneyText, spokenMoney } from '../../components/MoneyText';
import { SourceCredit } from '../../components/SourceCredit';
import { Text } from '../../components/Text';
import { Ticket } from '../../components/Ticket';
import type { Photo } from '../../services/catalogue/types';
import { useTheme } from '../../theme/useTheme';
import { HERO_RATIO } from '../city/CitySections';

interface TripHeaderProps {
  title: string;
  /** The city's cover photo, or null for the placeholder. */
  cover: Photo | null;
  cityTitle: string;
  /** Already formatted ("12–15 Mar"), or null when the trip has no start date. */
  dates: string | null;
  days: number;
  travellers: number;
  budgetMinor: number;
  currency: string;
}

// DESIGN.md Ticket: the trip header overlaps the cover photo by about 44dp.
const OVERLAP = 44;

/** The one place the ticket shows a trip: cover photo, then the navy-band ticket over it, with the budget as its stub. */
export function TripHeader({ title, cover, cityTitle, dates, days, travellers, budgetMinor, currency }: TripHeaderProps) {
  const { spacing } = useTheme();
  const coverSubject = `Photo of ${cover?.caption ?? cityTitle}`;
  const facts = [
    { label: 'Dates', text: dates ?? 'Not set' },
    { label: 'Days', text: String(days) },
    { label: 'Travellers', text: String(travellers) },
  ];
  return (
    <View style={{ gap: spacing[2] }}>
      <CatalogueImage photo={cover} aspectRatio={HERO_RATIO} accessibilityLabel={coverSubject} />
      <View style={[styles.overlap, { marginTop: -OVERLAP, paddingHorizontal: spacing[2] }]}>
        <Ticket title={title} facts={facts} overPhoto>
          <View accessible accessibilityLabel={`Budget: ${spokenMoney(budgetMinor, currency)}`} style={{ gap: spacing[1] }}>
            <Text variant="labelSmallCaps" color="onSurfaceVariant" style={styles.caps}>
              Budget
            </Text>
            <MoneyText amountMinor={budgetMinor} currency={currency} variant="titleLarge" />
          </View>
        </Ticket>
      </View>
      {cover ? <SourceCredit credit={cover.credit} subject={coverSubject} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  overlap: { zIndex: 1 },
  caps: { textTransform: 'uppercase' },
});
