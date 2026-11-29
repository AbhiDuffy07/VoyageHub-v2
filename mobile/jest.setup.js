/* global jest */
// The library's own Jest mock: fixed insets, because the real provider waits for native measurements.
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
// The library's in-memory mock, so the Supabase session storage needs no native module.
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest'));
// Reanimated and gesture-handler ship their own Jest mocks, so tests run without the native modules.
// Reanimated's own mock runs native setup under this preset and throws; see testing/reanimatedMock.js.
jest.mock('react-native-reanimated', () => require('./testing/reanimatedMock'));
require('react-native-gesture-handler/jestSetup');
// The location library is a native module; tests drive its callbacks through this mock.
jest.mock('@react-native-community/geolocation', () => ({
  getCurrentPosition: jest.fn(),
  setRNConfiguration: jest.fn(),
}));
