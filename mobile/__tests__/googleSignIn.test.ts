import { GoogleSignin, statusCodes } from '@react-native-google-signin/google-signin';
import { signInWithGoogle } from '../src/features/auth/googleSignIn';
import { supabase } from '../src/services/supabase';

jest.mock('../src/services/supabase', () => ({ supabase: { auth: { signInWithIdToken: jest.fn() } } }));
// A getter, because jest.mock is hoisted above this variable's declaration.
const mockConfig: { googleWebClientId: string | null } = { googleWebClientId: 'web-client-id' };
jest.mock('../src/config', () => ({
  get config() {
    return mockConfig;
  },
}));

const signInWithIdToken = supabase.auth.signInWithIdToken as unknown as jest.Mock;
const OFFLINE = "Can't reach VoyageHub. Check your connection and try again.";
const GENERIC = 'Something went wrong. Please try again.';

function googleReturns(idToken: string | null) {
  jest.spyOn(GoogleSignin, 'signIn').mockResolvedValue({
    type: 'success',
    data: { idToken, serverAuthCode: null, scopes: [], user: { id: 'g1', email: 'a@b.co', name: null, givenName: null, familyName: null, photo: null } },
  });
}

function googleThrows(code: string) {
  jest.spyOn(GoogleSignin, 'signIn').mockRejectedValue(Object.assign(new Error('native'), { code }));
}

beforeEach(() => {
  mockConfig.googleWebClientId = 'web-client-id';
  signInWithIdToken.mockReset();
  jest.spyOn(GoogleSignin, 'configure');
  jest.spyOn(GoogleSignin, 'hasPlayServices').mockResolvedValue(true);
});

afterEach(() => jest.restoreAllMocks());

describe('signInWithGoogle', () => {
  test('sends the Google ID token to Supabase and reports success', async () => {
    googleReturns('google-id-token');
    signInWithIdToken.mockResolvedValue({ error: null });

    const result = await signInWithGoogle();

    expect(result).toEqual({ ok: true });
    expect(GoogleSignin.configure).toHaveBeenCalledWith({ webClientId: 'web-client-id' });
    expect(signInWithIdToken).toHaveBeenCalledWith({ provider: 'google', token: 'google-id-token' });
  });

  test('says Google sign-in is not available when no web client ID is configured', async () => {
    mockConfig.googleWebClientId = null;
    const signIn = jest.spyOn(GoogleSignin, 'signIn');

    const result = await signInWithGoogle();

    expect(result).toEqual({ ok: false, message: "Google sign-in isn't available yet. Use your email instead." });
    expect(signIn).not.toHaveBeenCalled();
  });

  test('is quiet when the user closes the account picker', async () => {
    jest.spyOn(GoogleSignin, 'signIn').mockResolvedValue({ type: 'cancelled', data: null });

    expect(await signInWithGoogle()).toEqual({ ok: false, cancelled: true });
    expect(signInWithIdToken).not.toHaveBeenCalled();
  });

  test('is quiet when Google reports the cancel as an error code', async () => {
    googleThrows(statusCodes.SIGN_IN_CANCELLED);

    expect(await signInWithGoogle()).toEqual({ ok: false, cancelled: true });
  });

  test('is quiet when a sign-in is already in progress', async () => {
    googleThrows(statusCodes.IN_PROGRESS);

    expect(await signInWithGoogle()).toEqual({ ok: false, cancelled: true });
  });

  test('explains when Google Play services are missing or out of date', async () => {
    jest.spyOn(GoogleSignin, 'hasPlayServices').mockRejectedValue(
      Object.assign(new Error('native'), { code: statusCodes.PLAY_SERVICES_NOT_AVAILABLE }),
    );

    expect(await signInWithGoogle()).toEqual({
      ok: false,
      message: 'Google sign-in needs Google Play services. Update them, or use your email instead.',
    });
  });

  test('an unknown Google error gets the generic message, never the raw text', async () => {
    googleThrows('SOMETHING_ELSE');

    expect(await signInWithGoogle()).toEqual({ ok: false, message: GENERIC });
  });

  test('a success without an ID token is treated as a failure, not a sign-in', async () => {
    googleReturns(null);

    expect(await signInWithGoogle()).toEqual({ ok: false, message: GENERIC });
    expect(signInWithIdToken).not.toHaveBeenCalled();
  });

  test('a Supabase error gets a plain message', async () => {
    googleReturns('google-id-token');
    signInWithIdToken.mockResolvedValue({ error: { code: 'bad_jwt', message: 'raw internals' } });

    expect(await signInWithGoogle()).toEqual({ ok: false, message: GENERIC });
  });

  test('offline while talking to Supabase gets the offline message', async () => {
    googleReturns('google-id-token');
    signInWithIdToken.mockResolvedValue({ error: { name: 'AuthRetryableFetchError', message: 'Failed to fetch' } });

    expect(await signInWithGoogle()).toEqual({ ok: false, message: OFFLINE });
  });
});
