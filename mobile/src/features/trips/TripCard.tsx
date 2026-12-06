import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { GlassView } from '../../components/GlassView';
import { IconArrowUpRight, IconClock, strokeFor } from '../../components/icons';
import { spokenMoney } from '../../components/MoneyText';
import { PhotoCard } from '../../components/PhotoCard';
import { Text } from '../../components/Text';
import type { TripSummary } from '../../services/backendTypes';
import type { Photo } from '../../services/catalogue/types';
import { useTheme } from '../../theme/useTheme';
import { countdown, formatTripDates, toIsoDate } from './dates';

interface TripCardProps {
  trip: TripSummary;
  /** The city's photo, or null for the placeholder. */
  hero: Photo | null;
  onPress: () => void;
  /** "YYYY-MM-DD"; defaults to the phone's today. */
  today?: string;
}

// DESIGN.md My Trips: large photo-first cards, 272 dp tall.
const HEIGHT = 272;
const OPEN = 48;
const OPEN_ICON = 22;
const TAG_ICON = 16;

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

function CountdownTag({ text }: { text: string }) {
  const { colors, rounded, spacing } = useTheme();
  const dated = text !== 'No dates yet';
  const content = (
    <>
      <IconClock size={TAG_ICON} strokeWidth={strokeFor(TAG_ICON)} color={dated ? colors.onAccent : colors.onGlass} />
      <Text variant="labelLarge" color={dated ? 'onAccent' : 'onGlass'}>
        {text}
      </Text>
    </>
  );
  const style = [styles.tag, { gap: spacing[1], paddingHorizontal: spacing[3], paddingVertical: spacing[2] }];
  // "In 104 days" on the accent; "No dates yet" on glass (DESIGN.md).
  return dated ? (
    <View pointerEvents="none" style={[style, { backgroundColor: colors.accent, borderRadius: rounded.pill }]}>
      {content}
    </View>
  ) : (
    <GlassView pointerEvents="none" radius="pill" style={style}>
      {content}
    </GlassView>
  );
}

/** One saved trip: the city photo with a countdown tag, and the title, dates and travellers on a glass label. */
export function TripCard({ trip, hero, onPress, today = toIsoDate(new Date()) }: TripCardProps) {
  const { colors, rounded, spacing } = useTheme();
  const { width } = useWindowDimensions();
  // An undated trip has no dates to show: its length is the next best fact.
  const when = trip.start_date ? formatTripDates(trip.start_date, trip.days) : plural(trip.days, 'day', 'days');
  const who = plural(trip.travellers, 'traveller', 'travellers');
  const tag = countdown(trip.start_date, trip.days, today);
  return (
    <PhotoCard
      photo={hero}
      title={trip.title}
      subtitle={`${when} · ${who}`}
      subtitleIcon={null}
      titleVariant="titleMedium"
      width={width - 2 * spacing.gutter}
      height={HEIGHT}
      accessibilityLabel={`${trip.title}, ${when}, ${who}, budget ${spokenMoney(trip.budget_minor, trip.budget_currency)}, ${tag}`}
      badge={<CountdownTag text={tag} />}
      trailing={
        <View style={[styles.open, { width: OPEN, height: OPEN, borderRadius: rounded.pill, backgroundColor: colors.navActive }]}>
          <IconArrowUpRight size={OPEN_ICON} strokeWidth={strokeFor(OPEN_ICON)} color={colors.onNavActive} />
        </View>
      }
      onPress={onPress}
    />
  );
}

const styles = StyleSheet.create({
  tag: { flexDirection: 'row', alignItems: 'center' },
  open: { alignItems: 'center', justifyContent: 'center' },
});
