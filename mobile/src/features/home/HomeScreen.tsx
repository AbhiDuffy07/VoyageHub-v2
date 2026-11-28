import { useNavigation } from '@react-navigation/native';
import { IconMapPinOff, IconSearch } from '../../components/icons';
import { useCallback, useMemo } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { Screen } from '../../components/Screen';
import { Text } from '../../components/Text';
import type { IndexCity } from '../../services/catalogue/types';
import { useGetCitiesQuery } from '../../services/catalogueApi';
import { useTheme } from '../../theme/useTheme';
import { CityCard, CityListSkeleton } from '../catalogue/CityCard';
import { featuredFirst } from '../catalogue/search';
import { useOpenCity } from '../catalogue/useOpenCity';

const HOME_CITY_COUNT = 10;
const SEARCH_HEIGHT = 48;
const SEARCH_ICON_SIZE = 20;

/** S06 Home, catalogue part: a way into search and a short list of cities. No "featured" or "popular": no data says so yet. */
export function HomeScreen() {
  const { colors, rounded, spacing } = useTheme();
  const navigation = useNavigation();
  const { data: cities, isError, isLoading, isFetching, refetch } = useGetCitiesQuery();
  const shortList = useMemo(() => featuredFirst(cities ?? [], HOME_CITY_COUNT), [cities]);
  const openCity = useOpenCity();
  const renderItem = useCallback(({ item }: { item: IndexCity }) => <CityCard city={item} onOpen={openCity} />, [openCity]);

  // Looks like the search field, but is a button: the typing happens on Explore (screen-plan S06).
  const searchEntry = (
    <Pressable
      accessibilityRole="search"
      accessibilityLabel="Search cities"
      accessibilityHint="Opens Explore"
      onPress={() => navigation.navigate('MainTabs', { screen: 'Explore', params: { focusSearch: true } })}
      style={[
        styles.search,
        { backgroundColor: colors.surfaceContainerHigh, borderRadius: rounded.pill, paddingHorizontal: spacing[4], gap: spacing[2] },
      ]}
    >
      <IconSearch size={SEARCH_ICON_SIZE} color={colors.onSurfaceVariant} />
      <Text variant="bodyLarge" color="onSurfaceVariant">
        Where would you like to go?
      </Text>
    </Pressable>
  );

  let body;
  if (isLoading || (isFetching && !cities)) {
    body = <CityListSkeleton />;
  } else if (isError || !cities) {
    body = <ErrorState message="Couldn't load the cities. Check your connection and try again." onRetry={refetch} />;
  } else if (shortList.length === 0) {
    body = <EmptyState icon={IconMapPinOff} message="No cities yet." />;
  } else {
    body = (
      <FlatList
        data={shortList}
        keyExtractor={item => item.slug}
        renderItem={renderItem}
        ListHeaderComponent={
          <Text variant="titleMedium" accessibilityRole="header">
            Cities to explore
          </Text>
        }
        contentContainerStyle={{ gap: spacing.rowGap, paddingBottom: spacing[4] }}
        style={styles.fill}
      />
    );
  }

  return (
    <Screen title="Home" clearNav testID="screen-home">
      {searchEntry}
      <View style={styles.fill}>{body}</View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  search: { minHeight: SEARCH_HEIGHT, flexDirection: 'row', alignItems: 'center' },
});
