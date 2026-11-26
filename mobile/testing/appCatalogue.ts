import { act, cleanup } from '@testing-library/react-native';
import { catalogueApi } from '../src/services/catalogueApi';
import { store } from '../src/store';

// RTK Query syncs subscription state on a 500 ms timer that resetApiState forgets but does not cancel.
const RTK_SUBSCRIPTION_SYNC_MS = 500;
const wait = (ms: number) => new Promise<void>(resolve => setTimeout(() => resolve(), ms));

/**
 * For tests that render the whole app (shared store): unmount first, then reset the catalogue cache.
 * The unmount starts RTK's cache-removal timers (up to an hour); the reset clears them, so Jest can exit.
 * RTK's subscription-sync timer is not cleared by the reset, so we let it fire (and its requestAnimationFrame
 * batch, a 0 ms timer in Jest) before the reset; otherwise it fires after teardown and Jest warns.
 * cleanup() must not run inside another act(): React would delay the unmount effects (RTK's unsubscribe,
 * which starts that timer) until the outer act ends, i.e. after the wait.
 */
export async function resetAppCatalogue(): Promise<void> {
  // A short test can end while the city list is still loading; let it land before tearing down.
  await act(async () => {
    await Promise.all(store.dispatch(catalogueApi.util.getRunningQueriesThunk()));
  });
  await cleanup();
  await act(async () => {
    await wait(RTK_SUBSCRIPTION_SYNC_MS + 10);
    store.dispatch(catalogueApi.util.resetApiState());
    await wait(0);
  });
}
