import { render, screen, userEvent } from '@testing-library/react-native';
import { Platform, ToastAndroid } from 'react-native';
import { Provider } from 'react-redux';
import { PlaceHeartButton } from '../src/features/catalogue/PlaceHeartButton';
import type { PlaceRef } from '../src/services/favouritePlacesApi';
import { supabase } from '../src/services/supabase';
import { fail, mockBackend, ok } from '../testing/backendFetch';
import { makeAppStore, teardownAppStores } from '../testing/appHarness';

jest.mock('../src/services/supabase', () => ({ supabase: { auth: { getSession: jest.fn() } } }));
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate }),
}));

const getSession = supabase.auth.getSession as unknown as jest.Mock;
const EIFFEL: PlaceRef = { citySlug: 'paris', key: 'see:eiffel', wikidataQid: 'Q243', name: 'Eiffel Tower' };
const SAVE = { name: 'Save Eiffel Tower' };
const REMOVE = { name: 'Remove Eiffel Tower from saved places' };
const storedRow = {
  city_slug: 'paris',
  place_key: 'see:eiffel-old-key',
  wikidata_qid: 'Q243',
  place_name: 'Eiffel Tower',
  created_at: '2026-11-29T10:00:00Z',
};

async function renderHeart(signedIn: boolean) {
  await render(
    <Provider store={makeAppStore(signedIn)}>
      <PlaceHeartButton place={EIFFEL} />
    </Provider>,
  );
}

beforeEach(() => {
  mockNavigate.mockReset();
  getSession.mockResolvedValue({ data: { session: { access_token: 'tok' } } });
});
afterEach(() => jest.restoreAllMocks());
afterAll(teardownAppStores);

describe('PlaceHeartButton', () => {
  test('signed out: opens sign-in and asks the server nothing', async () => {
    const backend = mockBackend({});
    await renderHeart(false);

    await userEvent.setup().press(screen.getByRole('button', SAVE));

    expect(mockNavigate).toHaveBeenCalledWith('Login');
    expect(backend.fetch).not.toHaveBeenCalled();
  });

  test('shows a place saved under an older key as saved (matched by its QID)', async () => {
    mockBackend({ 'GET /v1/favourite-places': ok({ places: [storedRow] }) });
    await renderHeart(true);

    expect(await screen.findByRole('button', REMOVE)).toBeSelected();
  });

  test('hearting saves the place', async () => {
    const backend = mockBackend({
      'GET /v1/favourite-places': ok({ places: [] }),
      'PUT /v1/favourite-places': ok({ city_slug: 'paris', place_key: 'see:eiffel', wikidata_qid: 'Q243', favourite: true }),
    });
    await renderHeart(true);

    await userEvent.setup().press(await screen.findByRole('button', SAVE));

    expect(await screen.findByRole('button', REMOVE)).toBeSelected();
    expect(backend.requests().some(r => r.method === 'PUT')).toBe(true);
  });

  test('when the server refuses, the heart goes back and the user is told why', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const toast = jest.spyOn(ToastAndroid, 'show').mockImplementation(() => {});
    mockBackend({
      'GET /v1/favourite-places': ok({ places: [] }),
      'PUT /v1/favourite-places': fail(409, 'favourite_limit_reached', 'You have a lot of saved places. Remove some to save a new one.'),
    });
    await renderHeart(true);

    await userEvent.setup().press(await screen.findByRole('button', SAVE));

    expect(await screen.findByRole('button', SAVE)).not.toBeSelected();
    expect(toast).toHaveBeenCalledWith('You have a lot of saved places. Remove some to save a new one.', expect.anything());
  });
});
