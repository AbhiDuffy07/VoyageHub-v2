import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { sendEmailCode, signOut, verifyEmailCode } from '../src/features/auth/authApi';
import { supabase } from '../src/services/supabase';

jest.mock('../src/services/supabase', () => ({
  supabase: { auth: { signInWithOtp: jest.fn(), verifyOtp: jest.fn(), signOut: jest.fn() } },
}));

const auth = supabase.auth as unknown as Record<'signInWithOtp' | 'verifyOtp' | 'signOut', jest.Mock>;

beforeEach(() => jest.resetAllMocks());
afterEach(() => jest.restoreAllMocks());

describe('sendEmailCode', () => {
  test('rejects a malformed email without calling Supabase', async () => {
    const result = await sendEmailCode('not-an-email');

    expect(result).toEqual({ ok: false, message: 'Enter a valid email address.' });
    expect(auth.signInWithOtp).not.toHaveBeenCalled();
  });

  test('asks Supabase for a code for the trimmed, lower-cased email', async () => {
    auth.signInWithOtp.mockResolvedValue({ error: null });

    const result = await sendEmailCode('  Abhay@Example.COM ');

    expect(result).toEqual({ ok: true });
    expect(auth.signInWithOtp).toHaveBeenCalledWith({ email: 'abhay@example.com', options: { shouldCreateUser: true } });
  });

  test('turns a rate-limit error into a plain message, never the raw text', async () => {
    auth.signInWithOtp.mockResolvedValue({ error: { code: 'over_email_send_rate_limit', message: 'SECRET internals' } });

    const result = await sendEmailCode('a@b.co');

    expect(result).toEqual({ ok: false, message: 'Too many codes requested. Wait a few minutes and try again.' });
  });

  test('says so when the network call throws', async () => {
    auth.signInWithOtp.mockRejectedValue(new TypeError('Network request failed'));

    const result = await sendEmailCode('a@b.co');

    expect(result).toEqual({ ok: false, message: "Can't reach VoyageHub. Check your connection and try again." });
  });
});

describe('offline, as supabase-js reports it', () => {
  // supabase-js returns (does not throw) this error when fetch fails; see auth-js fetch.js.
  test('a returned AuthRetryableFetchError gets the offline message, not the raw text', async () => {
    auth.signInWithOtp.mockResolvedValue({ error: { name: 'AuthRetryableFetchError', message: 'Failed to fetch' } });

    const result = await sendEmailCode('a@b.co');

    expect(result).toEqual({ ok: false, message: "Can't reach VoyageHub. Check your connection and try again." });
  });
});

describe('verifyEmailCode', () => {
  test('rejects a code that is not 6 digits without calling Supabase', async () => {
    const result = await verifyEmailCode('a@b.co', '12ab');

    expect(result).toEqual({ ok: false, message: 'Enter the 6-digit code from the email.' });
    expect(auth.verifyOtp).not.toHaveBeenCalled();
  });

  test('verifies the code as an email OTP', async () => {
    auth.verifyOtp.mockResolvedValue({ error: null });

    const result = await verifyEmailCode('A@b.co', ' 123456 ');

    expect(result).toEqual({ ok: true });
    expect(auth.verifyOtp).toHaveBeenCalledWith({ email: 'a@b.co', token: '123456', type: 'email' });
  });

  test('a wrong or expired code gets one plain message', async () => {
    auth.verifyOtp.mockResolvedValue({ error: { code: 'otp_expired', message: 'Token has expired or is invalid' } });

    const result = await verifyEmailCode('a@b.co', '123456');

    expect(result).toEqual({ ok: false, message: 'That code is wrong or has expired. Check it, or ask for a new one.' });
  });

  test('an unknown error gets a generic message', async () => {
    auth.verifyOtp.mockResolvedValue({ error: { code: 'weird', message: 'raw' } });

    const result = await verifyEmailCode('a@b.co', '123456');

    expect(result).toEqual({ ok: false, message: 'Something went wrong. Please try again.' });
  });
});

describe('signOut', () => {
  test('reports a failed sign-out instead of hiding it', async () => {
    auth.signOut.mockResolvedValue({ error: { code: 'x', message: 'raw' } });

    expect(await signOut()).toEqual({ ok: false, message: 'Something went wrong. Please try again.' });
  });

  test('signs out, and forgets the cached Google account', async () => {
    auth.signOut.mockResolvedValue({ error: null });
    const googleSignOut = jest.spyOn(GoogleSignin, 'signOut').mockResolvedValue(null);

    expect(await signOut()).toEqual({ ok: true });
    expect(googleSignOut).toHaveBeenCalledTimes(1);
  });

  test('ends the session everywhere by default, or only on this device when asked', async () => {
    auth.signOut.mockResolvedValue({ error: null });
    jest.spyOn(GoogleSignin, 'signOut').mockResolvedValue(null);

    await signOut();
    await signOut('local');

    expect(auth.signOut.mock.calls).toEqual([[{ scope: 'global' }], [{ scope: 'local' }]]);
  });

  test('still reports success when only the Google cache could not be cleared', async () => {
    auth.signOut.mockResolvedValue({ error: null });
    jest.spyOn(GoogleSignin, 'signOut').mockRejectedValue(new Error('native'));

    expect(await signOut()).toEqual({ ok: true });
  });

  test('keeps the Google account when the VoyageHub sign-out failed', async () => {
    auth.signOut.mockResolvedValue({ error: { code: 'x', message: 'raw' } });
    const googleSignOut = jest.spyOn(GoogleSignin, 'signOut');

    await signOut();

    expect(googleSignOut).not.toHaveBeenCalled();
  });
});
