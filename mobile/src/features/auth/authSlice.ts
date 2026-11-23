import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

export interface AuthState {
  status: 'loading' | 'signedOut' | 'signedIn';
  userId: string | null;
  email: string | null;
}

export interface SessionUser {
  userId: string;
  email: string | null;
}

// Tokens stay inside the Supabase client; Redux only holds who is signed in.
const initialState: AuthState = { status: 'loading', userId: null, email: null };

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    sessionChanged: (_state, action: PayloadAction<SessionUser | null>) =>
      action.payload
        ? { status: 'signedIn', userId: action.payload.userId, email: action.payload.email }
        : { status: 'signedOut', userId: null, email: null },
  },
});

export const { sessionChanged } = authSlice.actions;
export const authReducer = authSlice.reducer;
