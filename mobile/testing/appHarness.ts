import { configureStore } from '@reduxjs/toolkit';
import { act, cleanup } from '@testing-library/react-native';
import { authReducer, sessionChanged } from '../src/features/auth/authSlice';
import { preferencesReducer } from '../src/features/profile/preferences';
import { api } from '../src/services/api';
import { catalogueApi } from '../src/services/catalogueApi';
import { mockBackend, type BackendMock, type BackendRoute } from './backendFetch';
import { mockCatalogue, type CatalogueRoutes } from './catalogueFetch';

function buildStore() {
  return configureStore({
    reducer: { [api.reducerPath]: api.reducer, [catalogueApi.reducerPath]: catalogueApi.reducer, auth: authReducer, preferences: preferencesReducer },
    middleware: getDefault => getDefault().concat(api.middleware, catalogueApi.middleware),
    // RTK batches on requestAnimationFrame by default, which would fire after the test ends.
    enhancers: getDefault => getDefault({ autoBatch: { type: 'tick' } }),
  });
}

type AppStore = ReturnType<typeof buildStore>;
const createdStores: AppStore[] = [];

/** A fresh store with auth and both APIs, as the app has, for rendering one screen. */
export function makeAppStore(signedIn = true): AppStore {
  const store = buildStore();
  store.dispatch(sessionChanged(signedIn ? { userId: 'u1', email: 'asha@example.com' } : null));
  createdStores.push(store);
  return store;
}

// RTK syncs subscription state on a 500 ms timer that resetApiState forgets but does not cancel.
const RTK_SUBSCRIPTION_SYNC_MS = 500;
const wait = (ms: number) => new Promise<void>(resolve => setTimeout(() => resolve(), ms));

/**
 * Call once in `afterAll` of any test file that uses makeAppStore. Unmounting a screen starts RTK's cache-removal
 * timers (the catalogue index is kept for an hour), and in CI Jest runs in one process that cannot exit until
 * they fire: the job hung until its time limit. Resetting each store clears them. Order matters, as in
 * appCatalogue.ts: unmount first (cleanup), then let RTK's sync timer fire, then reset.
 */
export async function teardownAppStores(): Promise<void> {
  await cleanup();
  await act(async () => {
    await wait(RTK_SUBSCRIPTION_SYNC_MS + 10);
    for (const store of createdStores.splice(0)) {
      store.dispatch(api.util.resetApiState());
      store.dispatch(catalogueApi.util.resetApiState());
    }
    await wait(0);
  });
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
