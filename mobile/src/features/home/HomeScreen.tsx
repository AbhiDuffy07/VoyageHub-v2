import { useNavigation } from '@react-navigation/native';
import { useMemo, useState } from 'react';
import { FlatList, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CatalogueImage } from '../../components/CatalogueImage';
import { ErrorState } from '../../components/ErrorState';
import { SectionHeader } from '../../components/SectionHeader';
import { Skeleton } from '../../components/Skeleton';
import { tabBarClearance } from '../../navigation/tabBarLayout';
import { useGetCitiesQuery, useGetCityQuery } from '../../services/catalogueApi';
import { heroFade } from '../../theme/gradient';
import { useTheme } from '../../theme/useTheme';
import { CATEGORY_ICONS, CATEGORY_LABELS } from '../catalogue/categoryDisplay';
import { CategoryChips, type CategoryFilter } from '../catalogue/CategoryChips';
import { EXAMPLE_CITY, HERO_COUNT } from '../catalogue/featuredCities';
import { PlaceCard } from '../catalogue/PlaceCard';
import { placeSubtitle } from '../catalogue/placeText';
import { buildShowcasePlaces, type ShowcasePlace } from '../catalogue/showcasePlaces';
import { useShowcase } from '../catalogue/useShowcase';
import { CityPhotoCard } from './CityPhotoCard';
import { HeroCarousel } from './HeroCarousel';
import { HomeHeader } from './HomeHeader';
import { chooseNearYou, nearestCity, placeId } from './nearYou';
import { NearYouSection } from './NearYouSection';
import { SearchPill } from './SearchPill';
import { useDeviceLocation } from './useDeviceLocation';

// A row shows a taste; "See all" opens the full category on Explore. "All" shows the first three
// categories (as in the mockups), so cities and "Near you" stay close; the chips reach the rest.
const ROW_LIMIT = 12;
const ALL_ROWS = 3;
const HERO_SKELETON = 392;
const ROW_SKELETON = 236;

const renderPlace = ({ item }: { item: ShowcasePlace }) => <PlaceCard place={item} />;
const placeKey = (item: ShowcasePlace) => `${item.citySlug}/${item.key}`;

/** S06 Home: real sights first (a rotating hero and category rows), then cities, then places near you. */
export function HomeScreen() {
  const { colors, spacing, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const { showcase, data, isError, isLoading, refetch } = useShowcase();
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [heroIndex, setHeroIndex] = useState(0);
  const [topHeight, setTopHeight] = useState(0);
  const location = useDeviceLocation();
  const immersive = scheme === 'dark';

  const heroes = useMemo(() => showcase.heroes.slice(0, HERO_COUNT), [showcase.heroes]);
  const heroIds = useMemo(() => new Set(showcase.heroes.map(placeId)), [showcase.heroes]);
  // Near you works in any catalogue city: with a location, the index (each city's centre) names the nearest city
  // and that city's file adds its places to the featured ones. Without a location nothing extra is loaded.
  const { data: cityIndex } = useGetCitiesQuery(undefined, { skip: !location.location });
  const nearCity = useMemo(() => (location.location ? nearestCity(cityIndex, location.location) : null), [cityIndex, location.location]);
  const { data: nearCityFile } = useGetCityQuery(nearCity?.slug ?? '', { skip: !nearCity });
  const nearPlaces = useMemo(() => {
    const extra = nearCityFile ? buildShowcasePlaces(nearCityFile) : [];
    const seen = new Set(showcase.allPlaces.map(placeId));
    return [...showcase.allPlaces, ...extra.filter(place => !seen.has(placeId(place)))];
  }, [showcase.allPlaces, nearCityFile]);
  const nearYou = useMemo(
    () => chooseNearYou(nearPlaces, EXAMPLE_CITY, location.location, heroIds),
    [nearPlaces, location.location, heroIds],
  );
  const example = showcase.cities.find(city => city.slug === EXAMPLE_CITY);
  const exampleTitle = example?.title ?? 'Mysore';
  const exampleLine = example?.countryName ? `${exampleTitle}, ${example.countryName}` : exampleTitle;
  const locationLine = nearYou.mode === 'located' ? `Near ${placeSubtitle(nearYou.places[0].place)}` : `${exampleLine} · example location`;
  const rows = category === 'all' ? showcase.categories.slice(0, ALL_ROWS) : showcase.categories.filter(row => row.key === category);
  const hero = heroes[Math.min(heroIndex, heroes.length - 1)];

  const openExplore = (params: { focusSearch?: boolean; category?: CategoryFilter }) =>
    navigation.navigate('MainTabs', { screen: 'Explore', params });

  let body;
  if (isLoading) {
    body = (
      <View testID="home-loading" style={{ gap: spacing[6], paddingHorizontal: spacing.gutter }}>
        <Skeleton height={HERO_SKELETON} />
        <Skeleton height={ROW_SKELETON} />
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
        {rows.map(row => (
          <View key={row.key} style={{ gap: spacing[3] }}>
            <SectionHeader
              title={CATEGORY_LABELS[row.key]}
              icon={CATEGORY_ICONS[row.key]}
              onSeeAll={() => openExplore({ category: row.key })}
            />
            <FlatList
              horizontal
              data={row.places.slice(0, ROW_LIMIT)}
              keyExtractor={placeKey}
              renderItem={renderPlace}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: spacing[3], paddingHorizontal: spacing.gutter, paddingVertical: spacing[1] }}
            />
          </View>
        ))}
        <View style={{ gap: spacing[3] }}>
          <SectionHeader title="Cities to explore" onSeeAll={() => openExplore({ focusSearch: true })} />
          <FlatList
            horizontal
            data={showcase.cities.filter(city => city.placeCount > 0)}
            keyExtractor={city => city.slug}
            renderItem={({ item }) => <CityPhotoCard city={item} />}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: spacing[3], paddingHorizontal: spacing.gutter, paddingVertical: spacing[1] }}
          />
        </View>
        <NearYouSection nearYou={nearYou} status={location.status} exampleTitle={exampleTitle} onUseLocation={location.request} />
      </>
    );
  }

  return (
    <View testID="screen-home" style={[styles.fill, { backgroundColor: colors.surface }]}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + spacing[2],
          paddingBottom: tabBarClearance(insets.bottom, spacing.navClearance),
          gap: spacing[6],
        }}
      >
        {immersive && hero && topHeight > 0 ? (
          // Dark mode: the hero's photo runs full-bleed behind the header and fades into the page (DESIGN.md Overview).
          <View pointerEvents="none" style={[styles.backdrop, { height: topHeight + insets.top + spacing[2] }]}>
            <CatalogueImage photo={hero.photo} fill />
            <View style={[StyleSheet.absoluteFill, { backgroundImage: heroFade(colors.surface) }]} />
          </View>
        ) : null}
        <View onLayout={event => setTopHeight(event.nativeEvent.layout.height)} style={{ gap: spacing[4] }}>
          <HomeHeader locationLine={locationLine} />
          <SearchPill onPress={() => openExplore({ focusSearch: true })} />
          {showcase.categories.length > 0 ? (
            <CategoryChips categories={showcase.categories.map(row => row.key)} selected={category} onSelect={setCategory} />
          ) : null}
          {heroes.length > 0 ? <HeroCarousel heroes={heroes} index={heroIndex} onIndexChange={setHeroIndex} immersive={immersive} /> : null}
        </View>
        {body}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0 },
});
