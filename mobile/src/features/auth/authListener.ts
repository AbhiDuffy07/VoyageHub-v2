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
    dispatch(sessionChanged(session ? { userId: session.user.id, email: session.user.email ?? null } : null));
  });
  return () => data.subscription.unsubscribe();
}
