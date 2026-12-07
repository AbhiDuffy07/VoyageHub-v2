import { bucketTrips, tripBucket } from '../src/features/trips/buckets';
import type { TripSummary } from '../src/services/backendTypes';

const trip = (id: string, start: string | null, end: string | null, createdAt = '2026-11-01T10:00:00Z'): TripSummary => ({
  id,
  city_slug: 'jaipur',
  title: id,
  days: 3,
  start_date: start,
  end_date: end,
  travellers: 2,
  budget_minor: 2500000,
  budget_currency: 'INR',
  pace: 'standard',
  created_at: createdAt,
});

const TODAY = '2026-11-28';

describe('tripBucket', () => {
  test('a trip with no dates goes under No dates yet', () => {
    expect(tripBucket(trip('a', null, null), TODAY)).toBe('undated');
  });

  test('a trip that has not ended is Upcoming, including today and the last day itself', () => {
    expect(tripBucket(trip('a', '2026-12-10', '2026-12-12'), TODAY)).toBe('upcoming');
    expect(tripBucket(trip('b', '2026-11-26', '2026-11-28'), TODAY)).toBe('upcoming'); // ends today
    expect(tripBucket(trip('c', '2026-11-28', '2026-11-28'), TODAY)).toBe('upcoming');
  });

  test('a trip that ended before today is Past', () => {
    expect(tripBucket(trip('a', '2026-11-20', '2026-11-22'), TODAY)).toBe('past');
    expect(tripBucket(trip('b', '2026-11-26', '2026-11-27'), TODAY)).toBe('past');
  });

  test('a dated trip missing its end date is worked out from its start and days', () => {
    expect(tripBucket({ ...trip('a', '2026-11-27', null), days: 2 }, TODAY)).toBe('upcoming'); // ends the 28th
    expect(tripBucket({ ...trip('b', '2026-11-20', null), days: 2 }, TODAY)).toBe('past');
  });
});

describe('bucketTrips', () => {
  const trips = [
    trip('later', '2027-01-05', '2027-01-07'),
    trip('soon', '2026-12-01', '2026-12-03'),
    trip('old', '2026-09-01', '2026-09-03'),
    trip('older', '2026-03-01', '2026-03-03'),
    trip('idea-new', null, null, '2026-11-20T10:00:00Z'),
    trip('idea-old', null, null, '2026-10-01T10:00:00Z'),
  ];

  test('Upcoming is soonest first', () => {
    expect(bucketTrips(trips, TODAY).upcoming.map(t => t.id)).toEqual(['soon', 'later']);
  });

  test('Past is most recent first', () => {
    expect(bucketTrips(trips, TODAY).past.map(t => t.id)).toEqual(['old', 'older']);
  });

  test('No dates yet is newest saved first', () => {
    expect(bucketTrips(trips, TODAY).undated.map(t => t.id)).toEqual(['idea-new', 'idea-old']);
  });

  test('does not change the list it was given', () => {
    const copy = [...trips];
    bucketTrips(trips, TODAY);
    expect(trips).toEqual(copy);
  });
});
