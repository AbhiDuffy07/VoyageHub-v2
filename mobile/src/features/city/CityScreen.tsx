import { useIsFocused } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useMemo, useRef, useState, type ComponentRef } from 'react';
import { FlatList, Pressable, StatusBar, StyleSheet, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../../components/Button';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { IconButton } from '../../components/IconButton';
import { IconArrowLeft, IconInfoCircle } from '../../components/icons';
import { Skeleton } from '../../components/Skeleton';
import { Text } from '../../components/Text';
import type { RootStackParamList } from '../../navigation/types';
import type { CategoryKey } from '../../services/catalogue/categories';
import type { CityFile } from '../../services/catalogue/types';
import { isNotFound, useGetCityQuery } from '../../services/catalogueApi';
import { useTheme } from '../../theme/useTheme';
import { CategoryChips, type CategoryFilter } from '../catalogue/CategoryChips';
import { GridPlaceCard } from '../catalogue/GridPlaceCard';
import { MapPlaceCard } from '../catalogue/MapPlaceCard';
import { MapPreview } from '../catalogue/MapPreview';
import type { ShowcasePlace } from '../catalogue/showcasePlaces';
import { CityHero } from './CityHero';
import { CityOverview } from './CityOverview';
import { buildCityView, inCategory, type CityView } from './cityView';

type Tab = 'overview' | 'attractions' | 'map';
const TABS: { key: Tab; label: string }[] = [
  { key: 'overview', label: 'Overview' },
  { key: 'attractions', label: 'Attractions' },
  { key: 'map', label: 'Map' },
];

// DESIGN.md City: a tall portrait hero, about 600 dp, but never so tall that the sheet starts off-screen.
const HERO_HEIGHT = 600;
const HERO_SHARE = 0.78;
const GRABBER_WIDTH = 40;
const GRABBER_HEIGHT = 4;
const TAB_UNDERLINE = 3;
const TAB_HEIGHT = 48;
const MAP_HEIGHT = 440;
const LINE_SKELETON = 20;
// Below the Back button, which floats over the page while there is no hero.
const BELOW_BACK = 64;
// The sticky button (56 dp) plus its margins: the last row clears it.
const STICKY_SPACE = 56 + 32;

function CityTabs({ tab, onChange }: { tab: Tab; onChange: (tab: Tab) => void }) {
  const { colors, spacing } = useTheme();
  return (
    <View accessibilityRole="tablist" style={[styles.row, { gap: spacing[6], paddingHorizontal: spacing.gutter, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.outlineVariant }]}>
      {TABS.map(item => {
        const selected = item.key === tab;
        return (
          <Pressable
            key={item.key}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(item.key)}
            style={[styles.tab, selected && { borderBottomWidth: TAB_UNDERLINE, borderBottomColor: colors.primary }]}
          >
            <Text variant="titleSmall" color={selected ? 'onSurface' : 'onSurfaceVariant'}>
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function CityMap({ view }: { view: CityView }) {
  const { spacing } = useTheme();
  const located = useMemo(() => view.places.filter(p => p.lat !== null && p.long !== null), [view.places]);
  const [selectedKey, setSelectedKey] = useState<string | null>(located[0]?.key ?? null);
  const selected = located.find(p => p.key === selectedKey) ?? null;
  if (located.length === 0) {
    return <EmptyState icon={IconInfoCircle} message="None of this city's places have map coordinates yet." />;
  }
  return (
    <View style={{ gap: spacing[3], paddingHorizontal: spacing.gutter, paddingTop: spacing[5] }}>
      <MapPreview places={located} selectedKey={selectedKey} onSelect={setSelectedKey} style={{ height: MAP_HEIGHT }} />
      {selected ? <MapPlaceCard place={selected} /> : null}
    </View>
  );
}

function CitySkeleton() {
  const { spacing } = useTheme();
  const { height } = useWindowDimensions();
  return (
    <View testID="city-loading" style={{ gap: spacing[3] }}>
      <Skeleton height={Math.min(HERO_HEIGHT, height * HERO_SHARE)} />
      <View style={{ gap: spacing[3], paddingHorizontal: spacing.gutter }}>
        <Skeleton width="60%" height={LINE_SKELETON} />
        <Skeleton height={LINE_SKELETON} />
        <Skeleton width="80%" height={LINE_SKELETON} />
      </View>
    </View>
  );
}

function CityPage({ city, onPlan }: { city: CityFile; onPlan: () => void }) {
  const { colors, rounded, spacing, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const focused = useIsFocused();
  const list = useRef<ComponentRef<typeof FlatList<ShowcasePlace>>>(null);
  const view = useMemo(() => buildCityView(city), [city]);
  const [tab, setTab] = useState<Tab>('overview');
  const [filter, setFilter] = useState<CategoryFilter>('all');
  const [pastHero, setPastHero] = useState(false);

  const heroHeight = Math.min(HERO_HEIGHT, height * HERO_SHARE);
  const cardWidth = (width - spacing.gutter * 2 - spacing[3]) / 2;
  const grid = useMemo(() => (tab === 'attractions' ? view.places.filter(p => inCategory(p, filter)) : []), [tab, filter, view.places]);
  const counts = useMemo(() => new Map<CategoryFilter, number>([['all', view.placeCount], ...view.categoryCounts]), [view]);
  // Dark mode: the sheet takes the page colour, so the hero fades into it with no edge (DESIGN.md City).
  const sheet = scheme === 'dark' ? colors.surface : colors.surfaceContainerLowest;

  // The scroll offset at which the sheet's top edge meets the status bar: from here on the page is under the icons.
  const sheetAtTop = heroHeight - spacing.sheetOverlap - insets.top;
  const openAttractions = useCallback((next: CategoryFilter) => {
    setFilter(next);
    setTab('attractions');
    list.current?.scrollToOffset({ offset: sheetAtTop, animated: true });
  }, [sheetAtTop]);
  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => setPastHero(event.nativeEvent.contentOffset.y >= sheetAtTop - 1);
  const renderItem = useCallback(({ item }: { item: ShowcasePlace }) => <GridPlaceCard place={item} width={cardWidth} showCategory />, [cardWidth]);

  const header = (
    <>
      <CityHero city={city} view={view} height={heroHeight} onOpenGallery={() => openAttractions('all')} />
      <View style={{ marginTop: -spacing.sheetOverlap, backgroundColor: sheet, borderTopLeftRadius: rounded.sheet, borderTopRightRadius: rounded.sheet, paddingTop: spacing[3] }}>
        <View style={[styles.grabber, { backgroundColor: colors.outlineVariant, borderRadius: rounded.pill, marginBottom: spacing[2] }]} />
        <CityTabs tab={tab} onChange={setTab} />
        {tab === 'attractions' ? (
          <View style={{ paddingVertical: spacing[4] }}>
            <CategoryChips categories={view.categories} selected={filter} onSelect={setFilter} counts={counts} />
          </View>
        ) : null}
      </View>
    </>
  );
  const footer = (
    // At least a screen tall, so switching to a shorter tab never pulls the page back under the hero.
    <View style={{ minHeight: tab === 'attractions' ? undefined : height, paddingBottom: STICKY_SPACE + insets.bottom + spacing[4] }}>
      {tab === 'overview' ? <CityOverview city={city} view={view} onOpenCategory={(key: CategoryKey) => openAttractions(key)} /> : null}
      {tab === 'map' ? <CityMap view={view} /> : null}
    </View>
  );

  return (
    <View testID="screen-city" style={[styles.fill, { backgroundColor: sheet }]}>
      {focused ? <StatusBar barStyle={pastHero && scheme === 'light' ? 'dark-content' : 'light-content'} /> : null}
      <FlatList
        ref={list}
        data={grid}
        keyExtractor={item => item.key}
        renderItem={renderItem}
        numColumns={2}
        columnWrapperStyle={{ gap: spacing[3], paddingHorizontal: spacing.gutter }}
        contentContainerStyle={{ gap: spacing[5] }}
        ListHeaderComponent={header}
        ListFooterComponent={footer}
        onScroll={onScroll}
        scrollEventThrottle={100}
        style={styles.fill}
      />
      {/* Past the hero, the page scrolls under the status bar: give the icons the page colour behind them. */}
      {pastHero ? <View pointerEvents="none" style={[styles.statusBar, { height: insets.top, backgroundColor: sheet }]} /> : null}
      <View pointerEvents="box-none" style={[styles.sticky, { left: spacing.gutter, right: spacing.gutter, bottom: insets.bottom + spacing[4] }]}>
        {/* The Planner only offers plannable cities: from any other, it would open with nothing chosen. */}
        {city.tier === 'plannable' ? <Button label="Plan a trip here" onPress={onPlan} /> : <Button label="AI plans not ready for this city yet" onPress={onPlan} disabled />}
      </View>
    </View>
  );
}

/** S11 City: the city file (up to ~900 KB) is fetched only when this screen opens, then cached. */
export function CityScreen({ route, navigation }: NativeStackScreenProps<RootStackParamList, 'City'>) {
  const { colors, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const { slug } = route.params;
  const { data: city, error, isLoading, isFetching, refetch } = useGetCityQuery(slug);

  if (city && !isLoading && city.tier !== 'not_ready') {
    return <CityPage city={city} onPlan={() => navigation.navigate('Planner', { city: slug })} />;
  }

  let body;
  if (isLoading || (isFetching && !city)) {
    body = <CitySkeleton />; // the skeleton's hero sits under the Back button, like the real one
  } else if (isNotFound(error) || city?.tier === 'not_ready') {
    body = <EmptyState icon={IconInfoCircle} message="Not enough checked info yet for this city." />;
  } else {
    body = <ErrorState message="Couldn't load this city. Check your connection and try again." onRetry={refetch} />;
  }
  const loading = isLoading || (isFetching && !city);
  return (
    <View testID="screen-city" style={[styles.fill, { backgroundColor: colors.surface }]}>
      <View style={[styles.fill, !loading && { paddingTop: insets.top + BELOW_BACK, paddingHorizontal: spacing.gutter }]}>{body}</View>
      {/* The hero's own buttons are not there yet: Back must still be. */}
      <View style={[styles.back, { top: insets.top + spacing[2], left: spacing.gutter }]}>
        <IconButton onPhoto icon={IconArrowLeft} label="Back" onPress={() => navigation.goBack()} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  row: { flexDirection: 'row' },
  grabber: { width: GRABBER_WIDTH, height: GRABBER_HEIGHT, alignSelf: 'center' },
  tab: { minHeight: TAB_HEIGHT, minWidth: TAB_HEIGHT, alignItems: 'center', justifyContent: 'center' },
  sticky: { position: 'absolute' },
  statusBar: { position: 'absolute', top: 0, left: 0, right: 0 },
  back: { position: 'absolute' },
});
