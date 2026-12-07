import type { TripSummary } from '../../services/backendTypes';
import { endDate } from './dates';

export type TripBucket = 'upcoming' | 'past' | 'undated';

/**
 * Where a trip belongs in My Trips, worked out from its dates. No dates: No dates yet. Otherwise Upcoming until the
 * last day is over (a trip that ends today is still Upcoming), then Past. `today` is "YYYY-MM-DD", which
 * compares correctly as text.
 */
export function tripBucket(trip: TripSummary, today: string): TripBucket {
  if (!trip.start_date) {
    return 'undated';
  }
  const end = trip.end_date ?? endDate(trip.start_date, trip.days);
  return end >= today ? 'upcoming' : 'past';
}

// Dated trips always have a start date by the time they are sorted by it.
const byStart = (a: TripSummary, b: TripSummary) => (a.start_date ?? '').localeCompare(b.start_date ?? '');

/** The trips split into the three tabs: Upcoming soonest first, Past most recent first, No dates yet newest first. */
export function bucketTrips(trips: readonly TripSummary[], today: string): Record<TripBucket, TripSummary[]> {
  const grouped: Record<TripBucket, TripSummary[]> = { upcoming: [], past: [], undated: [] };
  for (const trip of trips) {
    grouped[tripBucket(trip, today)].push(trip);
  }
  return {
    upcoming: [...grouped.upcoming].sort(byStart),
    past: [...grouped.past].sort((a, b) => byStart(b, a)),
    undated: [...grouped.undated].sort((a, b) => b.created_at.localeCompare(a.created_at)),
  };
}
