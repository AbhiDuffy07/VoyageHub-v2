import { configureStore } from '@reduxjs/toolkit';
import { catalogueApi } from '../src/services/catalogueApi';
import jaipur from './fixtures/city-jaipur.json';
import index from './fixtures/index.json';
import { mockCatalogue, requestedUrls } from '../testing/catalogueFetch';

function makeStore() {
  return configureStore({
    reducer: { [catalogueApi.reducerPath]: catalogueApi.reducer },
    middleware: getDefault => getDefault().concat(catalogueApi.middleware),
    // RTK batches on requestAnimationFrame by default, which would fire after the test ends.
    enhancers: getDefault => getDefault({ autoBatch: { type: 'tick' } }),
  });
}

const [agra, , kochi] = index.cities;

describe('getCities', () => {
  test('never has more than a handful of shard downloads in flight (they must not crowd out the backend calls)', async () => {
    const shardCount = 40;
    let inFlight = 0;
    let peak = 0;
    const shards = Array.from({ length: shardCount }, (_, i) => ({ country_iso: null, file: `v1/index/s${i}.json`, cities: 1 }));
    globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      const name = url.replace('http://catalogue.test/', '');
      inFlight += 1;
      peak = Math.max(peak, inFlight);
      await new Promise<void>(resolve => setTimeout(resolve, 5));
      inFlight -= 1;
      const body =
        name === 'v1/index.json'
          ? { schema_version: 1, shards }
          : { schema_version: 1, cities: [{ ...agra, slug: name.replace('v1/index/', '').replace('.json', '') }] };
      return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
    }) as unknown as typeof fetch;

    const result = await makeStore().dispatch(catalogueApi.endpoints.getCities.initiate());

    expect(result.data).toHaveLength(shardCount);
    expect(peak).toBeLessThanOrEqual(6);
  });

  test('loads a flat index', async () => {
    const fetchMock = mockCatalogue({ 'v1/index.json': { status: 200, body: index } });

    const result = await makeStore().dispatch(catalogueApi.endpoints.getCities.initiate());

    expect(result.data?.map(c => c.slug)).toEqual(['agra', 'jaipur', 'kochi']);
    expect(requestedUrls(fetchMock)).toEqual(['http://catalogue.test/v1/index.json']);
  });

  test('never sends a sign-in token to the public catalogue', async () => {
    const fetchMock = mockCatalogue({ 'v1/index.json': { status: 200, body: index } });

    await makeStore().dispatch(catalogueApi.endpoints.getCities.initiate());

    const request = fetchMock.mock.calls[0][0] as Request;
    expect(request.headers.get('authorization')).toBeNull();
  });

  test('loads every shard of a sharded index and merges them', async () => {
    mockCatalogue({
      'v1/index.json': {
        status: 200,
        body: {
          schema_version: 1,
          shards: [
            { country_iso: 'IN', file: '/v1/index/in.json', cities: 1 },
            { country_iso: null, file: 'v1/index/unknown.json', cities: 1 },
          ],
        },
      },
      'v1/index/in.json': { status: 200, body: { schema_version: 1, cities: [agra] } },
      'v1/index/unknown.json': { status: 200, body: { schema_version: 1, cities: [kochi] } },
    });

    const result = await makeStore().dispatch(catalogueApi.endpoints.getCities.initiate());

    expect(result.data?.map(c => c.slug)).toEqual(['agra', 'kochi']);
  });

  test('lists a city only once when two shards both have it', async () => {
    mockCatalogue({
      'v1/index.json': {
        status: 200,
        body: {
          schema_version: 1,
          shards: [
            { country_iso: 'IN', file: 'v1/index/in.json', cities: 2 },
            { country_iso: null, file: 'v1/index/unknown.json', cities: 1 },
          ],
        },
      },
      'v1/index/in.json': { status: 200, body: { schema_version: 1, cities: [agra, kochi] } },
      'v1/index/unknown.json': { status: 200, body: { schema_version: 1, cities: [kochi] } },
    });

    const result = await makeStore().dispatch(catalogueApi.endpoints.getCities.initiate());

    expect(result.data?.map(c => c.slug)).toEqual(['agra', 'kochi']);
  });

  test('fails instead of hiding a shard that points to more shards', async () => {
    mockCatalogue({
      'v1/index.json': {
        status: 200,
        body: { schema_version: 1, shards: [{ country_iso: 'IN', file: 'v1/index/in.json', cities: 1 }] },
      },
      'v1/index/in.json': {
        status: 200,
        body: { schema_version: 1, shards: [{ country_iso: 'IN', file: 'v1/index/deeper.json', cities: 1 }] },
      },
    });

    const result = await makeStore().dispatch(catalogueApi.endpoints.getCities.initiate());

    expect(result.error).toEqual(expect.objectContaining({ status: 'CUSTOM_ERROR' }));
  });

  test('fails as a whole when one shard cannot be loaded, so no country silently goes missing', async () => {
    mockCatalogue({
      'v1/index.json': {
        status: 200,
        body: { schema_version: 1, shards: [{ country_iso: 'IN', file: '/v1/index/in.json', cities: 1 }] },
      },
      'v1/index/in.json': { status: 500 },
    });

    const result = await makeStore().dispatch(catalogueApi.endpoints.getCities.initiate());

    expect(result.error).toEqual(expect.objectContaining({ status: 500 }));
  });

  test('reports a file that does not match the published format as an error', async () => {
    mockCatalogue({ 'v1/index.json': { status: 200, body: { schema_version: 99 } } });

    const result = await makeStore().dispatch(catalogueApi.endpoints.getCities.initiate());

    expect(result.error).toEqual(expect.objectContaining({ status: 'CUSTOM_ERROR' }));
  });
});

