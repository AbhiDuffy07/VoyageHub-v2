/**
 * Replaces global fetch with fixed backend answers, keyed by "METHOD /path" ("GET /v1/favourites").
 * A route can also be a function, to answer differently per call or to wait on the abort signal.
 */
export interface BackendAnswer {
  status: number;
  body?: unknown;
  /** Sent as is: a string body is not JSON-encoded (for HTML error pages). */
  rawBody?: string;
  headers?: Record<string, string>;
}

export type BackendRoute = BackendAnswer | ((request: Request) => BackendAnswer | Promise<BackendAnswer>);

const BASE = 'http://api.test';

export interface BackendMock {
  fetch: jest.Mock;
  /** Every request sent, in order. */
  requests: () => Request[];
}

export function mockBackend(routes: Record<string, BackendRoute>): BackendMock {
  const fetchMock = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = toRequest(input, init);
    const path = request.url.startsWith(BASE) ? request.url.slice(BASE.length) : request.url;
    const route = routes[`${request.method} ${path}`];
    if (!route) {
      return new Response(JSON.stringify({ data: null, error: { code: 'not_found', message: 'No route.' } }), {
        status: 404,
        headers: { 'content-type': 'application/json' },
      });
    }
    const answer = typeof route === 'function' ? await route(request) : route;
    const json = answer.rawBody === undefined;
    return new Response(json ? JSON.stringify(answer.body ?? {}) : answer.rawBody, {
      status: answer.status,
      headers: { 'content-type': json ? 'application/json' : 'text/html', ...answer.headers },
    });
  });
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  return {
    fetch: fetchMock,
    requests: () => fetchMock.mock.calls.map(([input, init]) => toRequest(input, init)),
  };
}

function toRequest(input: RequestInfo | URL, init?: RequestInit): Request {
  return input instanceof Request ? input : new Request(String(input), init);
}

/** The backend's success envelope. */
export const ok = (data: unknown, status = 200): BackendAnswer => ({ status, body: { data, error: null } });

/** The backend's error envelope. */
export const fail = (status: number, code: string, message = 'Something went wrong.', headers?: Record<string, string>): BackendAnswer => ({
  status,
  body: { data: null, error: { code, message } },
  headers,
});
