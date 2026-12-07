import { configureStore } from '@reduxjs/toolkit';
import { render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { Platform, ToastAndroid } from 'react-native';
import { Provider } from 'react-redux';
import { authReducer, sessionChanged } from '../src/features/auth/authSlice';
import { FavouriteButton } from '../src/features/city/FavouriteButton';
import { api } from '../src/services/api';
import { supabase } from '../src/services/supabase';
import { fail, mockBackend, ok } from '../testing/backendFetch';

jest.mock('../src/services/supabase', () => ({ supabase: { auth: { getSession: jest.fn() } } }));
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate }),
}));

const getSession = supabase.auth.getSession as unknown as jest.Mock;
const SAVE = { name: 'Save Agra to favourites' };
const REMOVE = { name: 'Remove Agra from favourites' };
const agraFavourite = { city_slug: 'agra', created_at: '2026-11-20T10:00:00Z' };

/** A fake backend that remembers favourites, as the real one does. */
function favouritesServer(initial: (typeof agraFavourite)[]) {
  let saved = [...initial];
  return mockBackend({
    'GET /v1/favourites': () => ok({ favourites: saved }),
    'PUT /v1/favourites/agra': () => {
      saved = [agraFavourite];
      return ok({ city_slug: 'agra', favourite: true });
    },
    'DELETE /v1/favourites/agra': () => {
      saved = [];
      return ok({ city_slug: 'agra', favourite: false });
    },
  });
}

async function renderHeart(signedIn: boolean) {
  const store = configureStore({
    reducer: { [api.reducerPath]: api.reducer, auth: authReducer },
    middleware: getDefault => getDefault().concat(api.middleware),
    enhancers: getDefault => getDefault({ autoBatch: { type: 'tick' } }),
  });
  store.dispatch(sessionChanged(signedIn ? { userId: 'u1', email: 'asha@example.com' } : null));
  await render(
    <Provider store={store}>
      <FavouriteButton slug="agra" title="Agra" />
    </Provider>,
  );
}

afterEach(() => jest.restoreAllMocks());

beforeEach(() => {
  jest.resetAllMocks();
  getSession.mockResolvedValue({ data: { session: { access_token: 'tok' } } });
});

describe('FavouriteButton', () => {
  test('signed out: opens sign-in and asks the server nothing', async () => {
    const backend = mockBackend({});
    await renderHeart(false);

    await userEvent.setup().press(screen.getByRole('button', SAVE));

    expect(mockNavigate).toHaveBeenCalledWith('Login');
    expect(backend.fetch).not.toHaveBeenCalled();
  });

  test('signed in: hearting saves the city and shows it as saved', async () => {
    const backend = favouritesServer([]);
    await renderHeart(true);

    await userEvent.setup().press(await screen.findByRole('button', SAVE));

    expect(await screen.findByRole('button', REMOVE)).toBeSelected();
    expect(backend.requests().some(r => r.method === 'PUT')).toBe(true);
  });

  test('signed in: a saved city can be removed', async () => {
    const backend = favouritesServer([agraFavourite]);
    await renderHeart(true);

    await userEvent.setup().press(await screen.findByRole('button', REMOVE));

    expect(await screen.findByRole('button', SAVE)).not.toBeSelected();
    expect(backend.requests().some(r => r.method === 'DELETE')).toBe(true);
  });

  test('a second tap while the first is still on its way sends nothing', async () => {
    let answer: (value: ReturnType<typeof ok>) => void = () => {};
    const backend = mockBackend({
      'GET /v1/favourites': ok({ favourites: [] }),
      'PUT /v1/favourites/agra': () => new Promise(resolve => (answer = resolve)),
    });
    await renderHeart(true);
    const user = userEvent.setup();

    await user.press(await screen.findByRole('button', SAVE));
    await user.press(screen.getByRole('button', REMOVE));
    answer(ok({ city_slug: 'agra', favourite: true }));

    await waitFor(() => expect(backend.requests().filter(r => r.method === 'PUT')).toHaveLength(1));
    expect(backend.requests().some(r => r.method === 'DELETE')).toBe(false);
  });

  test('when saving fails, the heart goes back and the user is told why', async () => {
    jest.replaceProperty(Platform, 'OS', 'android'); // Jest runs as iOS by default
    const toast = jest.spyOn(ToastAndroid, 'show').mockImplementation(() => {});
    mockBackend({
      'GET /v1/favourites': ok({ favourites: [] }),
      'PUT /v1/favourites/agra': fail(503, 'service_unavailable'),
    });
    await renderHeart(true);

    await userEvent.setup().press(await screen.findByRole('button', SAVE));

    await waitFor(() => expect(toast).toHaveBeenCalledWith('This is not available right now. Try again later.', ToastAndroid.SHORT));
    expect(screen.getByRole('button', SAVE)).not.toBeSelected();
  });

  test('when the request times out (the 15 s abort), the heart goes back and the user is told', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const toast = jest.spyOn(ToastAndroid, 'show').mockImplementation(() => {});
    mockBackend({
      'GET /v1/favourites': ok({ favourites: [] }),
      'PUT /v1/favourites/agra': () => {
        throw Object.assign(new Error('Aborted'), { name: 'AbortError' }); // what React Native's fetch does at the timeout
      },
    });
    await renderHeart(true);

    await userEvent.setup().press(await screen.findByRole('button', SAVE));

    await waitFor(() => expect(toast).toHaveBeenCalledWith('This is taking too long. Try again.', ToastAndroid.SHORT));
    expect(screen.getByRole('button', SAVE)).not.toBeSelected();
  });
});
