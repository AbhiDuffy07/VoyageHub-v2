import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { IconSearchOff } from '../../components/icons';
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { FlatList, StyleSheet, type TextInput } from 'react-native';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { Screen } from '../../components/Screen';
import { Text } from '../../components/Text';
import { TextField } from '../../components/TextField';
import type { MainTabParamList } from '../../navigation/types';
import type { IndexCity } from '../../services/catalogue/types';
import { useGetCitiesQuery } from '../../services/catalogueApi';
import { useTheme } from '../../theme/useTheme';
import { CityCard, CityListSkeleton } from '../catalogue/CityCard';
import { searchCities } from '../catalogue/search';
import { useOpenCity } from '../catalogue/useOpenCity';

/** S07 Explore: search every published city by name. Categories and filters wait for catalogue data that has them. */
export function ExploreScreen({ route, navigation }: BottomTabScreenProps<MainTabParamList, 'Explore'>) {
  const { spacing } = useTheme();
  const { data: cities, isError, isLoading, isFetching, refetch } = useGetCitiesQuery();
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const results = useMemo(() => searchCities(cities ?? [], deferredQuery), [cities, deferredQuery]);
  const openCity = useOpenCity();
  const input = useRef<ComponentRef<typeof TextInput>>(null);

  // Home's search box: put the keyboard up, then clear the request so coming back later does not repeat it.
  const focusSearch = route.params?.focusSearch;
  useEffect(() => {
    if (focusSearch) {
      input.current?.focus();
      navigation.setParams({ focusSearch: undefined });
    }
  }, [focusSearch, navigation]);

  const renderItem = useCallback(({ item }: { item: IndexCity }) => <CityCard city={item} onOpen={openCity} />, [openCity]);

  let body;
  if (isLoading || (isFetching && !cities)) {
    body = <CityListSkeleton />;
  } else if (isError || !cities) {
    body = <ErrorState message="Couldn't load the cities. Check your connection and try again." onRetry={refetch} />;
  } else if (results.length === 0) {
    const trimmed = deferredQuery.trim();
    body = <EmptyState icon={IconSearchOff} message={trimmed ? `No checked info for "${trimmed}" yet.` : 'No cities yet.'} />;
  } else {
    body = (
      <>
        <Text color="onSurfaceVariant" accessibilityLiveRegion="polite">
          {results.length === 1 ? '1 city' : `${results.length} cities`}
        </Text>
        <FlatList
          testID="explore-results"
          data={results}
          keyExtractor={item => item.slug}
          renderItem={renderItem}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ gap: spacing.rowGap, paddingBottom: spacing[4] }}
          style={styles.fill}
        />
      </>
    );
  }

  return (
    <Screen title="Explore" clearNav testID="screen-explore">
      <TextField
        ref={input}
        label="Search cities"
        value={query}
        onChangeText={setQuery}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        clearButtonMode="while-editing"
      />
      {body}
    </Screen>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
