import { useNavigation } from '@react-navigation/native';
import { IconLuggage } from '../../components/icons';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { Screen } from '../../components/Screen';
import { SegmentedControl } from '../../components/SegmentedControl';
import { Skeleton } from '../../components/Skeleton';
import { errorMessage } from '../../services/apiErrors';
import { useGetTripsInfiniteQuery } from '../../services/backendApi';
import type { TripSummary } from '../../services/backendTypes';
import { useGetCitiesQuery } from '../../services/catalogueApi';
import { useAppSelector } from '../../store';
import { useTheme } from '../../theme/useTheme';
import { bucketTrips, type TripBucket } from './buckets';
import { toIsoDate } from './dates';
import { TripCard } from './TripCard';

const TABS: { value: TripBucket; label: string }[] = [
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'past', label: 'Past' },
  { value: 'undated', label: 'No dates yet' },
];

const EMPTY_MESSAGES: Record<TripBucket, string> = {
  upcoming: 'No upcoming trips yet.',
  past: 'Trips you have taken show up here.',
  undated: 'Trips without dates show up here.',
};

const CARD_SKELETON_HEIGHT = 240;
const SKELETON_COUNT = 3;

function TripsSkeleton({ count }: { count: number }) {
  const { spacing } = useTheme();
  return (
    <View testID="trips-loading" style={{ gap: spacing[3] }}>
      {Array.from({ length: count }, (_, index) => (
        <Skeleton key={index} height={CARD_SKELETON_HEIGHT} />
      ))}
    </View>
  );
}

// DESIGN.md: 12dp between list rows (spacing token 3).
function RowGap() {
  const { spacing } = useTheme();
  return <View style={{ height: spacing[3] }} />;
}

/** S32 My Trips: the signed-in user's trips in Upcoming, Past and No dates yet, loaded a page at a time. */
export function TripsScreen() {
  const { spacing } = useTheme();
  const navigation = useNavigation();
  const authStatus = useAppSelector(state => state.auth.status);
  const signedIn = authStatus === 'signedIn';
  const [tab, setTab] = useState<TripBucket>('upcoming');

  const { data, error, isLoading, isFetching, isFetchingNextPage, hasNextPage, fetchNextPage, refetch } = useGetTripsInfiniteQuery(
    undefined,
    { skip: !signedIn },
  );
  const { data: cities } = useGetCitiesQuery();
  const heroes = useMemo(() => new Map((cities ?? []).map(city => [city.slug, city.hero])), [cities]);

  const today = toIsoDate(new Date());
  const loaded = useMemo(() => data?.pages.flatMap(page => page.trips) ?? [], [data]);
  const buckets = useMemo(() => bucketTrips(loaded, today), [loaded, today]);
  const visible = buckets[tab];
  // Real counts only once every page is in; until then a count could be too low, so none is shown.
  const complete = Boolean(data) && !hasNextPage;
  const tabs = TABS.map(t => ({ ...t, label: complete && buckets[t.value].length > 0 ? `${t.label} · ${buckets[t.value].length}` : t.label }));

  // Load every page: the tabs filter and sort what is loaded, so a partial list could show the wrong order or
  // hide a tab's trips. A user has at most 200 trips (api-contract.md), so that is at most 10 pages.
  // Not while there is an error: a failing page would be asked for again and again, so the user retries by tapping.
  const needsMore = hasNextPage && !isFetching && !error;
  useEffect(() => {
    if (needsMore) {
      fetchNextPage();
    }
  }, [needsMore, fetchNextPage]);

  const retry = () => (hasNextPage ? fetchNextPage() : refetch());

  const renderItem = ({ item }: { item: TripSummary }) => (
    <TripCard trip={item} hero={heroes.get(item.city_slug) ?? null} onPress={() => navigation.navigate('Trip', { tripId: item.id })} />
  );

  const body = () => {
    if (authStatus === 'signedOut') {
      return <EmptyState icon={IconLuggage} message="Sign in to see your trips." actionLabel="Sign in" onAction={() => navigation.navigate('Login')} />;
    }
    if (error && !data) {
      return <ErrorState message={errorMessage(error)} onRetry={refetch} />; // nothing loaded: an error, never "no trips"
    }
    if (authStatus === 'loading' || isLoading) {
      return <TripsSkeleton count={SKELETON_COUNT} />;
    }
    return (
      <FlatList
        key={tab} // each tab starts at the top
        data={visible}
        keyExtractor={item => item.id}
        renderItem={renderItem}
        ItemSeparatorComponent={RowGap}
        ListEmptyComponent={
          // While more pages are on their way the tab is not empty yet, and after a failure we do not know: say nothing.
          error ? undefined : hasNextPage || isFetching ? (
            <TripsSkeleton count={1} />
          ) : (
            <EmptyState icon={IconLuggage} message={EMPTY_MESSAGES[tab]} actionLabel="Plan a trip" onAction={() => navigation.navigate('Planner')} />
          )
        }
        // A later page that failed keeps the trips already loaded and asks to try again below them.
        ListFooterComponent={
          error ? (
            <ErrorState message={errorMessage(error)} onRetry={retry} />
          ) : isFetchingNextPage && visible.length > 0 ? (
            <TripsSkeleton count={1} />
          ) : undefined
        }
        contentContainerStyle={{ paddingBottom: spacing[6] }}
      />
    );
  };

  return (
    <Screen title="My trips" clearNav testID="screen-trips">
      {signedIn ? <SegmentedControl label="Trips" options={tabs} value={tab} onChange={setTab} /> : null}
      {body()}
    </Screen>
  );
}
