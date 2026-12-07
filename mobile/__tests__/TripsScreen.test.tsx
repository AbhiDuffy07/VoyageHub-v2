import { cleanup, render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { Provider } from 'react-redux';
import { TripsScreen } from '../src/features/trips/TripsScreen';
import type { TripSummary } from '../src/services/backendTypes';
import { makeAppStore, mockApp, teardownAppStores } from '../testing/appHarness';
import { fail, ok } from '../testing/backendFetch';
import index from './fixtures/index.json';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate }),
}));

const CATALOGUE = { 'v1/index.json': { status: 200, body: index } };
const FIRST = 'GET /v1/trips?limit=20';

const trip = (id: string, start: string | null, end: string | null): TripSummary => ({
  id,
  city_slug: 'jaipur',
  title: `Trip ${id}`,
  days: 2,
  start_date: start,
  end_date: end,
  travellers: 2,
  budget_minor: 1500000,
  budget_currency: 'INR',
  pace: 'standard',
  created_at: '2026-11-27T10:00:00Z',
});
const upcoming = (id: string) => trip(id, '2099-03-12', '2099-03-13');
const past = (id: string) => trip(id, '2000-03-12', '2000-03-13');
const saved = (id: string) => trip(id, null, null);
const page = (trips: TripSummary[], next_cursor: string | null = null) => ok({ trips, next_cursor });

async function renderTrips(backend: Parameters<typeof mockApp>[0], signedIn = true) {
  const mock = mockApp(backend, CATALOGUE);
  await render(
    <Provider store={makeAppStore(signedIn)}>
      <TripsScreen />
    </Provider>,
  );
  return mock;
}

// A tab's name starts with its label; a count follows once every page is in ("Upcoming · 2").
const tab = (name: string) => screen.getByRole('tab', { name: new RegExp(`^${name}`) });

beforeEach(() => mockNavigate.mockReset());
afterEach(async () => {
  await cleanup();
});
afterAll(teardownAppStores);

