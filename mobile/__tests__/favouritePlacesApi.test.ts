import { configureStore } from '@reduxjs/toolkit';
import { api } from '../src/services/api';
import { favouritePlacesApi, findSavedPlace, type PlaceRef } from '../src/services/favouritePlacesApi';
import type { SavedPlace } from '../src/services/backendTypes';
import { supabase } from '../src/services/supabase';
import { fail, mockBackend, ok } from '../testing/backendFetch';

jest.mock('../src/services/supabase', () => ({
  supabase: { auth: { getSession: jest.fn() } },
}));

const getSession = supabase.auth.getSession as unknown as jest.Mock;

function makeStore() {
  return configureStore({
    reducer: { [api.reducerPath]: api.reducer },
    middleware: getDefault => getDefault().concat(api.middleware),
    enhancers: getDefault => getDefault({ autoBatch: { type: 'tick' } }),
  });
}

const EIFFEL: PlaceRef = { citySlug: 'paris', key: 'see:eiffel', wikidataQid: 'Q243', name: 'Eiffel Tower' };
const AMBER: PlaceRef = { citySlug: 'jaipur', key: 'see:amber-fort', wikidataQid: null, name: 'Amber Fort' };

function row(place: PlaceRef, overrides: Partial<SavedPlace> = {}): SavedPlace {
  return {
    city_slug: place.citySlug,
    place_key: place.key,
    wikidata_qid: place.wikidataQid,
    place_name: place.name,
    created_at: '2026-11-29T10:00:00Z',
    ...overrides,
  };
}

const saved = (store: ReturnType<typeof makeStore>) =>
  favouritePlacesApi.endpoints.getFavouritePlaces.select()(store.getState()).data;

beforeEach(() => {
  getSession.mockResolvedValue({ data: { session: { access_token: 'tok' } } });
});

describe('findSavedPlace', () => {
  it('matches by QID first, even when the catalogue key has changed', () => {
    const rows = [row(EIFFEL, { place_key: 'see:old-eiffel-key' })];
    expect(findSavedPlace(rows, EIFFEL)?.place_key).toBe('see:old-eiffel-key');
  });

  it('matches by key when the place has no QID', () => {
    expect(findSavedPlace([row(AMBER)], AMBER)).toBeDefined();
  });

  it('never matches a row in another city, even with the same QID or key', () => {
    expect(findSavedPlace([row(EIFFEL, { city_slug: 'las-vegas' })], EIFFEL)).toBeUndefined();
  });

  it('does not match two different places that both have no QID', () => {
    expect(findSavedPlace([row(AMBER, { wikidata_qid: null })], { ...AMBER, key: 'see:hawa-mahal' })).toBeUndefined();
  });
});

