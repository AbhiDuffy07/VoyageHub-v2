import { startAuthListener } from '../src/features/auth/authListener';
import { sessionChanged } from '../src/features/auth/authSlice';
import { supabase } from '../src/services/supabase';

jest.mock('../src/services/supabase', () => ({
  supabase: { auth: { onAuthStateChange: jest.fn() } },
}));

const onAuthStateChange = supabase.auth.onAuthStateChange as unknown as jest.Mock;

beforeEach(() => onAuthStateChange.mockReset());

describe('startAuthListener', () => {
  test('dispatches the signed-in user, keeping only id and email', () => {
    const dispatch = jest.fn();
    onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: jest.fn() } } });
    startAuthListener(dispatch);

    const callback = onAuthStateChange.mock.calls[0][0];
    callback('SIGNED_IN', { access_token: 'secret', user: { id: 'u1', email: 'a@b.co' } });

    expect(dispatch).toHaveBeenCalledWith(sessionChanged({ userId: 'u1', email: 'a@b.co' }));
  });

  test('dispatches signed out when the session is gone', () => {
    const dispatch = jest.fn();
    onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: jest.fn() } } });
    startAuthListener(dispatch);

    onAuthStateChange.mock.calls[0][0]('SIGNED_OUT', null);

    expect(dispatch).toHaveBeenCalledWith(sessionChanged(null));
  });

  test('returns a function that unsubscribes', () => {
    const unsubscribe = jest.fn();
    onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe } } });

    startAuthListener(jest.fn())();

    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });
});
