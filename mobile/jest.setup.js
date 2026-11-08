/* global jest */
// The library's own Jest mock: fixed insets, because the real provider waits for native measurements.
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
