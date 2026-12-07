import { createAsyncStorage } from '@react-native-async-storage/async-storage';
import { configureStore } from '@reduxjs/toolkit';
import { Appearance } from 'react-native';
import {
  chooseHomeCurrency,
  chooseTheme,
  loadPreferences,
  preferencesReducer,
} from '../src/features/profile/preferences';

const storage = createAsyncStorage('voyagehub-prefs');
const makeStore = () => configureStore({ reducer: { preferences: preferencesReducer } });

beforeEach(async () => {
  await storage.clear();
  jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('preferences', () => {
  test('start as System theme and INR (India first)', () => {
    expect(makeStore().getState().preferences).toEqual({ theme: 'system', homeCurrency: 'INR' });
  });

  test('choosing Dark switches the app to dark and is remembered', async () => {
    const store = makeStore();

    await chooseTheme(store.dispatch, 'dark');

    expect(store.getState().preferences.theme).toBe('dark');
    expect(Appearance.setColorScheme).toHaveBeenCalledWith('dark');
    expect(await storage.getItem('theme')).toBe('dark');
  });

  test('choosing System hands the choice back to the phone', async () => {
    const store = makeStore();

    await chooseTheme(store.dispatch, 'system');

    expect(Appearance.setColorScheme).toHaveBeenCalledWith('unspecified');
  });

  test('choosing a home currency is remembered', async () => {
    const store = makeStore();

    await chooseHomeCurrency(store.dispatch, 'JPY');

    expect(store.getState().preferences.homeCurrency).toBe('JPY');
    expect(await storage.getItem('homeCurrency')).toBe('JPY');
  });

  test('a cold start restores both choices and re-applies the theme', async () => {
    await storage.setItem('theme', 'light');
    await storage.setItem('homeCurrency', 'EUR');
    const store = makeStore();

    await loadPreferences(store.dispatch);

    expect(store.getState().preferences).toEqual({ theme: 'light', homeCurrency: 'EUR' });
    expect(Appearance.setColorScheme).toHaveBeenCalledWith('light');
  });

  test('ignores stored values it does not recognise', async () => {
    await storage.setItem('theme', 'purple');
    await storage.setItem('homeCurrency', 'XYZ');
    const store = makeStore();

    await loadPreferences(store.dispatch);

    expect(store.getState().preferences).toEqual({ theme: 'system', homeCurrency: 'INR' });
  });

  test('when saving fails the choice still applies for this session and the user is told', async () => {
    const notify = jest.fn();
    jest.resetModules();
    jest.doMock('@react-native-async-storage/async-storage', () => ({
      createAsyncStorage: () => ({ getItem: jest.fn(), setItem: jest.fn().mockRejectedValue(new Error('disk full')) }),
    }));
    jest.doMock('../src/services/notify', () => ({ notify }));
    const isolated: typeof import('../src/features/profile/preferences') = require('../src/features/profile/preferences');
    const store = configureStore({ reducer: { preferences: isolated.preferencesReducer } });

    const saved = await isolated.chooseTheme(store.dispatch, 'dark');

    expect(saved).toBe(false);
    expect(store.getState().preferences.theme).toBe('dark');
    expect(notify).toHaveBeenCalledWith(expect.stringContaining('Could not save'));
  });
});