describe('favourite places', () => {
  test('loads the saved places list', async () => {
    mockBackend({ 'GET /v1/favourite-places': ok({ places: [row(EIFFEL)] }) });
    const store = makeStore();

    await store.dispatch(favouritePlacesApi.endpoints.getFavouritePlaces.initiate());

    expect(saved(store)?.map(r => r.place_key)).toEqual(['see:eiffel']);
  });

  test('saving sends PUT with only the city and key, and shows the heart before the server answers', async () => {
    let answer: () => void = () => {};
    let sent: () => void = () => {};
    const putSent = new Promise<void>(resolve => (sent = resolve));
    const backend = mockBackend({
      'GET /v1/favourite-places': ok({ places: [] }),
      'PUT /v1/favourite-places': () =>
        new Promise(resolve => {
          answer = () => resolve(ok({ city_slug: 'paris', place_key: 'see:eiffel', wikidata_qid: 'Q243', favourite: true }));
          sent();
        }),
    });
    const store = makeStore();
    await store.dispatch(favouritePlacesApi.endpoints.getFavouritePlaces.initiate());

    const saving = store.dispatch(favouritePlacesApi.endpoints.setFavouritePlace.initiate({ place: EIFFEL, favourite: true }));
    await putSent;

    expect(findSavedPlace(saved(store) ?? [], EIFFEL)).toBeDefined();
    answer();
    await saving;
    const put = backend.requests().find(r => r.method === 'PUT');
    expect(await put?.json()).toEqual({ city_slug: 'paris', place_key: 'see:eiffel' });
  });

  test('takes the stored key from the answer when the same place was already saved under another key', async () => {
    mockBackend({
      'GET /v1/favourite-places': ok({ places: [] }),
      'PUT /v1/favourite-places': ok({ city_slug: 'paris', place_key: 'see:eiffel-old', wikidata_qid: 'Q243', favourite: true }),
    });
    const store = makeStore();
    await store.dispatch(favouritePlacesApi.endpoints.getFavouritePlaces.initiate());

    await store.dispatch(favouritePlacesApi.endpoints.setFavouritePlace.initiate({ place: EIFFEL, favourite: true }));

    expect(saved(store)?.map(r => r.place_key)).toEqual(['see:eiffel-old']);
  });

  test('un-saving sends DELETE with the QID, so a renamed place is removed too, and removes it at once', async () => {
    const backend = mockBackend({
      'GET /v1/favourite-places': ok({ places: [row(EIFFEL, { place_key: 'see:eiffel-old' })] }),
      'DELETE /v1/favourite-places?city_slug=paris&place_key=see%3Aeiffel&wikidata_qid=Q243': ok({
        city_slug: 'paris',
        place_key: 'see:eiffel',
        favourite: false,
      }),
    });
    const store = makeStore();
    await store.dispatch(favouritePlacesApi.endpoints.getFavouritePlaces.initiate());

    const result = await store.dispatch(favouritePlacesApi.endpoints.setFavouritePlace.initiate({ place: EIFFEL, favourite: false }));

    expect(result.error).toBeUndefined();
    expect(backend.requests().some(r => r.method === 'DELETE')).toBe(true);
    expect(saved(store)).toEqual([]);
  });

  test('a place with no QID is deleted by key only', async () => {
    const backend = mockBackend({
      'GET /v1/favourite-places': ok({ places: [row(AMBER)] }),
      'DELETE /v1/favourite-places?city_slug=jaipur&place_key=see%3Aamber-fort': ok({
        city_slug: 'jaipur',
        place_key: 'see:amber-fort',
        favourite: false,
      }),
    });
    const store = makeStore();
    await store.dispatch(favouritePlacesApi.endpoints.getFavouritePlaces.initiate());

    const result = await store.dispatch(favouritePlacesApi.endpoints.setFavouritePlace.initiate({ place: AMBER, favourite: false }));

    expect(result.error).toBeUndefined();
    expect(backend.requests().filter(r => r.method === 'DELETE')).toHaveLength(1);
  });

  test('puts the heart back when the server refuses (the save limit)', async () => {
    mockBackend({
      'GET /v1/favourite-places': ok({ places: [] }),
      'PUT /v1/favourite-places': fail(409, 'favourite_limit_reached'),
    });
    const store = makeStore();
    await store.dispatch(favouritePlacesApi.endpoints.getFavouritePlaces.initiate());

    const result = await store.dispatch(favouritePlacesApi.endpoints.setFavouritePlace.initiate({ place: EIFFEL, favourite: true }));

    expect(result.error).toEqual(expect.objectContaining({ code: 'favourite_limit_reached' }));
    expect(saved(store)).toEqual([]);
  });

  test('puts a removed place back when the DELETE fails', async () => {
    mockBackend({
      'GET /v1/favourite-places': ok({ places: [row(AMBER)] }),
      'DELETE /v1/favourite-places?city_slug=jaipur&place_key=see%3Aamber-fort': fail(503, 'database_unavailable'),
    });
    const store = makeStore();
    await store.dispatch(favouritePlacesApi.endpoints.getFavouritePlaces.initiate());

    await store.dispatch(favouritePlacesApi.endpoints.setFavouritePlace.initiate({ place: AMBER, favourite: false }));

    expect(saved(store)?.map(r => r.place_key)).toEqual(['see:amber-fort']);
  });
});
