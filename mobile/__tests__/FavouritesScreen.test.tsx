import { cleanup, render, screen, userEvent } from '@testing-library/react-native';
import { Provider } from 'react-redux';
import { FavouritesScreen } from '../src/features/favourites/FavouritesScreen';
import { makeAppStore, mockApp, teardownAppStores } from '../testing/appHarness';
import { fail, ok, type BackendRoute } from '../testing/backendFetch';
import index from './fixtures/index.json';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate }),
}));

const BACKEND: Record<string, BackendRoute> = {
  'GET /v1/favourites': ok({ favourites: [{ city_slug: 'jaipur', created_at: '2026-11-02T10:00:00Z' }] }),
  'GET /v1/favourite-places': ok({
    places: [{ city_slug: 'agra', place_key: 'see:taj', wikidata_qid: null, place_name: 'Taj Mahal', created_at: '2026-11-03T10:00:00Z' }],
  }),
};
const CATALOGUE = { 'v1/index.json': { status: 200, body: index } };

async function renderFavourites(signedIn = true, backend: Record<string, BackendRoute> = BACKEND) {
  mockApp(backend, CATALOGUE);
  await render(
    <Provider store={makeAppStore(signedIn)}>
      <FavouritesScreen />
    </Provider>,
  );
}

beforeEach(() => mockNavigate.mockReset());
afterEach(async () => {
  await cleanup();
});
afterAll(teardownAppStores);

describe('FavouritesScreen', () => {
  test('lists hearted cities and places together, newest first', async () => {
    await renderFavourites();

    const place = await screen.findByRole('button', { name: /^Place: Taj Mahal/ });
    const city = screen.getByRole('button', { name: /^City: Jaipur/ });
    const labels = screen.getAllByRole('button').map(b => b.props.accessibilityLabel as string);
    expect(labels.indexOf(place.props.accessibilityLabel)).toBeLessThan(labels.indexOf(city.props.accessibilityLabel));
  });

  test('the Cities and Places filters narrow the one list', async () => {
    await renderFavourites();
    const user = userEvent.setup();
    await screen.findByRole('button', { name: /^Place: Taj Mahal/ });

    await user.press(screen.getByRole('tab', { name: 'Cities' }));
    expect(screen.queryByRole('button', { name: /^Place:/ })).toBeNull();
    expect(screen.getByRole('button', { name: /^City: Jaipur/ })).toBeOnTheScreen();

    await user.press(screen.getByRole('tab', { name: 'Places' }));
    expect(screen.queryByRole('button', { name: /^City:/ })).toBeNull();
    expect(screen.getByRole('button', { name: /^Place: Taj Mahal/ })).toBeOnTheScreen();
  });

  test('a city row opens that city; a place row opens the place\'s city', async () => {
    await renderFavourites();
    const user = userEvent.setup();

    await user.press(await screen.findByRole('button', { name: /^Place: Taj Mahal/ }));
    expect(mockNavigate).toHaveBeenLastCalledWith('City', { slug: 'agra', title: undefined });

    await user.press(screen.getByRole('button', { name: /^City: Jaipur/ }));
    expect(mockNavigate).toHaveBeenLastCalledWith('City', { slug: 'jaipur', title: 'Jaipur' });
  });

  test('says so when there are no favourites in a filter', async () => {
    await renderFavourites(true, { 'GET /v1/favourites': ok({ favourites: [] }), 'GET /v1/favourite-places': ok({ places: [] }) });

    expect(await screen.findByText('Tap the heart on a city or a place to keep it here.')).toBeOnTheScreen();
  });

  test('a failed load is an error with a retry, never "no favourites"', async () => {
    await renderFavourites(true, { 'GET /v1/favourites': fail(500, 'internal_error'), 'GET /v1/favourite-places': fail(500, 'internal_error') });

    expect(await screen.findByRole('button', { name: 'Try again' })).toBeOnTheScreen();
    expect(screen.queryByText(/Tap the heart/)).toBeNull();
  });

  test('signed out: asks to sign in', async () => {
    await renderFavourites(false);
    const user = userEvent.setup();

    await user.press(await screen.findByRole('button', { name: 'Sign in' }));

    expect(mockNavigate).toHaveBeenCalledWith('Login');
  });
});
