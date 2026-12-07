import { useNavigation } from '@react-navigation/native';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { CatalogueImage } from '../../components/CatalogueImage';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { IconChevronRight, IconHeart, IconMapPin, strokeFor } from '../../components/icons';
import { Screen } from '../../components/Screen';
import { SegmentedControl } from '../../components/SegmentedControl';
import { Skeleton } from '../../components/Skeleton';
import { Text } from '../../components/Text';
import { errorMessage } from '../../services/apiErrors';
import { useGetFavouritesQuery } from '../../services/backendApi';
import { useGetCitiesQuery } from '../../services/catalogueApi';
import { useGetFavouritePlacesQuery } from '../../services/favouritePlacesApi';
import { useAppSelector } from '../../store';
import { useTheme } from '../../theme/useTheme';
import { buildFavouriteRows, filterFavouriteRows, type FavouriteFilter, type FavouriteRow } from './favouriteRows';

const FILTERS: { value: FavouriteFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'cities', label: 'Cities' },
  { value: 'places', label: 'Places' },
];

const EMPTY_MESSAGES: Record<FavouriteFilter, string> = {
  all: 'Tap the heart on a city or a place to keep it here.',
  cities: 'No favourite cities yet. Tap the heart on a city to keep it here.',
  places: 'No favourite places yet. Tap the heart on a place to keep it here.',
};

const THUMB = 64;
const ICON = 24;
const SKELETON_HEIGHT = 72;
const SKELETON_ROWS = 4;

function FavouriteItem({ row }: { row: FavouriteRow }) {
  const { colors, rounded, spacing } = useTheme();
  const navigation = useNavigation();
  const label = row.subtitle ? `${row.title}, ${row.subtitle}` : row.title;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={row.kind === 'city' ? `City: ${label}` : `Place: ${label}`}
      onPress={() => navigation.navigate('City', { slug: row.citySlug, title: row.kind === 'city' ? row.title : undefined })}
      style={[styles.row, { gap: spacing[3] }]}
    >
      {row.kind === 'city' ? (
        <CatalogueImage photo={row.photo} width={THUMB} aspectRatio={1} />
      ) : (
        <View style={[styles.tile, { width: THUMB, height: THUMB, borderRadius: rounded.card, backgroundColor: colors.surfaceContainerHigh }]}>
          <IconMapPin size={ICON} strokeWidth={strokeFor(ICON)} color={colors.onSurfaceVariant} />
        </View>
      )}
      <View style={styles.fill}>
        <Text variant="titleSmall" numberOfLines={2}>
          {row.title}
        </Text>
        {row.subtitle ? (
          <Text variant="bodySmall" color="onSurfaceVariant" numberOfLines={1}>
            {row.subtitle}
          </Text>
        ) : null}
      </View>
      <IconChevronRight size={ICON} strokeWidth={strokeFor(ICON)} color={colors.onSurfaceVariant} />
    </Pressable>
  );
}

/** Everything the user hearted, cities and places in one list, newest first, with an All / Cities / Places filter. */
export function FavouritesScreen() {
  const { spacing } = useTheme();
  const navigation = useNavigation();
  const authStatus = useAppSelector(state => state.auth.status);
  const signedIn = authStatus === 'signedIn';
  const [filter, setFilter] = useState<FavouriteFilter>('all');

  const cities = useGetFavouritesQuery(undefined, { skip: !signedIn });
  const places = useGetFavouritePlacesQuery(undefined, { skip: !signedIn });
  // Only for names and photos: the list still shows (with names made from the slug) if the index fails.
  const { data: index } = useGetCitiesQuery(undefined, { skip: !signedIn });

  const rows = useMemo(() => buildFavouriteRows(cities.data ?? [], places.data ?? [], index), [cities.data, places.data, index]);
  const visible = useMemo(() => filterFavouriteRows(rows, filter), [rows, filter]);

  const failed = cities.error ?? places.error;
  const loading = authStatus === 'loading' || cities.isLoading || places.isLoading;
  const retry = () => {
    cities.refetch();
    places.refetch();
  };

  let body;
  if (authStatus === 'signedOut') {
    body = <EmptyState icon={IconHeart} message="Sign in to see your favourites." actionLabel="Sign in" onAction={() => navigation.navigate('Login')} />;
  } else if (loading) {
    body = (
      <View testID="favourites-loading" style={{ gap: spacing.rowGap }}>
        {Array.from({ length: SKELETON_ROWS }, (_, i) => (
          <Skeleton key={i} height={SKELETON_HEIGHT} />
        ))}
      </View>
    );
  } else if (failed && rows.length === 0) {
    body = <ErrorState message={errorMessage(failed)} onRetry={retry} />; // nothing loaded: an error, never "no favourites"
  } else {
    body = (
      <>
        {failed ? <ErrorState message={`Some favourites could not load. ${errorMessage(failed)}`} onRetry={retry} /> : null}
        <FlatList
          testID="favourites-list"
          data={visible}
          keyExtractor={row => row.key}
          renderItem={({ item }) => <FavouriteItem row={item} />}
          ListEmptyComponent={failed ? undefined : <EmptyState icon={IconHeart} message={EMPTY_MESSAGES[filter]} />}
          contentContainerStyle={{ gap: spacing.rowGap, paddingBottom: spacing[4] }}
        />
      </>
    );
  }

  return (
    <Screen edges={['left', 'right', 'bottom']} testID="screen-favourites">
      {signedIn ? <SegmentedControl label="Favourites" options={FILTERS} value={filter} onChange={setFilter} /> : null}
      {body}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  fill: { flex: 1 },
  tile: { alignItems: 'center', justifyContent: 'center' },
});
