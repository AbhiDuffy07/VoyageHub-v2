import { GoogleSignin, isErrorWithCode, isSuccessResponse, statusCodes } from '@react-native-google-signin/google-signin';
import { config } from '../../config';
import { supabase } from '../../services/supabase';
import { MESSAGES, run, type AuthResult } from './authApi';

/** Cancelled is its own result: the user closed the picker on purpose, so the screen shows nothing. */
export type GoogleSignInResult = AuthResult | { ok: false; cancelled: true };

const CANCELLED = { ok: false, cancelled: true } as const;
const GOOGLE_MESSAGES = {
  notSetUp: "Google sign-in isn't available yet. Use your email instead.",
  playServices: 'Google sign-in needs Google Play services. Update them, or use your email instead.',
};

function googleFailure(error: unknown): GoogleSignInResult {
  if (isErrorWithCode(error)) {
    switch (error.code) {
      case statusCodes.SIGN_IN_CANCELLED:
      case statusCodes.IN_PROGRESS:
        return CANCELLED;
      case statusCodes.PLAY_SERVICES_NOT_AVAILABLE:
        return { ok: false, message: GOOGLE_MESSAGES.playServices };
    }
  }
  return { ok: false, message: MESSAGES.generic };
}

/** Native Google account picker, then Supabase signInWithIdToken. The auth listener picks up the new session. */
export async function signInWithGoogle(): Promise<GoogleSignInResult> {
  const webClientId = config.googleWebClientId;
  if (!webClientId) {
    return { ok: false, message: GOOGLE_MESSAGES.notSetUp };
  }
  let idToken: string | null;
  try {
    // The Web client ID makes Google issue an ID token whose audience Supabase accepts.
    GoogleSignin.configure({ webClientId });
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const response = await GoogleSignin.signIn();
    if (!isSuccessResponse(response)) {
      return CANCELLED;
    }
    idToken = response.data.idToken;
  } catch (error) {
    return googleFailure(error);
  }
  if (!idToken) {
    return { ok: false, message: MESSAGES.generic };
  }
  const token = idToken;
  return run(() => supabase.auth.signInWithIdToken({ provider: 'google', token }));
}
