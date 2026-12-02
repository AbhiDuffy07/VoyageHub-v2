import { useNavigation } from '@react-navigation/native';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Chip } from '../../components/Chip';
import { EmptyState } from '../../components/EmptyState';
import { IconMapPinOff } from '../../components/icons';
import { useTheme } from '../../theme/useTheme';
import { MapPlaceCard } from '../catalogue/MapPlaceCard';
import { MapPreview } from '../catalogue/MapPreview';
import type { ShowcasePlace } from '../catalogue/showcasePlaces';

interface CityGroup {
  slug: string;
  title: string;
  places: ShowcasePlace[];
}

/** The loaded places by city, in the order they first appear (Explore's mixed deck order). */
function byCity(places: ShowcasePlace[]): CityGroup[] {
  const groups = new Map<string, CityGroup>();
  for (const place of places) {
    if (place.lat === null || place.long === null) {
      continue; // a card, never a pin
    }
    const group = groups.get(place.citySlug) ?? { slug: place.citySlug, title: place.cityTitle, places: [] };
    groups.set(place.citySlug, { ...group, places: [...group.places, place] });
  }
  return [...groups.values()];
}

/**
 * Explore › Map: the chosen category's places, one city at a time. The places come from cities around the world,
 * and one static preview can only show one of them sensibly, so a row of city chips picks which.
 */
export function ExploreMap({ places }: { places: ShowcasePlace[] }) {
  const { spacing } = useTheme();
  const navigation = useNavigation();
  const cities = useMemo(() => byCity(places), [places]);
  const [citySlug, setCitySlug] = useState<string | null>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const city = cities.find(c => c.slug === citySlug) ?? cities[0];

  if (!city) {
    return (
      <View style={{ paddingHorizontal: spacing.gutter }}>
        <EmptyState icon={IconMapPinOff} message="None of these places have map coordinates yet." />
      </View>
    );
  }
  const selected = city.places.find(p => p.key === selectedKey) ?? city.places[0];

  return (
    <View style={[styles.fill, { gap: spacing[3] }]}>
      {cities.length > 1 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          accessibilityLabel="Cities"
          style={styles.strip}
          contentContainerStyle={{ gap: spacing[2], paddingHorizontal: spacing.gutter, paddingVertical: spacing[1] }}
        >
          {cities.map(c => (
            <Chip
              key={c.slug}
              // No count here: it would be the pins only (places with coordinates), not the city's one place count.
              label={c.title}
              selected={c.slug === city.slug}
              onPress={() => {
                setCitySlug(c.slug);
                setSelectedKey(null);
              }}
            />
          ))}
        </ScrollView>
      ) : null}
      <View style={[styles.fill, { gap: spacing[3], paddingHorizontal: spacing.gutter }]}>
        <MapPreview places={city.places} selectedKey={selected.key} onSelect={setSelectedKey} style={styles.fill} />
        <MapPlaceCard
          place={selected}
          action={{ label: `Open ${selected.cityTitle}`, onPress: () => navigation.navigate('City', { slug: selected.citySlug, title: selected.cityTitle }) }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 }, strip: { flexGrow: 0 } });
