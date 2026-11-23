import { authReducer, sessionChanged } from '../src/features/auth/authSlice';

describe('authSlice', () => {
  test('starts as loading until the first session event', () => {
    expect(authReducer(undefined, { type: 'init' })).toEqual({ status: 'loading', userId: null, email: null });
  });

  test('a session makes the user signed in, keeping only id and email', () => {
    const state = authReducer(undefined, sessionChanged({ userId: 'u1', email: 'a@b.co' }));

    expect(state).toEqual({ status: 'signedIn', userId: 'u1', email: 'a@b.co' });
  });

  test('no session makes the user signed out and clears the identity', () => {
    const signedIn = authReducer(undefined, sessionChanged({ userId: 'u1', email: 'a@b.co' }));

    expect(authReducer(signedIn, sessionChanged(null))).toEqual({ status: 'signedOut', userId: null, email: null });
  });
});
