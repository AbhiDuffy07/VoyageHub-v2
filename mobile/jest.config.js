module.exports = {
  preset: '@react-native/jest-preset',
  // The preset's pattern, plus libraries that resolve to untranspiled ESM under the react-native condition.
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|@react-native-async-storage|@react-native-google-signin|@react-navigation|react-redux|@reduxjs|redux|redux-thunk|reselect|immer|@standard-schema)/)',
  ],
  // Lucide's react-native entry is .mjs, which the preset doesn't transform; its CommonJS build works as is.
  moduleNameMapper: {
    // Tests never read the owner's real env.json.
    '^\\.\\./env\\.json$': '<rootDir>/__tests__/fixtures/env.test.json',
    '^lucide-react-native$': '<rootDir>/node_modules/lucide-react-native/dist/cjs/lucide-react-native.js',
  },
  setupFiles: [
    '<rootDir>/jest.setup.js',
    // The library's own mock: replaces only its native module, so its real JS (cancel handling) runs in tests.
    '<rootDir>/node_modules/@react-native-google-signin/google-signin/jest/build/jest/setup.js',
  ],
};
