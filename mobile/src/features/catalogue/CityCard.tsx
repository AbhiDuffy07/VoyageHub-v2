import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { CatalogueImage } from '../../components/CatalogueImage';
import { Card } from '../../components/Card';
import { Skeleton } from '../../components/Skeleton';
import { Text } from '../../components/Text';
import type { IndexCity } from '../../services/catalogue/types';
import { useTheme } from '../../theme/useTheme';
import { countryName } from './search';

const THUMB_WIDTH = 96;
const THUMB_RATIO = 4 / 3;
const SKELETON_ROWS = 4;
const SKELETON_ROW_HEIGHT = 104;

interface CityCardProps {
  city: IndexCity;
  onOpen: (city: IndexCity) => void;
}

/** One city in a list: photo, name, country. Opens the city page. */
export const CityCard = memo(function CityCardRow({ city, onOpen }: CityCardProps) {
  const { spacing } = useTheme();
  const country = countryName(city.country_iso);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={country ? `${city.title}, ${country}` : city.title}
      onPress={() => onOpen(city)}
    >
      <Card>
        <View style={[styles.row, { gap: spacing[3] }]}>
          <CatalogueImage photo={city.hero} aspectRatio={THUMB_RATIO} width={THUMB_WIDTH} />
          <View style={styles.text}>
            <Text variant="titleMedium">{city.title}</Text>
            {country ? <Text color="onSurfaceVariant">{country}</Text> : null}
          </View>
        </View>
      </Card>
    </Pressable>
  );
});

/** Grey rows shaped like city cards, while the list loads. */
export function CityListSkeleton() {
  const { spacing } = useTheme();
  return (
    <View testID="cities-loading" style={{ gap: spacing.rowGap }}>
      {Array.from({ length: SKELETON_ROWS }, (_, row) => (
        <Skeleton key={row} height={SKELETON_ROW_HEIGHT} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  text: { flex: 1 },
});