describe('getCity', () => {
  test('loads one city file by its slug', async () => {
    const fetchMock = mockCatalogue({ 'v1/cities/jaipur.json': { status: 200, body: jaipur } });

    const result = await makeStore().dispatch(catalogueApi.endpoints.getCity.initiate('jaipur'));

    expect(result.data?.title).toBe('Jaipur');
    expect(requestedUrls(fetchMock)).toEqual(['http://catalogue.test/v1/cities/jaipur.json']);
  });

  test('keeps the 404 of a city that is not published', async () => {
    mockCatalogue({});

    const result = await makeStore().dispatch(catalogueApi.endpoints.getCity.initiate('atlantis'));

    expect(result.error).toEqual(expect.objectContaining({ status: 404 }));
  });

  test('treats the HTML page Cloudflare Pages serves for a missing file as "not published"', async () => {
    // Pages answers 200 with the site's landing page for any missing path (no 404.html in the site).
    globalThis.fetch = jest.fn(
      async () => new Response('<!doctype html><title>VoyageHub catalogue</title>', {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      }),
    ) as unknown as typeof fetch;

    const result = await makeStore().dispatch(catalogueApi.endpoints.getCity.initiate('atlantis'));

    expect(result.error).toEqual(expect.objectContaining({ status: 404 }));
  });

  test('never builds a URL from a slug that is not a catalogue slug', async () => {
    const fetchMock = mockCatalogue({});

    const result = await makeStore().dispatch(catalogueApi.endpoints.getCity.initiate('../index'));

    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.error).toEqual(expect.objectContaining({ status: 404 }));
  });
});

describe('getFeaturedCities', () => {
  const agraFile = { ...jaipur, slug: 'agra', title: 'Agra' };

  test('loads every listed city at once, in the order asked', async () => {
    const fetchMock = mockCatalogue({
      'v1/cities/jaipur.json': { status: 200, body: jaipur },
      'v1/cities/agra.json': { status: 200, body: agraFile },
    });

    const result = await makeStore().dispatch(catalogueApi.endpoints.getFeaturedCities.initiate(['jaipur', 'agra']));

    expect(result.data?.cities.map(c => c.slug)).toEqual(['jaipur', 'agra']);
    expect(result.data?.missing).toEqual([]);
    expect(requestedUrls(fetchMock)).toHaveLength(2);
  });

  test('shows the cities that loaded and names the ones that did not', async () => {
    mockCatalogue({ 'v1/cities/jaipur.json': { status: 200, body: jaipur } });

    const result = await makeStore().dispatch(catalogueApi.endpoints.getFeaturedCities.initiate(['jaipur', 'atlantis']));

    expect(result.data?.cities.map(c => c.slug)).toEqual(['jaipur']);
    expect(result.data?.missing).toEqual(['atlantis']);
  });

  test('is an error when no city loads at all (offline), so the screen can offer a retry', async () => {
    globalThis.fetch = jest.fn(async () => {
      throw new TypeError('Network request failed');
    }) as unknown as typeof fetch;

    const result = await makeStore().dispatch(catalogueApi.endpoints.getFeaturedCities.initiate(['jaipur', 'agra']));

    expect(result.error).toBeDefined();
  });
});
