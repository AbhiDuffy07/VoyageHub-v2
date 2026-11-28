import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { IconLuggage } from '../../components/icons';
import { ScrollView, View } from 'react-native';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { Screen } from '../../components/Screen';
import { Skeleton } from '../../components/Skeleton';
import type { RootStackParamList } from '../../navigation/types';
import { errorCode, errorMessage } from '../../services/apiErrors';
import { useGetTripQuery } from '../../services/backendApi';
import { useGetCitiesQuery } from '../../services/catalogueApi';
import { useTheme } from '../../theme/useTheme';
import { formatTripDates } from './dates';
import { PlanDays } from './PlanDays';
import { TripHeader } from './TripHeader';

const COVER_SKELETON_HEIGHT = 200;
const TICKET_SKELETON_HEIGHT = 180;
const TABS_SKELETON_HEIGHT = 72;
const BLOCK_SKELETON_HEIGHT = 140;

function TripSkeleton() {
  const { spacing } = useTheme();
  return (
    <View testID="trip-loading" style={{ gap: spacing[3] }}>
      <Skeleton height={COVER_SKELETON_HEIGHT} />
      <Skeleton height={TICKET_SKELETON_HEIGHT} />
      <Skeleton height={TABS_SKELETON_HEIGHT} />
      <Skeleton height={BLOCK_SKELETON_HEIGHT} />
      <Skeleton height={BLOCK_SKELETON_HEIGHT} />
    </View>
  );
}

/** S19 Trip: the saved trip, read-only. The same ticket header and timeline as the draft. */
export function TripScreen({ navigation, route }: NativeStackScreenProps<RootStackParamList, 'Trip'>) {
  const { spacing } = useTheme();
  const { data, error, isLoading, refetch } = useGetTripQuery(route.params.tripId);
  const { data: cities } = useGetCitiesQuery();

  const content = () => {
    if (isLoading) {
      return <TripSkeleton />;
    }
    if (error) {
      if (errorCode(error) === 'not_found') {
        return (
          <EmptyState
            icon={IconLuggage}
            message="This trip no longer exists."
            actionLabel="Back to your trips"
            onAction={() => navigation.navigate('MainTabs', { screen: 'Trips' })}
          />
        );
      }
      return <ErrorState message={errorMessage(error)} onRetry={refetch} />;
    }
    if (!data) {
      return null;
    }
    const { trip } = data;
    const cover = cities?.find(city => city.slug === trip.city_slug)?.hero ?? null;
    return (
      <View style={{ gap: spacing[4] }}>
        <TripHeader
          title={trip.title}
          cover={cover}
          cityTitle={cities?.find(city => city.slug === trip.city_slug)?.title ?? trip.title}
          dates={trip.start_date ? formatTripDates(trip.start_date, trip.days) : null}
          days={trip.days}
          travellers={trip.travellers}
          budgetMinor={trip.budget_minor}
          currency={trip.budget_currency}
        />
        <PlanDays days={data.days} disclaimer={data.disclaimer} credits={data.credits} provider={trip.generated_by.provider} />
      </View>
    );
  };

  return (
    <Screen edges={['left', 'right', 'bottom']} testID="screen-trip">
      <ScrollView contentContainerStyle={{ paddingBottom: spacing[6] }}>{content()}</ScrollView>
    </Screen>
  );
}
