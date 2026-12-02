import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button } from '../../components/Button';
import { CatalogueImage } from '../../components/CatalogueImage';
import { CreditSheet } from '../../components/CreditSheet';
import { IconButton } from '../../components/IconButton';
import { IconInfoCircle, strokeFor } from '../../components/icons';
import { Text } from '../../components/Text';
import { elevation } from '../../theme/elevation';
import { useTheme } from '../../theme/useTheme';
import { CATEGORY_ICONS, CATEGORY_LABELS } from './categoryDisplay';
import { PlaceHeartButton } from './PlaceHeartButton';
import { placeSubtitle, toPlaceRef } from './placeText';
import type { ShowcasePlace } from './showcasePlaces';

interface MapPlaceCardProps {
  place: ShowcasePlace;
  /** Explore opens the place's city (there is no place page yet); City leaves it out. */
  action?: { label: string; onPress: () => void };
}

// 112 dp: above the 96 dp line, so the photo carries its own (i) (DESIGN.md "Photo credit").
const PHOTO = 112;
const TAG_ICON = 14;

/** The selected map place: photo with its credit, category, name, place, heart. */
export function MapPlaceCard({ place, action }: MapPlaceCardProps) {
  const { colors, rounded, spacing, scheme } = useTheme();
  const ref = useMemo(() => toPlaceRef(place), [place]);
  const [creditOpen, setCreditOpen] = useState(false);
  const Icon = CATEGORY_ICONS[place.category];
  return (
    <View
      testID="map-place-card"
      style={[
        styles.row,
        { gap: spacing[4], padding: spacing[3], borderRadius: rounded.card, backgroundColor: colors.surfaceContainerLowest },
        elevation(scheme, 2),
        scheme === 'dark' && { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.outlineVariant },
      ]}
    >
      <View style={[styles.photo, { borderRadius: rounded.card, backgroundColor: colors.photoPlaceholder }]}>
        <CatalogueImage photo={place.photo} fill accessibilityLabel={`Photo of ${place.name}`} />
        <View style={[styles.credit, { padding: spacing[1] }]}>
          <IconButton compact onPhoto icon={IconInfoCircle} label={`Photo credit for ${place.name}`} onPress={() => setCreditOpen(true)} />
        </View>
      </View>
      <View style={[styles.fill, { gap: spacing[1] }]}>
        <View style={[styles.tag, { gap: spacing[1], borderRadius: rounded.pill, backgroundColor: colors.surfaceContainer, paddingHorizontal: spacing[2], paddingVertical: spacing[1] }]}>
          <Icon size={TAG_ICON} strokeWidth={strokeFor(TAG_ICON)} color={colors.onSurface} />
          <Text variant="labelMedium">{CATEGORY_LABELS[place.category]}</Text>
        </View>
        <Text variant="titleMedium" numberOfLines={2}>
          {place.name}
        </Text>
        <Text variant="bodyMedium" color="onSurfaceVariant" numberOfLines={1}>
          {placeSubtitle(place)}
        </Text>
        <View style={[styles.actions, { gap: spacing[2] }]}>
          {action ? <Button variant="tonal" label={action.label} onPress={action.onPress} /> : null}
          <PlaceHeartButton place={ref} onPhoto={false} />
        </View>
      </View>
      <CreditSheet visible={creditOpen} onClose={() => setCreditOpen(false)} photo={place.photo} name={place.name} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  fill: { flex: 1 },
  photo: { width: PHOTO, height: PHOTO, overflow: 'hidden' },
  credit: { position: 'absolute', right: 0, bottom: 0 },
  tag: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start' },
  actions: { flexDirection: 'row', alignItems: 'center' },
});
