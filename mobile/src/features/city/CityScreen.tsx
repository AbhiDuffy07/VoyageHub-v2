import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { IconInfoCircle } from '../../components/icons';
import { useCallback, useMemo } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { Screen } from '../../components/Screen';
import { Skeleton } from '../../components/Skeleton';
import type { RootStackParamList } from '../../navigation/types';
import type { Place } from '../../services/catalogue/types';
import { isNotFound, useGetCityQuery } from '../../services/catalogueApi';
import { useTheme } from '../../theme/useTheme';
import { CityDetails, CityIntro, PlaceCard } from './CitySections';

const HERO_SKELETON_HEIGHT = 220;
const LINE_SKELETON_HEIGHT = 20;
const SKELETON_LINES = ['60%', '100%', '100%', '80%'] as const;

function CitySkeleton() {
  const { spacing } = useTheme();
  return (
    <View testID="city-loading" style={{ gap: spacing[3] }}>
      <Skeleton height={HERO_SKELETON_HEIGHT} />
      {SKELETON_LINES.map((width, line) => (
        <Skeleton key={line} width={width} height={LINE_SKELETON_HEIGHT} />
      ))}
    </View>
  );
}

const renderPlace = ({ item }: { item: Place }) => <PlaceCard place={item} />;

/** S11 City, catalogue part. The city file (up to ~900 KB) is fetched only when this screen opens, then cached. */
export function CityScreen({ route }: NativeStackScreenProps<RootStackParamList, 'City'>) {
  const { spacing } = useTheme();
  const { data: city, error, isLoading, isFetching, refetch } = useGetCityQuery(route.params.slug);
  const places = useMemo(() => city?.places.filter(place => place.photo) ?? [], [city]);
  const keyOf = useCallback((place: Place) => place.key, []);

  let body;
  if (isLoading || (isFetching && !city)) {
    body = <CitySkeleton />;
  } else if (isNotFound(error) || city?.tier === 'not_ready') {
    body = <EmptyState icon={IconInfoCircle} message="Not enough checked info yet for this city." />;
  } else if (error || !city) {
    body = <ErrorState message="Couldn't load this city. Check your connection and try again." onRetry={refetch} />;
  } else {
    body = (
      <FlatList
        data={places}
        keyExtractor={keyOf}
        renderItem={renderPlace}
        ListHeaderComponent={<CityIntro city={city} />}
        ListFooterComponent={<CityDetails city={city} hasPlaces={places.length > 0} />}
        contentContainerStyle={{ gap: spacing.rowGap }}
        style={styles.fill}
      />
    );
  }

  return (
    <Screen edges={['left', 'right', 'bottom']} testID="screen-city">
      {body}
    </Screen>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
