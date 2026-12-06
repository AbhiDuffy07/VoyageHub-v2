import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

export interface AuthState {
  status: 'loading' | 'signedOut' | 'signedIn';
  userId: string | null;
  email: string | null;
  /** The name Google gave, when signed in with Google; null otherwise. */
  name: string | null;
  /** How the user signed in ("google", "email"), from the session; null when unknown. */
  provider: string | null;
}

export interface SessionUser {
  userId: string;
  email: string | null;
  name?: string | null;
  provider?: string | null;
}

// Tokens stay inside the Supabase client; Redux only holds who is signed in.
const initialState: AuthState = { status: 'loading', userId: null, email: null, name: null, provider: null };

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    sessionChanged: (_state, action: PayloadAction<SessionUser | null>) =>
      action.payload
        ? {
            status: 'signedIn',
            userId: action.payload.userId,
            email: action.payload.email,
            name: action.payload.name ?? null,
            provider: action.payload.provider ?? null,
          }
        : { status: 'signedOut', userId: null, email: null, name: null, provider: null },
  },
});

export const { sessionChanged } = authSlice.actions;
export const authReducer = authSlice.reducer;
