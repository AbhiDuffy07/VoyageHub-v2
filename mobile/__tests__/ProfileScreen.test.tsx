import { configureStore } from '@reduxjs/toolkit';
import { render, screen, userEvent } from '@testing-library/react-native';
import { Provider } from 'react-redux';
import { signOut } from '../src/features/auth/authApi';
import { authReducer, sessionChanged } from '../src/features/auth/authSlice';
import { ProfileScreen } from '../src/features/profile/ProfileScreen';

jest.mock('../src/services/supabase', () => ({ supabase: {} }));
jest.mock('../src/features/auth/authApi');
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate }),
}));

const signOutMock = signOut as jest.MockedFunction<typeof signOut>;

async function renderProfile(session: { userId: string; email: string } | null) {
  const store = configureStore({ reducer: { auth: authReducer } });
  store.dispatch(sessionChanged(session));
  await render(
    <Provider store={store}>
      <ProfileScreen />
    </Provider>,
  );
}

// Not resetAllMocks: it would also wipe the safe-area mock's insets that Screen reads.
beforeEach(() => {
  signOutMock.mockReset();
  mockNavigate.mockReset();
});

describe('ProfileScreen account section', () => {
  test('signed in: offers Delete account, which opens its own screen', async () => {
    const user = userEvent.setup();
    await renderProfile({ userId: 'u1', email: 'asha@example.com' });

    await user.press(screen.getByRole('button', { name: 'Delete account' }));

    expect(mockNavigate).toHaveBeenCalledWith('DeleteAccount');
  });

  test('signed out: does not offer Delete account', async () => {
    await renderProfile(null);

    expect(screen.queryByRole('button', { name: 'Delete account' })).toBeNull();
  });

  test('signed out: offers Sign in, which opens the Login modal', async () => {
    const user = userEvent.setup();
    await renderProfile(null);

    await user.press(screen.getByRole('button', { name: 'Sign in' }));

    expect(mockNavigate).toHaveBeenCalledWith('Login');
  });

  test('signed in: shows the email and a Sign out button that signs out', async () => {
    signOutMock.mockResolvedValue({ ok: true });
    const user = userEvent.setup();
    await renderProfile({ userId: 'u1', email: 'a@b.co' });

    expect(screen.getByText('a@b.co')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Sign out' }));

    expect(signOutMock).toHaveBeenCalledTimes(1);
  });

  test('signed in: shows a message when sign-out fails', async () => {
    signOutMock.mockResolvedValue({ ok: false, message: 'Something went wrong. Please try again.' });
    const user = userEvent.setup();
    await renderProfile({ userId: 'u1', email: 'a@b.co' });

    await user.press(screen.getByRole('button', { name: 'Sign out' }));

    expect(await screen.findByText('Something went wrong. Please try again.')).toBeOnTheScreen();
  });

  test('while the session is still loading, shows neither button', async () => {
    const store = configureStore({ reducer: { auth: authReducer } });
    await render(
      <Provider store={store}>
        <ProfileScreen />
      </Provider>,
    );

    expect(screen.queryByRole('button', { name: 'Sign in' })).not.toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Sign out' })).not.toBeOnTheScreen();
  });
});
