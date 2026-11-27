import { configureStore } from '@reduxjs/toolkit';
import { waitFor } from '@testing-library/react-native';
import { api } from '../src/services/api';
import { backendApi } from '../src/services/backendApi';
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
    // RTK batches on requestAnimationFrame by default, which would fire after the test ends.
    enhancers: getDefault => getDefault({ autoBatch: { type: 'tick' } }),
  });
}

const favourites = (store: ReturnType<typeof makeStore>) =>
  backendApi.endpoints.getFavourites.select()(store.getState()).data?.map(f => f.city_slug);

beforeEach(() => {
  getSession.mockResolvedValue({ data: { session: { access_token: 'tok' } } });
});

describe('favourites', () => {
  test("loads the user's favourites, newest first as the server sends them", async () => {
    mockBackend({ 'GET /v1/favourites': ok({ favourites: [{ city_slug: 'jaipur', created_at: '2026-11-20T10:00:00Z' }] }) });
    const store = makeStore();

    await store.dispatch(backendApi.endpoints.getFavourites.initiate());

    expect(favourites(store)).toEqual(['jaipur']);
  });

  test('hearting a city sends PUT and shows it as a favourite before the server answers', async () => {
    let answer: () => void = () => {};
    let sent: () => void = () => {};
    const putSent = new Promise<void>(resolve => (sent = resolve));
    let saved: unknown[] = [];
    const backend = mockBackend({
      'GET /v1/favourites': () => ok({ favourites: saved }),
      'PUT /v1/favourites/agra': () =>
        new Promise(resolve => {
          answer = () => {
            saved = [{ city_slug: 'agra', created_at: '2026-11-26T10:00:00Z' }];
            resolve(ok({ city_slug: 'agra', favourite: true }));
          };
          sent();
        }),
    });
    const store = makeStore();
    await store.dispatch(backendApi.endpoints.getFavourites.initiate());

    const saving = store.dispatch(backendApi.endpoints.setFavourite.initiate({ slug: 'agra', favourite: true }));
    await putSent; // the server has the request but has not answered

    expect(favourites(store)).toEqual(['agra']);
    answer();
    await saving;
    expect(backend.requests().map(r => `${r.method} ${new URL(r.url).pathname}`)).toContain('PUT /v1/favourites/agra');
    expect(favourites(store)).toEqual(['agra']);
  });

  test('un-hearting sends DELETE and removes it at once', async () => {
    let saved: unknown[] = [{ city_slug: 'agra', created_at: '2026-11-20T10:00:00Z' }];
    const backend = mockBackend({
      'GET /v1/favourites': () => ok({ favourites: saved }),
      'DELETE /v1/favourites/agra': () => {
        saved = [];
        return ok({ city_slug: 'agra', favourite: false });
      },
    });
    const store = makeStore();
    await store.dispatch(backendApi.endpoints.getFavourites.initiate());

    await store.dispatch(backendApi.endpoints.setFavourite.initiate({ slug: 'agra', favourite: false }));

    expect(backend.requests().some(r => r.method === 'DELETE')).toBe(true);
    expect(favourites(store)).toEqual([]);
  });

  test('after a save, asks the server again so the list is the real one', async () => {
    let saved: unknown[] = [];
    const backend = mockBackend({
      'GET /v1/favourites': () => ok({ favourites: saved }),
      'PUT /v1/favourites/agra': () => {
        saved = [{ city_slug: 'agra', created_at: '2026-11-26T10:00:00Z' }];
        return ok({ city_slug: 'agra', favourite: true });
      },
    });
    const store = makeStore();
    await store.dispatch(backendApi.endpoints.getFavourites.initiate());

    await store.dispatch(backendApi.endpoints.setFavourite.initiate({ slug: 'agra', favourite: true }));

    await waitFor(() => expect(backend.requests().filter(r => r.method === 'GET')).toHaveLength(2));
    await waitFor(() => expect(favourites(store)).toEqual(['agra']));
  });

  test('puts the heart back the way it was when the server refuses', async () => {
    mockBackend({
      'GET /v1/favourites': ok({ favourites: [] }),
      'PUT /v1/favourites/agra': fail(404, 'not_found'),
    });
    const store = makeStore();
    await store.dispatch(backendApi.endpoints.getFavourites.initiate());

    const result = await store.dispatch(backendApi.endpoints.setFavourite.initiate({ slug: 'agra', favourite: true }));

    expect(result.error).toEqual(expect.objectContaining({ code: 'not_found' }));
    expect(favourites(store)).toEqual([]);
  });
});

describe('deleteAccount', () => {
  test('sends DELETE /v1/me with the typed confirmation the server requires', async () => {
    const backend = mockBackend({ 'DELETE /v1/me': ok({ deleted: true }) });
    const store = makeStore();

    const result = await store.dispatch(backendApi.endpoints.deleteAccount.initiate());

    expect(result.data).toEqual({ deleted: true });
    const request = backend.requests()[0];
    expect(await request.json()).toEqual({ confirm: 'DELETE' });
    expect(request.headers.get('authorization')).toBe('Bearer tok');
  });
});
