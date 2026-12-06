import { startAuthListener } from '../src/features/auth/authListener';
import { sessionChanged } from '../src/features/auth/authSlice';
import { api } from '../src/services/api';
import { supabase } from '../src/services/supabase';

jest.mock('../src/services/supabase', () => ({
  supabase: { auth: { onAuthStateChange: jest.fn() } },
}));

const onAuthStateChange = supabase.auth.onAuthStateChange as unknown as jest.Mock;

beforeEach(() => onAuthStateChange.mockReset());

describe('startAuthListener', () => {
  test('dispatches the signed-in user, keeping only id, email, name and sign-in method (never the token)', () => {
    const dispatch = jest.fn();
    onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: jest.fn() } } });
    startAuthListener(dispatch);

    const callback = onAuthStateChange.mock.calls[0][0];
    callback('SIGNED_IN', {
      access_token: 'secret',
      user: { id: 'u1', email: 'a@b.co', app_metadata: { provider: 'google' }, user_metadata: { full_name: ' Asha ', avatar_url: 'x' } },
    });

    expect(dispatch).toHaveBeenCalledWith(sessionChanged({ userId: 'u1', email: 'a@b.co', name: 'Asha', provider: 'google' }));
  });

  test('an email sign-in has no name, and a missing provider is null', () => {
    const dispatch = jest.fn();
    onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: jest.fn() } } });
    startAuthListener(dispatch);

    onAuthStateChange.mock.calls[0][0]('SIGNED_IN', { user: { id: 'u1', email: 'a@b.co' } });

    expect(dispatch).toHaveBeenCalledWith(sessionChanged({ userId: 'u1', email: 'a@b.co', name: null, provider: null }));
  });

  test('dispatches signed out when the session is gone', () => {
    const dispatch = jest.fn();
    onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: jest.fn() } } });
    startAuthListener(dispatch);

    onAuthStateChange.mock.calls[0][0]('SIGNED_OUT', null);

    expect(dispatch).toHaveBeenCalledWith(sessionChanged(null));
  });

  test('clears cached backend data on sign-out, so the next account never sees it', () => {
    const dispatch = jest.fn();
    onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: jest.fn() } } });
    startAuthListener(dispatch);
    const callback = onAuthStateChange.mock.calls[0][0];

    callback('TOKEN_REFRESHED', { user: { id: 'u1', email: null } });
    expect(dispatch).not.toHaveBeenCalledWith(api.util.resetApiState());

    callback('SIGNED_OUT', null);
    expect(dispatch).toHaveBeenCalledWith(api.util.resetApiState());
  });

  test('returns a function that unsubscribes', () => {
    const unsubscribe = jest.fn();
    onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe } } });

    startAuthListener(jest.fn())();

    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });
});
