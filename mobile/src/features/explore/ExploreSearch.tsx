import { forwardRef, useDeferredValue, useMemo, useState, type ComponentRef } from 'react';
import { FlatList, Pressable, StyleSheet, View, type TextInput } from 'react-native';
import { CatalogueImage } from '../../components/CatalogueImage';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { IconSearchOff } from '../../components/icons';
import { Text } from '../../components/Text';
import { TextField } from '../../components/TextField';
import { useNavigation } from '@react-navigation/native';
import type { IndexCity } from '../../services/catalogue/types';
import { useGetCitiesQuery } from '../../services/catalogueApi';
import { useTheme } from '../../theme/useTheme';
import { CityCard, CityListSkeleton } from '../catalogue/CityCard';
import { placeSubtitle } from '../catalogue/placeText';
import { searchCities } from '../catalogue/search';
import type { ShowcasePlace } from '../catalogue/showcasePlaces';
import { useOpenCity } from '../catalogue/useOpenCity';

interface ExploreSearchProps {
  /** The featured places already loaded; places are searched among these (the catalogue has no place index yet). */
  places: ShowcasePlace[];
}

const PLACE_RESULTS = 10;
const THUMB = 56;
const THUMB_RATIO = 1;

type Row = { kind: 'city'; city: IndexCity } | { kind: 'place'; place: ShowcasePlace } | { kind: 'heading'; text: string };

function fold(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

function PlaceResult({ place }: { place: ShowcasePlace }) {
  const { spacing } = useTheme();
  const navigation = useNavigation();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${place.name}, ${placeSubtitle(place)}`}
      onPress={() => navigation.navigate('City', { slug: place.citySlug, title: place.cityTitle })}
      style={[styles.row, { gap: spacing[3] }]}
    >
      <CatalogueImage photo={place.photo} width={THUMB} aspectRatio={THUMB_RATIO} />
      <View style={styles.fill}>
        <Text variant="titleSmall">{place.name}</Text>
        <Text variant="bodySmall" color="onSurfaceVariant">
          {placeSubtitle(place)}
        </Text>
      </View>
    </Pressable>
  );
}

/** Search every published city by name, and the featured places already loaded. */
export const ExploreSearch = forwardRef<ComponentRef<typeof TextInput>, ExploreSearchProps>(function ExploreSearchView({ places }, ref) {
  const { spacing } = useTheme();
  const { data: cities, isError, isLoading, isFetching, refetch } = useGetCitiesQuery();
  const [query, setQuery] = useState('');
  const deferred = useDeferredValue(query);
  const openCity = useOpenCity();

  const rows = useMemo<Row[]>(() => {
    const cityRows: Row[] = searchCities(cities ?? [], deferred).map(city => ({ kind: 'city', city }));
    const wanted = fold(deferred.trim());
    const placeRows: Row[] = wanted
      ? places
          .filter(place => fold(place.name).includes(wanted))
          .slice(0, PLACE_RESULTS)
          .map(place => ({ kind: 'place', place }))
      : [];
    return [
      ...(placeRows.length ? [{ kind: 'heading', text: 'Places' } as Row, ...placeRows] : []),
      ...(cityRows.length && placeRows.length ? [{ kind: 'heading', text: 'Cities' } as Row] : []),
      ...cityRows,
    ];
  }, [cities, deferred, places]);

  const cityCount = rows.filter(row => row.kind === 'city').length;
  let body;
  if (isLoading || (isFetching && !cities)) {
    body = <CityListSkeleton />;
  } else if (isError || !cities) {
    body = <ErrorState message="Couldn't load the cities. Check your connection and try again." onRetry={refetch} />;
  } else if (rows.length === 0) {
    const trimmed = deferred.trim();
    body = <EmptyState icon={IconSearchOff} message={trimmed ? `No checked info for "${trimmed}" yet.` : 'No cities yet.'} />;
  } else {
    body = (
      <>
        {cityCount > 0 ? (
          <Text color="onSurfaceVariant" accessibilityLiveRegion="polite">
            {cityCount === 1 ? '1 city' : `${cityCount} cities`}
          </Text>
        ) : null}
        <FlatList
          testID="explore-results"
          data={rows}
          keyExtractor={(row, i) => (row.kind === 'city' ? row.city.slug : row.kind === 'place' ? `${row.place.citySlug}/${row.place.key}` : `h${i}`)}
          renderItem={({ item }) => {
            if (item.kind === 'heading') {
              return (
                <Text variant="titleMedium" accessibilityRole="header">
                  {item.text}
                </Text>
              );
            }
            return item.kind === 'city' ? <CityCard city={item.city} onOpen={openCity} /> : <PlaceResult place={item.place} />;
          }}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ gap: spacing.rowGap, paddingBottom: spacing[4] }}
          style={styles.fill}
        />
      </>
    );
  }

  return (
    <View style={[styles.fill, { gap: spacing[3], paddingHorizontal: spacing.gutter }]}>
      <TextField
        ref={ref}
        label="Search cities and places"
        value={query}
        onChangeText={setQuery}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        clearButtonMode="while-editing"
      />
      {body}
    </View>
  );
});

const styles = StyleSheet.create({
  fill: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
});
