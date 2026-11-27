import { configureStore } from '@reduxjs/toolkit';
import { authReducer, sessionChanged } from '../src/features/auth/authSlice';
import { api } from '../src/services/api';
import { catalogueApi } from '../src/services/catalogueApi';
import { mockBackend, type BackendMock, type BackendRoute } from './backendFetch';
import { mockCatalogue, type CatalogueRoutes } from './catalogueFetch';

/** A fresh store with auth and both APIs, as the app has, for rendering one screen. */
export function makeAppStore(signedIn = true) {
  const store = configureStore({
    reducer: { [api.reducerPath]: api.reducer, [catalogueApi.reducerPath]: catalogueApi.reducer, auth: authReducer },
    middleware: getDefault => getDefault().concat(api.middleware, catalogueApi.middleware),
    // RTK batches on requestAnimationFrame by default, which would fire after the test ends.
    enhancers: getDefault => getDefault({ autoBatch: { type: 'tick' } }),
  });
  store.dispatch(sessionChanged(signedIn ? { userId: 'u1', email: 'asha@example.com' } : null));
  return store;
}

const CATALOGUE_HOST = 'http://catalogue.test/';

/** One fetch for both services: catalogue files by path, everything else to the backend routes. */
export function mockApp(backend: Record<string, BackendRoute>, catalogue: CatalogueRoutes): BackendMock {
  const backendMock = mockBackend(backend);
  const backendFetch = globalThis.fetch;
  mockCatalogue(catalogue);
  const catalogueFetch = globalThis.fetch;
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const target = url.startsWith(CATALOGUE_HOST) ? catalogueFetch : backendFetch;
    return target(input as RequestInfo, init);
  }) as typeof fetch;
  return backendMock;
}
