import { cleanup, render, screen } from '@testing-library/react-native';
import { Provider } from 'react-redux';
import { firstName, HomeHeader } from '../src/features/home/HomeHeader';
import type { SessionUser } from '../src/features/auth/authSlice';
import { makeAppStore, teardownAppStores } from '../testing/appHarness';
import { sessionChanged } from '../src/features/auth/authSlice';

async function renderHeader(session: SessionUser | null) {
  const store = makeAppStore(false);
  store.dispatch(sessionChanged(session));
  await render(
    <Provider store={store}>
      <HomeHeader locationLine="Mysore, India" />
    </Provider>,
  );
}

afterEach(async () => {
  await cleanup();
});
afterAll(teardownAppStores);

describe('HomeHeader greeting', () => {
  test('greets a signed-in user by first name', async () => {
    await renderHeader({ userId: 'u1', email: 'duffy@example.com', name: 'Duffy Diaz' });

    expect(screen.getByText('Hello, Duffy')).toBeOnTheScreen();
  });

  test('says just "Hello" when there is no name (email sign-in) and never guesses one from the email', async () => {
    await renderHeader({ userId: 'u1', email: 'duffy@example.com' });

    expect(screen.getByText('Hello')).toBeOnTheScreen();
    expect(screen.queryByText(/duffy/i)).toBeNull();
  });

  test('says just "Hello" when signed out', async () => {
    await renderHeader(null);

    expect(screen.getByText('Hello')).toBeOnTheScreen();
  });
});

describe('firstName', () => {
  test.each([
    ['Duffy Diaz', 'Duffy'],
    ['  Asha   Rao ', 'Asha'],
    ['Madonna', 'Madonna'],
    ['Zoë Müller', 'Zoë'],
    ['', null],
    ['   ', null],
    [null, null],
  ])('%j -> %j', (name, expected) => {
    expect(firstName(name)).toBe(expected);
  });
});
