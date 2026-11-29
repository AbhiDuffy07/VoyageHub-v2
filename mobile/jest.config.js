module.exports = {
  preset: '@react-native/jest-preset',
  // The preset's pattern, plus libraries that resolve to untranspiled ESM under the react-native condition.
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|@react-native-async-storage|@react-native-google-signin|react-native-reanimated|react-native-worklets|react-native-gesture-handler|@react-navigation|react-redux|@reduxjs|redux|redux-thunk|reselect|immer|@standard-schema)/)',
  ],
  moduleNameMapper: {
    // Tests never read the owner's real env.json.
    '^\\.\\./env\\.json$': '<rootDir>/__tests__/fixtures/env.test.json',
  },
  setupFiles: [
    '<rootDir>/jest.setup.js',
    // The library's own mock: replaces only its native module, so its real JS (cancel handling) runs in tests.
    '<rootDir>/node_modules/@react-native-google-signin/google-signin/jest/build/jest/setup.js',
  ],
};
