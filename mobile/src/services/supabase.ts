import { createAsyncStorage } from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';
import { config } from '../config';

// shortcut: the session sits in AsyncStorage, which is unencrypted (inside the app's private
// storage, and allowBackup is off). Swap in Keychain-backed storage here before public launch.
export const supabase = createClient(config.supabaseUrl, config.supabasePublishableKey, {
  auth: {
    storage: createAsyncStorage('voyagehub-auth'),
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Refresh tokens only while the app is in the foreground (Supabase's React Native guidance).
function syncAutoRefresh(state: string) {
  if (state === 'active') {
    supabase.auth.startAutoRefresh();
  } else {
    supabase.auth.stopAutoRefresh();
  }
}
if (AppState.currentState === 'active') {
  supabase.auth.startAutoRefresh();
}
AppState.addEventListener('change', syncAutoRefresh);
