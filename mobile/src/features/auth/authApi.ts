import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { supabase } from '../../services/supabase';

export type AuthResult = { ok: true } | { ok: false; message: string };

export const MESSAGES = {
  badEmail: 'Enter a valid email address.',
  badCode: 'Enter the 6-digit code from the email.',
  wrongCode: 'That code is wrong or has expired. Check it, or ask for a new one.',
  tooMany: 'Too many codes requested. Wait a few minutes and try again.',
  offline: "Can't reach VoyageHub. Check your connection and try again.",
  generic: 'Something went wrong. Please try again.',
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CODE_PATTERN = /^\d{6}$/;

interface AuthLikeError {
  code?: string;
  name?: string;
}

// Supabase's raw error text is never shown (CLAUDE.md); only these plain messages reach the screen.
function messageFor(error: AuthLikeError): string {
  switch (error.code) {
    case 'otp_expired':
      return MESSAGES.wrongCode;
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return MESSAGES.tooMany;
    case 'email_address_invalid':
      return MESSAGES.badEmail;
    default:
      return error.name === 'AuthRetryableFetchError' ? MESSAGES.offline : MESSAGES.generic;
  }
}

export async function run(call: () => Promise<{ error: AuthLikeError | null }>): Promise<AuthResult> {
  try {
    const { error } = await call();
    return error ? { ok: false, message: messageFor(error) } : { ok: true };
  } catch {
    // supabase-js returns auth errors; it only throws when fetch itself fails, i.e. no network.
    return { ok: false, message: MESSAGES.offline };
  }
}

const normaliseEmail = (email: string) => email.trim().toLowerCase();

export async function sendEmailCode(email: string): Promise<AuthResult> {
  const clean = normaliseEmail(email);
  if (!EMAIL_PATTERN.test(clean)) {
    return { ok: false, message: MESSAGES.badEmail };
  }
  return run(() => supabase.auth.signInWithOtp({ email: clean, options: { shouldCreateUser: true } }));
}

export async function verifyEmailCode(email: string, code: string): Promise<AuthResult> {
  const token = code.trim();
  if (!CODE_PATTERN.test(token)) {
    return { ok: false, message: MESSAGES.badCode };
  }
  return run(() => supabase.auth.verifyOtp({ email: normaliseEmail(email), token, type: 'email' }));
}

/** 'local' only clears this device: for after account deletion, when there is no server session left to end. */
export async function signOut(scope: 'global' | 'local' = 'global'): Promise<AuthResult> {
  const result = await run(() => supabase.auth.signOut({ scope }));
  if (result.ok) {
    try {
      // Forget the cached Google account, so the next "Continue with Google" shows the picker instead of reusing it.
      await GoogleSignin.signOut();
    } catch {
      // The VoyageHub session is already gone, which is what signing out means; a stale Google cache is not worth an error.
    }
  }
  return result;
}
