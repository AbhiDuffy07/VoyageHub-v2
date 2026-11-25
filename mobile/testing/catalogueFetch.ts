/** Replaces global fetch with fixed catalogue answers, keyed by the path after the base URL ("v1/index.json"). */
export type CatalogueRoutes = Record<string, { status: number; body?: unknown }>;

const BASE = 'http://catalogue.test/';

export function mockCatalogue(routes: CatalogueRoutes): jest.Mock {
  const fetchMock = jest.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const route = url.startsWith(BASE) ? routes[url.slice(BASE.length)] : undefined;
    if (!route) {
      return new Response('not found', { status: 404 });
    }
    return new Response(JSON.stringify(route.body ?? {}), {
      status: route.status,
      headers: { 'content-type': 'application/json' },
    });
  });
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

export function requestedUrls(fetchMock: jest.Mock): string[] {
  return fetchMock.mock.calls.map(([input]) => (typeof input === 'string' ? input : input.url));
}
