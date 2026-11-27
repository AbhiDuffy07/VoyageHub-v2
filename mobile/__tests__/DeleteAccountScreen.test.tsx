import { configureStore } from '@reduxjs/toolkit';
import { render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { Provider } from 'react-redux';
import { signOut } from '../src/features/auth/authApi';
import { authReducer, sessionChanged } from '../src/features/auth/authSlice';
import { DeleteAccountScreen } from '../src/features/profile/DeleteAccountScreen';
import { api } from '../src/services/api';
import { supabase } from '../src/services/supabase';
import { fail, mockBackend, ok } from '../testing/backendFetch';

jest.mock('../src/services/supabase', () => ({ supabase: { auth: { getSession: jest.fn() } } }));
jest.mock('../src/features/auth/authApi');
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate }),
}));

const signOutMock = signOut as jest.MockedFunction<typeof signOut>;
const getSession = supabase.auth.getSession as unknown as jest.Mock;
const BUTTON = { name: 'Delete my account' };

async function renderScreen() {
  const store = configureStore({
    reducer: { [api.reducerPath]: api.reducer, auth: authReducer },
    middleware: getDefault => getDefault().concat(api.middleware),
    enhancers: getDefault => getDefault({ autoBatch: { type: 'tick' } }),
  });
  store.dispatch(sessionChanged({ userId: 'u1', email: 'asha@example.com' }));
  await render(
    <Provider store={store}>
      <DeleteAccountScreen />
    </Provider>,
  );
}

async function confirmAndDelete() {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Type DELETE to confirm'), 'DELETE');
  await user.press(screen.getByRole('button', BUTTON));
}

beforeEach(() => {
  jest.resetAllMocks();
  getSession.mockResolvedValue({ data: { session: { access_token: 'tok' } } });
  signOutMock.mockResolvedValue({ ok: true });
});

describe('DeleteAccountScreen', () => {
  test('says which account goes, and everything that goes with it', async () => {
    await renderScreen();

    expect(screen.getByText(/asha@example\.com/)).toBeOnTheScreen();
    expect(screen.getByText(/trips/i)).toBeOnTheScreen();
    expect(screen.getByText(/favourite/i)).toBeOnTheScreen();
    expect(screen.getByText(/can't be undone/i)).toBeOnTheScreen();
  });

  test('stays disabled until the confirmation reads exactly DELETE', async () => {
    const user = userEvent.setup();
    await renderScreen();
    const field = screen.getByLabelText('Type DELETE to confirm');

    expect(screen.getByRole('button', BUTTON)).toBeDisabled();
    await user.type(field, 'delete');
    expect(screen.getByRole('button', BUTTON)).toBeDisabled();
    await user.clear(field);
    await user.type(field, 'DELETE');
    expect(screen.getByRole('button', BUTTON)).toBeEnabled();
  });

  test('deletes once, then signs out on this device and goes to Home', async () => {
    const backend = mockBackend({ 'DELETE /v1/me': ok({ deleted: true }) });
    await renderScreen();

    await confirmAndDelete();

    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('MainTabs', { screen: 'Home' }));
    expect(backend.requests().filter(r => r.method === 'DELETE')).toHaveLength(1);
    expect(signOutMock).toHaveBeenCalledWith('local');
  });

  test('when the deletion could not be confirmed, says so and asks the user to sign in to check', async () => {
    mockBackend({ 'DELETE /v1/me': fail(502, 'account_delete_unconfirmed') });
    await renderScreen();

    await confirmAndDelete();

    expect(await screen.findByText("We couldn't confirm the deletion. Sign in again to check.")).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Sign in to check' }));
    expect(signOutMock).toHaveBeenCalledWith('local');
    expect(mockNavigate).toHaveBeenCalledWith('Login');
  });

  test('when the answer is lost on the way back, it may have worked: asks the user to sign in to check', async () => {
    mockBackend({
      'DELETE /v1/me': () => {
        throw new TypeError('Network request failed');
      },
    });
    await renderScreen();

    await confirmAndDelete();

    expect(await screen.findByText("We couldn't confirm the deletion. Sign in again to check.")).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Sign in to check' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', BUTTON)).toBeNull();
  });

  test('when the deletion failed, says nothing was deleted and keeps the user signed in', async () => {
    mockBackend({ 'DELETE /v1/me': fail(502, 'account_delete_failed') });
    await renderScreen();

    await confirmAndDelete();

    expect(await screen.findByText('Nothing was deleted. Try again.')).toBeOnTheScreen();
    expect(signOutMock).not.toHaveBeenCalled();
    expect(screen.getByRole('button', BUTTON)).toBeEnabled();
  });
});
