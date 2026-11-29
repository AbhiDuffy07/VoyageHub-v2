import { FlatList, StyleSheet, View } from 'react-native';
import { Button } from '../../components/Button';
import { IconLocation, IconWalk, strokeFor } from '../../components/icons';
import { SectionHeader } from '../../components/SectionHeader';
import { Text } from '../../components/Text';
import { elevation } from '../../theme/elevation';
import { useTheme } from '../../theme/useTheme';
import { CATEGORY_LABELS } from '../catalogue/categoryDisplay';
import { PlaceCard } from '../catalogue/PlaceCard';
import { distanceText } from '../catalogue/placeText';
import type { NearbyPlace } from '../catalogue/showcasePlaces';
import type { NearYou } from './nearYou';
import type { LocationStatus } from './useDeviceLocation';

interface NearYouSectionProps {
  nearYou: NearYou;
  status: LocationStatus;
  /** "Mysore": the example city's name as the catalogue spells it. */
  exampleTitle: string;
  onUseLocation: () => void;
}

// DESIGN.md Near you: wide photo cards (268 x 188).
const CARD_WIDTH = 268;
const CARD_HEIGHT = 188;
const NOTE_ICON = 22;
const WALKING_METRES = 2000;

function note(status: LocationStatus, mode: NearYou['mode'], example: string): { title: string; body: string; action?: string } | null {
  if (mode === 'located') {
    return null;
  }
  if (mode === 'far') {
    return { title: 'No catalogue places near you yet', body: `Showing ${example} as an example until we cover your area.` };
  }
  if (status === 'denied') {
    return { title: `Showing ${example} as an example`, body: 'Location is off for VoyageHub. You can allow it to see places near you.', action: 'Use my location' };
  }
  if (status === 'unavailable') {
    return { title: `Showing ${example} as an example`, body: "Couldn't get your location. Check that location is on.", action: 'Try again' };
  }
  return { title: `Showing ${example} as an example`, body: 'Turn on location to see places near where you are.', action: 'Use my location' };
}

/** "Near you": real places by straight-line distance, from the user or from the example city's centre. */
export function NearYouSection({ nearYou, status, exampleTitle, onUseLocation }: NearYouSectionProps) {
  const { colors, rounded, spacing, scheme } = useTheme();
  const message = note(status, nearYou.mode, exampleTitle);
  return (
    <View style={{ gap: spacing[3] }}>
      <SectionHeader title="Near you" />
      {message ? (
        <View
          style={[
            styles.note,
            {
              marginHorizontal: spacing.gutter,
              padding: spacing.cardPadding,
              gap: spacing[3],
              borderRadius: rounded.card,
              backgroundColor: colors.surfaceContainerLowest,
            },
            elevation(scheme, 1),
            scheme === 'dark' && { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.outlineVariant },
          ]}
        >
          <IconLocation size={NOTE_ICON} strokeWidth={strokeFor(NOTE_ICON)} color={colors.onSurface} />
          <View style={[styles.fill, { gap: spacing[1] }]}>
            <Text variant="titleSmall">{message.title}</Text>
            <Text variant="bodySmall" color="onSurfaceVariant">
              {message.body}
            </Text>
            {message.action ? (
              <View style={[styles.action, { marginTop: spacing[2] }]}>
                <Button variant="tonal" label={message.action} loading={status === 'asking'} onPress={onUseLocation} />
              </View>
            ) : null}
          </View>
        </View>
      ) : null}
      {nearYou.places.length > 0 ? (
        <FlatList
          horizontal
          data={nearYou.places}
          keyExtractor={item => `${item.place.citySlug}/${item.place.key}`}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: spacing[3], paddingHorizontal: spacing.gutter, paddingVertical: spacing[1] }}
          renderItem={({ item }: { item: NearbyPlace }) => (
            <PlaceCard
              place={item.place}
              width={CARD_WIDTH}
              height={CARD_HEIGHT}
              titleVariant="titleMedium"
              subtitleIcon={item.metres < WALKING_METRES ? IconWalk : IconLocation}
              subtitle={`${distanceText(item.metres)} · ${CATEGORY_LABELS[item.place.category]}`}
            />
          )}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  note: { flexDirection: 'row', alignItems: 'flex-start' },
  action: { alignSelf: 'flex-start' },
});
