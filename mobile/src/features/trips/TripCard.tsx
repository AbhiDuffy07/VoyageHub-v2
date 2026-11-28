import { Pressable, StyleSheet, View } from 'react-native';
import { CatalogueImage } from '../../components/CatalogueImage';
import { MoneyText, spokenMoney } from '../../components/MoneyText';
import { Text } from '../../components/Text';
import type { TripSummary } from '../../services/backendTypes';
import type { Photo } from '../../services/catalogue/types';
import { elevation } from '../../theme/elevation';
import { useTheme } from '../../theme/useTheme';
import { formatTripDates } from './dates';

interface TripCardProps {
  trip: TripSummary;
  /** The city's photo, or null for the placeholder. */
  hero: Photo | null;
  onPress: () => void;
}

const PHOTO_RATIO = 16 / 9;

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** One saved trip: the city photo with the title on a scrim, then its dates, travellers and budget. */
export function TripCard({ trip, hero, onPress }: TripCardProps) {
  const { colors, rounded, spacing, scheme } = useTheme();
  // An undated trip has no dates to show: its length is the next best fact.
  const when = trip.start_date ? formatTripDates(trip.start_date, trip.days) : plural(trip.days, 'day', 'days');
  const who = plural(trip.travellers, 'traveller', 'travellers');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${trip.title}, ${when}, ${who}, budget ${spokenMoney(trip.budget_minor, trip.budget_currency)}`}
      onPress={onPress}
      style={[styles.card, { backgroundColor: colors.surfaceContainerLowest, borderRadius: rounded.card }, elevation(scheme, 1)]}
    >
      <View>
        <CatalogueImage photo={hero} aspectRatio={PHOTO_RATIO} />
        <View style={[styles.scrim, { backgroundColor: colors.scrim, padding: spacing[3] }]}>
          <Text variant="titleLarge" color="onHeaderBand">
            {trip.title}
          </Text>
        </View>
      </View>
      <View style={[styles.facts, { padding: spacing[4], gap: spacing[3] }]}>
        <View style={styles.fill}>
          <Text>{when}</Text>
          <Text variant="bodySmall" color="onSurfaceVariant">
            {who}
          </Text>
        </View>
        <MoneyText amountMinor={trip.budget_minor} currency={trip.budget_currency} variant="titleMedium" />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { overflow: 'hidden' },
  scrim: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  facts: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  fill: { flex: 1 },
});
