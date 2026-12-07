import { useIsFocused } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState, type ReactNode } from 'react';
import { Alert, ScrollView, StatusBar, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { IconButton } from '../../components/IconButton';
import { IconArrowLeft, IconLuggage } from '../../components/icons';
import { Skeleton } from '../../components/Skeleton';
import type { RootStackParamList } from '../../navigation/types';
import { errorCode, errorMessage } from '../../services/apiErrors';
import { useDeleteTripMutation, useGetTripQuery } from '../../services/backendApi';
import { useGetCitiesQuery } from '../../services/catalogueApi';
import { notify } from '../../services/notify';
import { useTheme } from '../../theme/useTheme';
import { formatTripDates } from './dates';
import { PlanDays } from './PlanDays';
import { COVER_RATIO, TripHeader } from './TripHeader';

const TABS_SKELETON_HEIGHT = 88;
const MAP_SKELETON_HEIGHT = 260;
const BLOCK_SKELETON_HEIGHT = 104;

function TripSkeleton() {
  const { spacing } = useTheme();
  const { width } = useWindowDimensions();
  return (
    <View testID="trip-loading" style={{ gap: spacing[3] }}>
      <Skeleton height={width / COVER_RATIO} />
      <View style={{ gap: spacing[3], paddingHorizontal: spacing.gutter }}>
        <Skeleton height={TABS_SKELETON_HEIGHT} />
        <Skeleton height={MAP_SKELETON_HEIGHT} />
        <Skeleton height={BLOCK_SKELETON_HEIGHT} />
        <Skeleton height={BLOCK_SKELETON_HEIGHT} />
      </View>
    </View>
  );
}

/** A plain page with a Back button, for the states that have no cover photo (error, not found). */
function Plain({ onBack, children }: { onBack: () => void; children: ReactNode }) {
  const { colors, spacing } = useTheme();
  return (
    <SafeAreaView style={[styles.fill, { backgroundColor: colors.surface, padding: spacing.gutter, gap: spacing[4] }]}>
      <IconButton icon={IconArrowLeft} label="Back" onPress={onBack} />
      {children}
    </SafeAreaView>
  );
}

/** Mockup 18 Trip: the saved trip, read-only, under its cover photo. */
export function TripScreen({ navigation, route }: NativeStackScreenProps<RootStackParamList, 'Trip'>) {
  const { colors, spacing, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const focused = useIsFocused();
  const [pastCover, setPastCover] = useState(false);
  const { data, error, isLoading, refetch } = useGetTripQuery(route.params.tripId);
  const { data: cities } = useGetCitiesQuery();
  const [deleteTrip, { isLoading: deleting }] = useDeleteTripMutation();
  const goBack = () => navigation.goBack();

  // Asks first; a trip that is already gone counts as deleted. Any other failure is shown and the trip stays.
  const confirmDelete = () =>
    Alert.alert('Delete this trip?', 'It is removed from your account and cannot be brought back.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          const result = await deleteTrip(route.params.tripId);
          if (!result.error || errorCode(result.error) === 'not_found') {
            goBack();
          } else {
            notify(errorMessage(result.error));
          }
        },
      },
    ]);

  if (error) {
    return (
      <Plain onBack={goBack}>
        {errorCode(error) === 'not_found' ? (
          <EmptyState
            icon={IconLuggage}
            message="This trip no longer exists."
            actionLabel="Back to your trips"
            onAction={() => navigation.navigate('MainTabs', { screen: 'Trips' })}
          />
        ) : (
          <ErrorState message={errorMessage(error)} onRetry={refetch} />
        )}
      </Plain>
    );
  }

  const trip = data?.trip;
  const city = trip ? cities?.find(c => c.slug === trip.city_slug) : undefined;
  // Light status-bar icons over the photo; dark ones once the page has scrolled past it (light mode).
  const coverBottom = width / COVER_RATIO - insets.top;
  return (
    <View style={[styles.fill, { backgroundColor: colors.surface }]} testID="screen-trip">
      {focused ? <StatusBar barStyle={pastCover && scheme === 'light' ? 'dark-content' : 'light-content'} /> : null}
      <ScrollView
        scrollEventThrottle={32}
        onScroll={event => setPastCover(event.nativeEvent.contentOffset.y > coverBottom)}
        contentContainerStyle={{ paddingBottom: insets.bottom + spacing[6] }}
      >
        {isLoading || !data || !trip ? (
          <TripSkeleton />
        ) : (
          <View style={{ gap: spacing[4] }}>
            <TripHeader
              title={trip.title}
              cover={city?.hero ?? null}
              cityTitle={city?.title ?? trip.title}
              dates={trip.start_date ? formatTripDates(trip.start_date, trip.days) : null}
              days={trip.days}
              travellers={trip.travellers}
              onBack={goBack}
              onDelete={confirmDelete}
              deleting={deleting}
            />
            <View style={{ paddingHorizontal: spacing.gutter }}>
              <PlanDays
                days={data.days}
                disclaimer={data.disclaimer}
                credits={data.credits}
                provider={trip.generated_by.provider}
                citySlug={trip.city_slug}
                countryIso={city?.country_iso ?? null}
                travellers={trip.travellers}
                budgetMinor={trip.budget_minor}
                budgetCurrency={trip.budget_currency}
              />
            </View>
          </View>
        )}
      </ScrollView>
      {isLoading ? (
        <View style={[styles.back, { top: insets.top + spacing[2], left: spacing.gutter }]}>
          <IconButton onPhoto icon={IconArrowLeft} label="Back" onPress={goBack} />
        </View>
      ) : null}
      {pastCover ? <View pointerEvents="none" style={[styles.statusBar, { height: insets.top, backgroundColor: colors.surface }]} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  back: { position: 'absolute' },
  statusBar: { position: 'absolute', top: 0, left: 0, right: 0 },
});