describe('TripsScreen', () => {
  test('signed out: asks to sign in and asks the server nothing', async () => {
    const mock = await renderTrips({}, false);

    expect(screen.getByText('Sign in to see your trips.')).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Sign in' }));

    expect(mockNavigate).toHaveBeenCalledWith('Login');
    expect(mock.requests().filter(r => r.url.includes('/v1/trips'))).toHaveLength(0);
  });

  test('shows skeleton cards while the first page loads', async () => {
    await renderTrips({ [FIRST]: () => new Promise(() => {}) });

    expect(await screen.findByTestId('trips-loading', { includeHiddenElements: true })).toBeOnTheScreen();
  });

  test('starts on Upcoming, and the tabs split the trips by their dates', async () => {
    await renderTrips({ [FIRST]: page([past('old'), upcoming('soon'), saved('idea')]) });
    const user = userEvent.setup();

    expect(await screen.findByText('Trip soon')).toBeOnTheScreen();
    expect(tab('Upcoming')).toBeSelected();
    expect(screen.queryByText('Trip old')).toBeNull();
    expect(screen.queryByText('Trip idea')).toBeNull();

    await user.press(tab('Past'));
    expect(screen.getByText('Trip old')).toBeOnTheScreen();
    expect(screen.queryByText('Trip soon')).toBeNull();

    await user.press(tab('No dates yet'));
    expect(screen.getByText('Trip idea')).toBeOnTheScreen();
  });

  test('the tabs show real counts once every page is in, and no count for an empty tab', async () => {
    await renderTrips({ [FIRST]: page([upcoming('a'), upcoming('b'), saved('idea')]) });

    await screen.findByText('Trip a');
    expect(screen.getByRole('tab', { name: 'Upcoming · 2' })).toBeOnTheScreen();
    expect(screen.getByRole('tab', { name: 'No dates yet · 1' })).toBeOnTheScreen();
    expect(screen.getByRole('tab', { name: 'Past' })).toBeOnTheScreen();
  });

  test('each empty tab says what goes there and offers "Plan a trip"', async () => {
    await renderTrips({ [FIRST]: page([saved('idea')]) });
    const user = userEvent.setup();

    expect(await screen.findByText('No upcoming trips yet.')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Plan a trip' }));
    expect(mockNavigate).toHaveBeenCalledWith('Planner');

    await user.press(tab('Past'));
    expect(screen.getByText('Trips you have taken show up here.')).toBeOnTheScreen();
  });

  test('a failed load is an error with "Try again", never "no trips"', async () => {
    let calls = 0;
    await renderTrips({ [FIRST]: () => (++calls === 1 ? fail(503, 'service_unavailable') : page([upcoming('soon')])) });

    expect(await screen.findByText('This is not available right now. Try again later.')).toBeOnTheScreen();
    expect(screen.queryByText('No upcoming trips yet.')).toBeNull();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Trip soon')).toBeOnTheScreen();
  });

  test('keeps loading pages while the chosen tab is empty and more exist, and does not say "no trips" meanwhile', async () => {
    const mock = await renderTrips({
      [FIRST]: page([past('old')], 'next-1'),
      'GET /v1/trips?limit=20&cursor=next-1': page([upcoming('soon')], null),
    });

    expect(await screen.findByText('Trip soon')).toBeOnTheScreen();
    expect(screen.queryByText('No upcoming trips yet.')).toBeNull();
    expect(mock.requests().map(r => new URL(r.url).search)).toEqual(['?limit=20', '?limit=20&cursor=next-1']);
  });

  test('loads every page even when the tab already has trips, so the order is right across pages', async () => {
    const mock = await renderTrips({
      [FIRST]: page([upcoming('later')], 'next-1'),
      'GET /v1/trips?limit=20&cursor=next-1': page([upcoming('b')], null),
    });

    expect(await screen.findByText('Trip b')).toBeOnTheScreen();
    expect(screen.getByText('Trip later')).toBeOnTheScreen();
    expect(mock.requests()).toHaveLength(2);
  });

  test('a failed later page keeps the trips already loaded, offers "Try again", and is not asked for again by itself', async () => {
    let calls = 0;
    const mock = await renderTrips({
      [FIRST]: page([upcoming('a')], 'next-1'),
      'GET /v1/trips?limit=20&cursor=next-1': () => (++calls === 1 ? fail(503, 'service_unavailable') : page([upcoming('b')], null)),
    });

    expect(await screen.findByText('This is not available right now. Try again later.')).toBeOnTheScreen();
    expect(screen.getByText('Trip a')).toBeOnTheScreen();
    expect(screen.queryByText('No upcoming trips yet.')).toBeNull();
    await new Promise<void>(resolve => setTimeout(() => resolve(), 300)); // a retry loop would send more requests by now
    expect(calls).toBe(1);

    await userEvent.setup().press(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Trip b')).toBeOnTheScreen();
    expect(screen.getByText('Trip a')).toBeOnTheScreen();
    expect(mock.requests().filter(r => r.url.includes('cursor=next-1'))).toHaveLength(2);
  });

  test('once every page is loaded and the tab is still empty, it says so', async () => {
    await renderTrips({
      [FIRST]: page([past('old')], 'next-1'),
      'GET /v1/trips?limit=20&cursor=next-1': page([past('older')], null),
    });

    expect(await screen.findByText('No upcoming trips yet.')).toBeOnTheScreen();
  });

  test('tapping a trip opens it', async () => {
    await renderTrips({ [FIRST]: page([upcoming('soon')]) });

    await userEvent.setup().press(await screen.findByRole('button', { name: /^Trip soon/ }));

    expect(mockNavigate).toHaveBeenCalledWith('Trip', { tripId: 'soon' });
  });

  test("a trip's card shows its city's photo from the catalogue", async () => {
    await renderTrips({ [FIRST]: page([upcoming('soon')]) });

    await waitFor(() => expect(screen.getByTestId('catalogue-image')).toBeOnTheScreen());
  });
});
