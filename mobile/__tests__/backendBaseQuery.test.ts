import type { BaseQueryApi } from '@reduxjs/toolkit/query';
import { backendBaseQuery } from '../src/services/api';
import { supabase } from '../src/services/supabase';
import { fail, mockBackend, ok } from '../testing/backendFetch';

jest.mock('../src/services/supabase', () => ({
  supabase: { auth: { getSession: jest.fn() } },
}));

const getSession = supabase.auth.getSession as unknown as jest.Mock;

function queryApi(): BaseQueryApi {
  return {
    signal: new AbortController().signal,
    abort: jest.fn(),
    dispatch: jest.fn(),
    getState: jest.fn(),
    extra: undefined,
    endpoint: 'test',
    type: 'query',
  };
}

beforeEach(() => {
  getSession.mockResolvedValue({ data: { session: { access_token: 'tok' } } });
});

describe('backendBaseQuery', () => {
  test('returns the data inside the success envelope', async () => {
    mockBackend({ 'GET /v1/favourites': ok({ favourites: [] }) });

    const result = await backendBaseQuery('/v1/favourites', queryApi(), {});

    expect(result).toEqual(expect.objectContaining({ data: { favourites: [] } }));
  });

  test("sends the user's access token", async () => {
    const backend = mockBackend({ 'GET /v1/favourites': ok({ favourites: [] }) });

    await backendBaseQuery('/v1/favourites', queryApi(), {});

    expect(backend.requests()[0].headers.get('authorization')).toBe('Bearer tok');
  });

  test('turns the error envelope into a BackendError with the code and message', async () => {
    mockBackend({ 'POST /v1/plans/draft': fail(422, 'destination_not_available', 'Not in VoyageHub yet.') });

    const result = await backendBaseQuery({ url: '/v1/plans/draft', method: 'POST', body: {} }, queryApi(), {});

    expect(result.error).toEqual({ status: 422, code: 'destination_not_available', message: 'Not in VoyageHub yet.', retryAfter: null });
  });

  test('reads Retry-After, in seconds, from a rate-limit answer', async () => {
    mockBackend({ 'POST /v1/plans/draft': fail(429, 'plan_limit_reached', 'Limit.', { 'Retry-After': '120' }) });

    const result = await backendBaseQuery({ url: '/v1/plans/draft', method: 'POST', body: {} }, queryApi(), {});

    expect(result.error).toEqual(expect.objectContaining({ code: 'plan_limit_reached', retryAfter: 120 }));
  });

  test('treats an error page that is not our envelope as internal_error, keeping the status', async () => {
    mockBackend({ 'GET /v1/favourites': { status: 502, rawBody: '<html>Bad gateway</html>' } });

    const result = await backendBaseQuery('/v1/favourites', queryApi(), {});

    expect(result.error).toEqual(expect.objectContaining({ status: 502, code: 'internal_error' }));
  });

  test('treats a success answer without the envelope as internal_error, never as data', async () => {
    mockBackend({ 'GET /v1/favourites': { status: 200, body: { favourites: [] } } });

    const result = await backendBaseQuery('/v1/favourites', queryApi(), {});

    expect(result.data).toBeUndefined();
    expect(result.error).toEqual(expect.objectContaining({ code: 'internal_error' }));
  });

  test('reports no connection as network_error', async () => {
    globalThis.fetch = jest.fn(() => Promise.reject(new TypeError('Network request failed'))) as unknown as typeof fetch;

    const result = await backendBaseQuery('/v1/favourites', queryApi(), {});

    expect(result.error).toEqual(expect.objectContaining({ status: 'FETCH_ERROR', code: 'network_error' }));
  });

  test('reports a cancelled request as aborted, not as a timeout or no connection', async () => {
    const controller = new AbortController();
    globalThis.fetch = jest.fn(() => {
      controller.abort();
      return Promise.reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
    }) as unknown as typeof fetch;

    const result = await backendBaseQuery('/v1/favourites', { ...queryApi(), signal: controller.signal }, {});

    expect(result.error).toEqual(expect.objectContaining({ code: 'aborted' }));
  });

  test('reports a request that runs past its timeout as timeout', async () => {
    // React Native's fetch (whatwg-fetch) rejects every abort as AbortError, the timeout's too.
    mockBackend({
      'POST /v1/plans/draft': () =>
        new Promise((_resolve, reject) => setTimeout(() => reject(Object.assign(new Error('Aborted'), { name: 'AbortError' })), 60)),
    });

    const result = await backendBaseQuery({ url: '/v1/plans/draft', method: 'POST', body: {}, timeout: 20 }, queryApi(), {});

    expect(result.error).toEqual(expect.objectContaining({ status: 'TIMEOUT_ERROR', code: 'timeout' }));
  });
});
