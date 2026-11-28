import { configureStore } from '@reduxjs/toolkit';
import { waitFor } from '@testing-library/react-native';
import { api } from '../src/services/api';
import { backendApi } from '../src/services/backendApi';
import type { PlanDraftRequest, SavePlanRequest } from '../src/services/backendTypes';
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

const path = (request: Request) => `${request.method} ${new URL(request.url).pathname}`;

describe('plans and trips', () => {
  const draftRequest: PlanDraftRequest = { city: 'jaipur', days: 2, pace: 'standard', interests: ['food'] };
  const saveBody: SavePlanRequest = {
    ...draftRequest,
    plan: { days: [] },
    generated_by: { provider: 'rules', prompt_version: null },
    travellers: 2,
    budget_minor: 500000,
    budget_currency: 'INR',
  };

  test('createDraft posts only the four planning inputs, once per call', async () => {
    const backend = mockBackend({ 'POST /v1/plans/draft': ok({ days: [] }) });
    const store = makeStore();

    await store.dispatch(backendApi.endpoints.createDraft.initiate(draftRequest));

    expect(backend.requests().map(path)).toEqual(['POST /v1/plans/draft']);
    expect(await backend.requests()[0].json()).toEqual(draftRequest);
  });

  test('createDraft can be cancelled: the call ends with an AbortError the screen can recognise', async () => {
    mockBackend({
      'POST /v1/plans/draft': request =>
        new Promise((_resolve, reject) => request.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })))),
    });
    const store = makeStore();

    const pending = store.dispatch(backendApi.endpoints.createDraft.initiate(draftRequest));
    pending.abort();
    const result = await pending;

    expect(result.error).toEqual(expect.objectContaining({ name: 'AbortError' }));
  });

  test('savePlan sends the Idempotency-Key header and reuses it when given the same key', async () => {
    const backend = mockBackend({ 'POST /v1/plans': ok({ trip_id: 't1' }, 201) });
    const store = makeStore();

    await store.dispatch(backendApi.endpoints.savePlan.initiate({ body: saveBody, idempotencyKey: 'key-1' }));
    await store.dispatch(backendApi.endpoints.savePlan.initiate({ body: saveBody, idempotencyKey: 'key-1' }));

    expect(backend.requests().map(r => r.headers.get('idempotency-key'))).toEqual(['key-1', 'key-1']);
  });

  test('a successful save makes the trips list ask again', async () => {
    const backend = mockBackend({
      'GET /v1/trips/t1': ok({ trip: { id: 't1' }, days: [] }),
      'POST /v1/plans': ok({ trip_id: 't1' }, 201),
    });
    const store = makeStore();
    await store.dispatch(backendApi.endpoints.getTrip.initiate('t1'));

    await store.dispatch(backendApi.endpoints.savePlan.initiate({ body: saveBody, idempotencyKey: 'k' }));

    await waitFor(() => expect(backend.requests().filter(r => r.method === 'GET')).toHaveLength(2));
  });

  test('getTrip reads one trip by id, with the id URL-encoded', async () => {
    const backend = mockBackend({ 'GET /v1/trips/a%2Fb': ok({ trip: { id: 'a/b' }, days: [] }) });
    const store = makeStore();

    const result = await store.dispatch(backendApi.endpoints.getTrip.initiate('a/b'));

    expect(result.data?.trip.id).toBe('a/b');
    expect(backend.requests().map(path)).toEqual(['GET /v1/trips/a%2Fb']);
  });
});

describe('trips list', () => {
  const summary = (id: string) => ({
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
    created_at: '2026-11-27T10:00:00Z',
  });
  const loaded = (store: ReturnType<typeof makeStore>) =>
    backendApi.endpoints.getTrips.select(undefined)(store.getState()).data?.pages.flatMap(page => page.trips.map(t => t.id));

  test('asks for the first page without a cursor, then the next with the cursor it was given, and stops at the end', async () => {
    const backend = mockBackend({
      'GET /v1/trips?limit=20': ok({ trips: [summary('a')], next_cursor: 'c 1/2' }),
      'GET /v1/trips?limit=20&cursor=c%201%2F2': ok({ trips: [summary('b')], next_cursor: null }),
    });
    const store = makeStore();

    await store.dispatch(backendApi.endpoints.getTrips.initiate(undefined));
    expect(loaded(store)).toEqual(['a']);

    await store.dispatch(backendApi.endpoints.getTrips.initiate(undefined, { direction: 'forward' }));
    expect(loaded(store)).toEqual(['a', 'b']);

    const last = await store.dispatch(backendApi.endpoints.getTrips.initiate(undefined, { direction: 'forward' }));
    expect(last.hasNextPage).toBe(false);
    expect(backend.requests().map(path)).toEqual(['GET /v1/trips', 'GET /v1/trips']); // path only; the cursor is in the query
    expect(backend.requests().map(r => new URL(r.url).search)).toEqual(['?limit=20', '?limit=20&cursor=c%201%2F2']);
  });

  test('saving a trip makes the list ask again', async () => {
    const backend = mockBackend({
      'GET /v1/trips?limit=20': ok({ trips: [], next_cursor: null }),
      'POST /v1/plans': ok({ trip_id: 't1' }, 201),
    });
    const store = makeStore();
    await store.dispatch(backendApi.endpoints.getTrips.initiate(undefined));
    const body = { city: 'jaipur', days: 2, pace: 'standard', interests: [], plan: { days: [] }, generated_by: { provider: 'rules', prompt_version: null }, travellers: 1, budget_minor: 100000, budget_currency: 'INR' } as const;

    await store.dispatch(backendApi.endpoints.savePlan.initiate({ body: { ...body, interests: [], plan: { days: [] } }, idempotencyKey: 'k' }));

    await waitFor(() => expect(backend.requests().filter(r => r.method === 'GET')).toHaveLength(2));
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
