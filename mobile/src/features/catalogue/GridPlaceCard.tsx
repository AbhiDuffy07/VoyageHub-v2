import { memo, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { CatalogueImage } from '../../components/CatalogueImage';
import { CreditSheet } from '../../components/CreditSheet';
import { IconButton } from '../../components/IconButton';
import { IconInfoCircle, strokeFor } from '../../components/icons';
import { Text } from '../../components/Text';
import { elevation } from '../../theme/elevation';
import { useTheme } from '../../theme/useTheme';
import { CATEGORY_ICONS, CATEGORY_LABELS } from './categoryDisplay';
import { PlaceHeartButton } from './PlaceHeartButton';
import { toPlaceRef } from './placeText';
import type { ShowcasePlace } from './showcasePlaces';

interface GridPlaceCardProps {
  place: ShowcasePlace;
  width: number;
  /** The Attractions grid names the category under the name; the Overview rows sit under a category title already. */
  showCategory?: boolean;
}

// The mockups' grid photo is a little taller than wide.
const PHOTO_RATIO = 1.18;
const CATEGORY_ICON = 14;

/** DESIGN.md "Grid card": the photo with its heart and (i); the name and category sit below it. */
export const GridPlaceCard = memo(function GridPlaceCardView({ place, width, showCategory = false }: GridPlaceCardProps) {
  const { colors, rounded, spacing, scheme } = useTheme();
  const ref = useMemo(() => toPlaceRef(place), [place]);
  const [creditOpen, setCreditOpen] = useState(false);
  const Icon = CATEGORY_ICONS[place.category];
  return (
    <View style={{ width, gap: spacing[2] }}>
      <View style={[{ height: width * PHOTO_RATIO, borderRadius: rounded.photo, backgroundColor: colors.photoPlaceholder }, elevation(scheme, 1)]}>
        <View style={[StyleSheet.absoluteFill, styles.clip, { borderRadius: rounded.photo }]}>
          <CatalogueImage photo={place.photo} fill accessibilityLabel={`Photo of ${place.name}`} />
        </View>
        <View pointerEvents="box-none" style={[styles.top, { padding: spacing[2] }]}>
          <IconButton compact onPhoto icon={IconInfoCircle} label={`Photo credit for ${place.name}`} onPress={() => setCreditOpen(true)} />
          <PlaceHeartButton place={ref} />
        </View>
      </View>
      <View style={{ gap: spacing[1] }}>
        <Text variant="titleSmall" numberOfLines={2}>
          {place.name}
        </Text>
        {showCategory ? (
          <View style={[styles.row, { gap: spacing[1] }]}>
            <Icon size={CATEGORY_ICON} strokeWidth={strokeFor(CATEGORY_ICON)} color={colors.onSurfaceVariant} />
            <Text variant="bodySmall" color="onSurfaceVariant" numberOfLines={1} style={styles.fill}>
              {CATEGORY_LABELS[place.category]}
            </Text>
          </View>
        ) : null}
      </View>
      <CreditSheet visible={creditOpen} onClose={() => setCreditOpen(false)} photo={place.photo} name={place.name} />
    </View>
  );
});

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'center' },
  fill: { flex: 1 },
});
