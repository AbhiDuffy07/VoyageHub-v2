import { api } from '../../services/api';
import { supabase } from '../../services/supabase';
import { sessionChanged } from './authSlice';

type Dispatch = (action: ReturnType<typeof sessionChanged> | ReturnType<typeof api.util.resetApiState>) => unknown;

/** Mirrors Supabase's session into Redux. It fires once at start with the stored session, so 'loading' always ends. */
export function startAuthListener(dispatch: Dispatch): () => void {
  const { data } = supabase.auth.onAuthStateChange((_event, session) => {
    if (!session) {
      dispatch(api.util.resetApiState()); // one user's favourites and trips never show to the next account
    }
    dispatch(sessionChanged(session ? sessionUser(session.user) : null));
  });
  return () => data.subscription.unsubscribe();
}

/** Who is signed in, for the screens. The name and sign-in method are for Profile only (never used for access). */
function sessionUser(user: { id: string; email?: string; app_metadata?: { provider?: string }; user_metadata?: Record<string, unknown> }) {
  const name = user.user_metadata?.full_name ?? user.user_metadata?.name;
  return {
    userId: user.id,
    email: user.email ?? null,
    name: typeof name === 'string' && name.trim() ? name.trim() : null,
    provider: user.app_metadata?.provider ?? null,
  };
}
