import { configureStore } from '@reduxjs/toolkit';
import { act, render, screen, userEvent } from '@testing-library/react-native';
import { Provider } from 'react-redux';
import { sendEmailCode, verifyEmailCode } from '../src/features/auth/authApi';
import { authReducer, sessionChanged } from '../src/features/auth/authSlice';
import { signInWithGoogle } from '../src/features/auth/googleSignIn';
import { LoginScreen } from '../src/features/auth/LoginScreen';

jest.mock('../src/services/supabase', () => ({ supabase: {} }));
jest.mock('../src/features/auth/authApi');
jest.mock('../src/features/auth/googleSignIn');
const mockGoBack = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ goBack: mockGoBack, canGoBack: () => true }),
}));

const send = sendEmailCode as jest.MockedFunction<typeof sendEmailCode>;
const verify = verifyEmailCode as jest.MockedFunction<typeof verifyEmailCode>;
const google = signInWithGoogle as jest.MockedFunction<typeof signInWithGoogle>;

async function renderLogin() {
  const store = configureStore({ reducer: { auth: authReducer } });
  await render(
    <Provider store={store}>
      <LoginScreen />
    </Provider>,
  );
  return store;
}

beforeEach(() => {
  jest.resetAllMocks();
});

describe('LoginScreen', () => {
  test('asks for the email first, then for the code once it is sent', async () => {
    send.mockResolvedValue({ ok: true });
    const user = userEvent.setup();
    await renderLogin();

    await user.type(screen.getByLabelText('Email address'), 'a@b.co');
    await user.press(screen.getByRole('button', { name: 'Send code' }));

    expect(send).toHaveBeenCalledWith('a@b.co');
    expect(await screen.findByLabelText('6-digit code')).toBeOnTheScreen();
    expect(screen.getByText(/We sent a code to a@b\.co/)).toBeOnTheScreen();
  });

  test('shows the plain error and stays on the email step when sending fails', async () => {
    send.mockResolvedValue({ ok: false, message: 'Enter a valid email address.' });
    const user = userEvent.setup();
    await renderLogin();

    await user.type(screen.getByLabelText('Email address'), 'nope');
    await user.press(screen.getByRole('button', { name: 'Send code' }));

    expect(await screen.findByText('Enter a valid email address.')).toBeOnTheScreen();
    expect(screen.queryByLabelText('6-digit code')).not.toBeOnTheScreen();
  });

  test('verifies the typed code against the email', async () => {
    send.mockResolvedValue({ ok: true });
    verify.mockResolvedValue({ ok: true });
    const user = userEvent.setup();
    await renderLogin();
    await user.type(screen.getByLabelText('Email address'), 'a@b.co');
    await user.press(screen.getByRole('button', { name: 'Send code' }));

    await user.type(await screen.findByLabelText('6-digit code'), '123456');
    await user.press(screen.getByRole('button', { name: 'Verify' }));

    expect(verify).toHaveBeenCalledWith('a@b.co', '123456');
  });

  test('shows a wrong-code error and keeps the code step open', async () => {
    send.mockResolvedValue({ ok: true });
    verify.mockResolvedValue({ ok: false, message: 'That code is wrong or has expired. Check it, or ask for a new one.' });
    const user = userEvent.setup();
    await renderLogin();
    await user.type(screen.getByLabelText('Email address'), 'a@b.co');
    await user.press(screen.getByRole('button', { name: 'Send code' }));

    await user.type(await screen.findByLabelText('6-digit code'), '000000');
    await user.press(screen.getByRole('button', { name: 'Verify' }));

    expect(await screen.findByText(/wrong or has expired/)).toBeOnTheScreen();
    expect(screen.getByLabelText('6-digit code')).toBeOnTheScreen();
  });

  test('goes back to where the user came from once they are signed in', async () => {
    const store = await renderLogin();

    await act(async () => {
      store.dispatch(sessionChanged({ userId: 'u1', email: 'a@b.co' }));
    });

    expect(mockGoBack).toHaveBeenCalledTimes(1);
  });

  test('offers Google sign-in and starts it when pressed', async () => {
    google.mockResolvedValue({ ok: true });
    const user = userEvent.setup();
    await renderLogin();

    await user.press(screen.getByRole('button', { name: 'Continue with Google' }));

    expect(google).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alert')).not.toBeOnTheScreen();
  });

  test('shows a Google sign-in failure as a plain message', async () => {
    google.mockResolvedValue({ ok: false, message: "Google sign-in isn't available yet. Use your email instead." });
    const user = userEvent.setup();
    await renderLogin();

    await user.press(screen.getByRole('button', { name: 'Continue with Google' }));

    expect(await screen.findByText("Google sign-in isn't available yet. Use your email instead.")).toBeOnTheScreen();
  });

  test('says nothing when the user cancels Google sign-in', async () => {
    google.mockResolvedValue({ ok: false, cancelled: true });
    const user = userEvent.setup();
    await renderLogin();

    await user.press(screen.getByRole('button', { name: 'Continue with Google' }));

    expect(google).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alert')).not.toBeOnTheScreen();
  });

  test('cannot start Google sign-in while an email code is being sent', async () => {
    send.mockReturnValue(new Promise(() => {}));
    const user = userEvent.setup();
    await renderLogin();

    await user.type(screen.getByLabelText('Email address'), 'a@b.co');
    await user.press(screen.getByRole('button', { name: 'Send code' }));
    await user.press(screen.getByRole('button', { name: 'Continue with Google' }));

    expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeDisabled();
    expect(google).not.toHaveBeenCalled();
  });

  test('hides Google sign-in on the code step', async () => {
    send.mockResolvedValue({ ok: true });
    const user = userEvent.setup();
    await renderLogin();

    await user.type(screen.getByLabelText('Email address'), 'a@b.co');
    await user.press(screen.getByRole('button', { name: 'Send code' }));
    await screen.findByLabelText('6-digit code');

    expect(screen.queryByRole('button', { name: 'Continue with Google' })).not.toBeOnTheScreen();
  });
});
