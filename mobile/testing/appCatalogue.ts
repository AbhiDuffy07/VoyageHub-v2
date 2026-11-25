import { act, cleanup } from '@testing-library/react-native';
import { catalogueApi } from '../src/services/catalogueApi';
import { store } from '../src/store';

/**
 * For tests that render the whole app (shared store): unmount first, then reset the catalogue cache.
 * The unmount starts RTK's cache-removal timers (up to an hour); the reset clears them, so Jest can exit.
 * The last 0 ms wait lets RTK's requestAnimationFrame batch (a 0 ms timer in Jest) run before teardown.
 */
export async function resetAppCatalogue(): Promise<void> {
  await act(async () => {
    // A short test can end while the city list is still loading; let it land before tearing down.
    await Promise.all(store.dispatch(catalogueApi.util.getRunningQueriesThunk()));
    cleanup();
    store.dispatch(catalogueApi.util.resetApiState());
    await new Promise<void>(resolve => setTimeout(() => resolve(), 0));
  });
}
