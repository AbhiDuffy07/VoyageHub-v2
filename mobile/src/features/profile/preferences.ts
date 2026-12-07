import { createAsyncStorage } from '@react-native-async-storage/async-storage';
import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { Appearance } from 'react-native';
import { notify } from '../../services/notify';
import { CURRENCIES } from '../planner/budget';

export type ThemeChoice = 'system' | 'light' | 'dark';
export const THEME_CHOICES: readonly ThemeChoice[] = ['system', 'light', 'dark'];

export interface PreferencesState {
  theme: ThemeChoice;
  /** ISO code the Planner starts with. India first, until the user picks another. */
  homeCurrency: string;
}

const initialState: PreferencesState = { theme: 'system', homeCurrency: CURRENCIES[0].code };

const preferencesSlice = createSlice({
  name: 'preferences',
  initialState,
  reducers: {
    themeChosen: (state, action: PayloadAction<ThemeChoice>) => {
      state.theme = action.payload;
    },
    homeCurrencyChosen: (state, action: PayloadAction<string>) => {
      state.homeCurrency = action.payload;
    },
  },
});

export const preferencesReducer = preferencesSlice.reducer;
const { themeChosen, homeCurrencyChosen } = preferencesSlice.actions;

// Device-only settings (not account data), so they live in AsyncStorage, not in Supabase.
const storage = createAsyncStorage('voyagehub-prefs');
const THEME_KEY = 'theme';
const CURRENCY_KEY = 'homeCurrency';

type Dispatch = (action: ReturnType<typeof themeChosen> | ReturnType<typeof homeCurrencyChosen>) => unknown;

const isThemeChoice = (value: string | null): value is ThemeChoice => THEME_CHOICES.includes(value as ThemeChoice);
const isKnownCurrency = (value: string | null): value is string => CURRENCIES.some(currency => currency.code === value);

/** The Appearance override makes useColorScheme (and so every theme token) follow the choice; 'unspecified' gives it back to the phone. */
function applyTheme(choice: ThemeChoice): void {
  Appearance.setColorScheme(choice === 'system' ? 'unspecified' : choice);
}

async function save(key: string, value: string): Promise<boolean> {
  try {
    await storage.setItem(key, value);
    return true;
  } catch {
    notify('Could not save this setting on your phone. It will reset when you close the app.');
    return false;
  }
}

/** Applies the choice now; returns false when it could not be remembered. */
export async function chooseTheme(dispatch: Dispatch, choice: ThemeChoice): Promise<boolean> {
  dispatch(themeChosen(choice));
  applyTheme(choice);
  return save(THEME_KEY, choice);
}

export async function chooseHomeCurrency(dispatch: Dispatch, code: string): Promise<boolean> {
  dispatch(homeCurrencyChosen(code));
  return save(CURRENCY_KEY, code);
}

/** Cold start: restores what the user chose. An unreadable or unknown stored value just means the default. */
export async function loadPreferences(dispatch: Dispatch): Promise<void> {
  try {
    const [theme, currency] = await Promise.all([storage.getItem(THEME_KEY), storage.getItem(CURRENCY_KEY)]);
    if (isThemeChoice(theme)) {
      dispatch(themeChosen(theme));
      applyTheme(theme);
    }
    if (isKnownCurrency(currency)) {
      dispatch(homeCurrencyChosen(currency));
    }
  } catch {
    // The defaults are a safe state; nothing to tell the user at launch.
  }
}
