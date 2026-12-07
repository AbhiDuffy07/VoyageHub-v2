import { cleanup, render, screen, userEvent } from '@testing-library/react-native';
import { Provider } from 'react-redux';
import { signOut } from '../src/features/auth/authApi';
import { sessionChanged, type SessionUser } from '../src/features/auth/authSlice';
import { initial, ProfileScreen } from '../src/features/profile/ProfileScreen';
import { makeAppStore, mockApp, teardownAppStores } from '../testing/appHarness';
import { fail, ok, type BackendRoute } from '../testing/backendFetch';

jest.mock('../src/features/auth/authApi');
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate }),
}));

const signOutMock = signOut as jest.MockedFunction<typeof signOut>;

const trip = (id: string) => ({
  id,
  city_slug: 'jaipur',
  title: id,
  days: 2,
  start_date: null,
  end_date: null,
  travellers: 1,
  budget_minor: 100000,
  budget_currency: 'INR',
  pace: 'standard',
  created_at: '2026-11-01T10:00:00Z',
});

const savedPlace = (i: number) => ({ city_slug: 'paris', place_key: `p${i}`, wikidata_qid: null, place_name: `P${i}`, created_at: '2026-11-01T10:00:00Z' });

const BACKEND: Record<string, BackendRoute> = {
  'GET /v1/trips?limit=20': ok({ trips: [trip('a'), trip('b'), trip('c')], next_cursor: null }),
  'GET /v1/favourite-places': ok({ places: Array.from({ length: 14 }, (_, i) => savedPlace(i)) }),
  'GET /v1/favourites': ok({ favourites: [{ city_slug: 'paris', created_at: '2026-11-01T10:00:00Z' }] }),
};

async function renderProfile(session: SessionUser | null, backend: Record<string, BackendRoute> = BACKEND) {
  mockApp(backend, {});
  const store = makeAppStore(false);
  store.dispatch(sessionChanged(session));
  await render(
    <Provider store={store}>
      <ProfileScreen />
    </Provider>,
  );
}

// Not resetAllMocks: it would also wipe the safe-area mock's insets that Screen reads.
beforeEach(() => {
  signOutMock.mockReset();
  mockNavigate.mockReset();
});
afterEach(async () => {
  await cleanup();
});
afterAll(teardownAppStores);

describe('ProfileScreen', () => {
  test('signed in with Google: initials avatar, name, email and the sign-in method', async () => {
    await renderProfile({ userId: 'u1', email: 'asha@example.com', name: 'Asha', provider: 'google' });

    expect(screen.getByText('A')).toBeOnTheScreen();
    expect(screen.getByText('Asha')).toBeOnTheScreen();
    expect(screen.getByText('asha@example.com')).toBeOnTheScreen();
    expect(screen.getByText('Signed in with Google')).toBeOnTheScreen();
  });

  test('two real counts: trips, and favourites (cities and places together)', async () => {
    await renderProfile({ userId: 'u1', email: 'a@b.co' });

    expect(await screen.findByLabelText('Trips: 3')).toBeOnTheScreen();
    expect(await screen.findByLabelText('Favourites: 15')).toBeOnTheScreen(); // 14 places + 1 city
  });

  test('the Favourites count opens the Favourites screen and the Trips count opens My Trips', async () => {
    await renderProfile({ userId: 'u1', email: 'a@b.co' });
    const user = userEvent.setup();

    await user.press(await screen.findByRole('button', { name: 'Favourites: 15' }));
    expect(mockNavigate).toHaveBeenCalledWith('Favourites');

    await user.press(screen.getByRole('button', { name: 'Trips: 3' }));
    expect(mockNavigate).toHaveBeenCalledWith('MainTabs', { screen: 'Trips' });
  });

  test('a count that fails to load is a dash, never 0', async () => {
    await renderProfile({ userId: 'u1', email: 'a@b.co' }, { ...BACKEND, 'GET /v1/favourites': fail(500, 'internal') });

    expect(await screen.findByLabelText('Favourites: not available')).toBeOnTheScreen();
  });

  test('more trips than one page shows "20+", not a wrong total', async () => {
    const page = Array.from({ length: 20 }, (_, i) => trip(`t${i}`));
    await renderProfile({ userId: 'u1', email: 'a@b.co' }, { ...BACKEND, 'GET /v1/trips?limit=20': ok({ trips: page, next_cursor: 'next' }) });

    expect(await screen.findByLabelText('Trips: 20+')).toBeOnTheScreen();
  });

  test('no Notifications or Language rows; the theme follows the system', async () => {
    await renderProfile({ userId: 'u1', email: 'a@b.co' });

    expect(screen.queryByText(/Notifications/)).toBeNull();
    expect(screen.queryByText(/Language/)).toBeNull();
    expect(screen.getByLabelText('Theme: System')).toBeOnTheScreen();
  });

  test('signed in: offers Delete account, which opens its own screen', async () => {
    await renderProfile({ userId: 'u1', email: 'asha@example.com' });

    await userEvent.setup().press(screen.getByRole('button', { name: 'Delete account' }));

    expect(mockNavigate).toHaveBeenCalledWith('DeleteAccount');
  });

  test('signed out: does not offer Delete account, and offers Sign in', async () => {
    await renderProfile(null);

    expect(screen.queryByRole('button', { name: 'Delete account' })).toBeNull();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Sign in' }));
    expect(mockNavigate).toHaveBeenCalledWith('Login');
  });

  test('signed in: Sign out signs out', async () => {
    signOutMock.mockResolvedValue({ ok: true });
    await renderProfile({ userId: 'u1', email: 'a@b.co' });

    expect(screen.getByText('a@b.co')).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Sign out' }));

    expect(signOutMock).toHaveBeenCalledTimes(1);
  });

  test('signed in: shows a message when sign-out fails', async () => {
    signOutMock.mockResolvedValue({ ok: false, message: 'Something went wrong. Please try again.' });
    await renderProfile({ userId: 'u1', email: 'a@b.co' });

    await userEvent.setup().press(screen.getByRole('button', { name: 'Sign out' }));

    expect(await screen.findByText('Something went wrong. Please try again.')).toBeOnTheScreen();
  });
});

describe('initial', () => {
  test('the name first, then the email, then a question mark', () => {
    expect(initial('asha', 'z@b.co')).toBe('A');
    expect(initial(null, 'zoe@b.co')).toBe('Z');
    expect(initial(null, null)).toBe('?');
  });

  test('skips an emoji or symbol in front, never half a character', () => {
    expect(initial('🌍 Wanderer', null)).toBe('W');
    expect(initial('  ', 'émile@b.co')).toBe('É');
    expect(initial('✈️✈️', null)).toBe('?');
    expect(initial('अनन्या', null)).toBe('अ');
  });
});
