import { cleanup, render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { Alert, Platform, ToastAndroid } from 'react-native';
import { Provider } from 'react-redux';
import { TripScreen } from '../src/features/trips/TripScreen';
import { makeAppStore, mockApp, teardownAppStores } from '../testing/appHarness';
import { fail, ok } from '../testing/backendFetch';
import { tripFixture } from '../testing/planFixtures';
import index from './fixtures/index.json';

jest.mock('@react-navigation/native', () => ({ ...jest.requireActual('@react-navigation/native'), useIsFocused: () => true }));

const navigation = { navigate: jest.fn(), goBack: jest.fn() };
const CATALOGUE = { 'v1/index.json': { status: 200, body: index } };

async function renderTrip(backend: Parameters<typeof mockApp>[0]) {
  const mock = mockApp(backend, CATALOGUE);
  await render(
    <Provider store={makeAppStore(true)}>
      <TripScreen navigation={navigation as never} route={{ key: 't', name: 'Trip', params: { tripId: 'trip-1' } }} />
    </Provider>,
  );
  return mock;
}

beforeEach(() => Object.values(navigation).forEach(fn => fn.mockReset()));
afterEach(async () => {
  await cleanup();
});
afterAll(teardownAppStores);

describe('TripScreen', () => {
  test('shows a skeleton shaped like the trip while it loads', async () => {
    await renderTrip({ 'GET /v1/trips/trip-1': () => new Promise(() => {}) });

    expect(await screen.findByTestId('trip-loading', { includeHiddenElements: true })).toBeOnTheScreen();
  });

  test('shows the cover title bar, the days, the budget card and the sources', async () => {
    await renderTrip({ 'GET /v1/trips/trip-1': ok(tripFixture()) });

    expect(await screen.findByText('Jaipur: 3 days')).toBeOnTheScreen();
    expect(screen.getByLabelText('Dates: 12–14 Mar 2099')).toBeOnTheScreen();
    expect(screen.getByLabelText('2 travellers')).toBeOnTheScreen();
    expect(screen.getByTestId('budget-card')).toBeOnTheScreen();
    expect(screen.getByText('₹25,000')).toBeOnTheScreen();
    expect(screen.getByRole('tab', { name: /^Day 1, Thu 12 Mar/ })).toBeOnTheScreen();
    expect(screen.getByText('Day 1 · Forts and old streets')).toBeOnTheScreen();
    // Credits sit behind one "Photo credits" row (DESIGN-v2), not a plain list.
    expect(screen.getByRole('button', { name: /^Photo credits, 1 photo/ })).toBeOnTheScreen();
    expect(screen.queryByText('Photo: A. Writer, CC BY-SA 4.0')).toBeNull();
  });

  test('an undated trip says its dates are not set, and its tabs show only day numbers', async () => {
    await renderTrip({
      'GET /v1/trips/trip-1': ok(tripFixture({ start_date: null, end_date: null }, [{ ...tripFixture().days[0], date: null }])),
    });

    expect(await screen.findByLabelText('3 days · no dates yet')).toBeOnTheScreen();
    expect(screen.getByRole('tab', { name: 'Day 1' })).toBeOnTheScreen();
  });

  test('a trip that is gone says so and leads back to the trips list', async () => {
    await renderTrip({ 'GET /v1/trips/trip-1': fail(404, 'not_found') });

    expect(await screen.findByText('This trip no longer exists.')).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Back to your trips' }));

    expect(navigation.navigate).toHaveBeenCalledWith('MainTabs', { screen: 'Trips' });
  });

  test('Back on the cover goes back', async () => {
    await renderTrip({ 'GET /v1/trips/trip-1': ok(tripFixture()) });

    await userEvent.setup().press(await screen.findByRole('button', { name: 'Back' }));

    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  test('another failure is an error with "Try again", never "no trip"', async () => {
    let calls = 0;
    const mock = await renderTrip({ 'GET /v1/trips/trip-1': () => (++calls === 1 ? fail(503, 'service_unavailable') : ok(tripFixture())) });

    expect(await screen.findByText('This is not available right now. Try again later.')).toBeOnTheScreen();
    expect(screen.queryByText('This trip no longer exists.')).toBeNull();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Jaipur: 3 days')).toBeOnTheScreen();
    expect(mock.requests().filter(r => r.method === 'GET' && r.url.endsWith('/v1/trips/trip-1'))).toHaveLength(2);
  });

  describe('deleting the trip', () => {
    const alertSpy = () => jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    /** Presses the named button of the last Alert, as the user would. */
    const choose = (spy: jest.SpyInstance, text: string) => {
      const buttons = spy.mock.calls[spy.mock.calls.length - 1][2] as { text: string; onPress?: () => void }[];
      buttons.find(b => b.text === text)?.onPress?.();
    };

    test('asks first, then deletes the trip and goes back to the list', async () => {
      const alert = alertSpy();
      const mock = await renderTrip({ 'GET /v1/trips/trip-1': ok(tripFixture()), 'DELETE /v1/trips/trip-1': ok({ deleted: true }) });

      await userEvent.setup().press(await screen.findByRole('button', { name: 'Delete trip' }));

      expect(alert).toHaveBeenCalledWith('Delete this trip?', expect.any(String), expect.any(Array));
      expect(mock.requests().some(r => r.method === 'DELETE')).toBe(false); // nothing yet: only the question
      choose(alert, 'Delete');
      await waitFor(() => expect(navigation.goBack).toHaveBeenCalled());
      expect(mock.requests().filter(r => r.method === 'DELETE')).toHaveLength(1);
    });

    test('Cancel keeps the trip and sends nothing', async () => {
      const alert = alertSpy();
      const mock = await renderTrip({ 'GET /v1/trips/trip-1': ok(tripFixture()) });

      await userEvent.setup().press(await screen.findByRole('button', { name: 'Delete trip' }));
      choose(alert, 'Cancel');

      expect(mock.requests().some(r => r.method === 'DELETE')).toBe(false);
      expect(navigation.goBack).not.toHaveBeenCalled();
    });

    test('a failed delete says so and stays on the trip', async () => {
      jest.replaceProperty(Platform, 'OS', 'android');
      const toast = jest.spyOn(ToastAndroid, 'show').mockImplementation(() => {});
      const alert = alertSpy();
      await renderTrip({ 'GET /v1/trips/trip-1': ok(tripFixture()), 'DELETE /v1/trips/trip-1': fail(503, 'service_unavailable') });

      await userEvent.setup().press(await screen.findByRole('button', { name: 'Delete trip' }));
      choose(alert, 'Delete');

      await waitFor(() => expect(toast).toHaveBeenCalledWith('This is not available right now. Try again later.', ToastAndroid.SHORT));
      expect(navigation.goBack).not.toHaveBeenCalled();
    });
  });
});
