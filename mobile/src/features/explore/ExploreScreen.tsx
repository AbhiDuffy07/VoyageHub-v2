import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ErrorState } from '../../components/ErrorState';
import { IconButton } from '../../components/IconButton';
import { IconSearch, IconX } from '../../components/icons';
import { Skeleton } from '../../components/Skeleton';
import { Text } from '../../components/Text';
import type { MainTabParamList } from '../../navigation/types';
import { tabBarClearance } from '../../navigation/tabBarLayout';
import { elevation } from '../../theme/elevation';
import { useTheme } from '../../theme/useTheme';
import { CategoryChips, type CategoryFilter } from '../catalogue/CategoryChips';
import { useShowcase } from '../catalogue/useShowcase';
import { ExploreMap } from './ExploreMap';
import { ExploreSearch } from './ExploreSearch';
import { ModeToggle, type ExploreMode } from './ModeToggle';
import { SwipeDeck } from './SwipeDeck';

const STACK_SKELETON = 462;

/** S07 Explore: real places by category as a swipeable stack or a map preview, and search for cities and places. */
export function ExploreScreen({ route, navigation }: BottomTabScreenProps<MainTabParamList, 'Explore'>) {
  const { colors, rounded, spacing, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const { showcase, data, isError, isLoading, refetch } = useShowcase();
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [searching, setSearching] = useState(false);
  const [mode, setMode] = useState<ExploreMode>('cards');
  const input = useRef<ComponentRef<typeof TextInput>>(null);

  // From Home: the search box opens search; a row's "See all" opens that category. Cleared once used.
  const { focusSearch, category: askedCategory } = route.params ?? {};
  useEffect(() => {
    if (focusSearch) {
      setSearching(true);
      navigation.setParams({ focusSearch: undefined });
    }
  }, [focusSearch, navigation]);
  useEffect(() => {
    if (askedCategory) {
      setSearching(false);
      setCategory(askedCategory);
      navigation.setParams({ category: undefined });
    }
  }, [askedCategory, navigation]);
  useEffect(() => {
    if (searching) {
      input.current?.focus();
    }
  }, [searching]);

  const deck = useMemo(
    () => (category === 'all' ? showcase.allPlaces : showcase.allPlaces.filter(place => place.category === category)),
    [category, showcase.allPlaces],
  );

  let body;
  if (searching) {
    body = <ExploreSearch ref={input} places={showcase.allPlaces} />;
  } else if (isLoading) {
    body = (
      <View testID="explore-loading" style={{ paddingHorizontal: spacing.gutter, paddingTop: spacing[6] }}>
        <Skeleton height={STACK_SKELETON} />
      </View>
    );
  } else if (isError || !data) {
    body = (
      <View style={{ paddingHorizontal: spacing.gutter }}>
        <ErrorState message="Couldn't load places. Check your connection and try again." onRetry={refetch} />
      </View>
    );
  } else {
    body = (
      <>
        <CategoryChips
          categories={showcase.categories.map(row => row.key)}
          selected={category}
          onSelect={setCategory}
          selectedCount={deck.length}
        />
        {mode === 'map' ? <ExploreMap places={deck} /> : <SwipeDeck places={deck} deckKey={category} />}
      </>
    );
  }

  return (
    <View
      testID="screen-explore"
      style={[
        styles.fill,
        {
          backgroundColor: colors.surface,
          paddingTop: insets.top + spacing[2],
          paddingBottom: tabBarClearance(insets.bottom, spacing.navClearance),
          gap: spacing[3],
        },
      ]}
    >
      <View style={[styles.header, { paddingHorizontal: spacing.gutter, gap: spacing[3] }]}>
        <Text variant="displaySmall" accessibilityRole="header" style={styles.fill}>
          Explore
        </Text>
        <View
          style={[
            { borderRadius: rounded.pill, backgroundColor: colors.surfaceContainerLowest },
            elevation(scheme, 1),
            scheme === 'dark' && { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.outlineVariant },
          ]}
        >
          <IconButton
            icon={searching ? IconX : IconSearch}
            label={searching ? 'Close search' : 'Search cities and places'}
            onPress={() => setSearching(open => !open)}
          />
        </View>
        <ModeToggle
          mode={mode}
          onChange={next => {
            setSearching(false);
            setMode(next);
          }}
        />
      </View>
      {body}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center' },
});
