module.exports = {
  preset: '@react-native/jest-preset',
  // The preset's pattern, plus libraries that resolve to untranspiled ESM under the react-native condition.
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|@react-navigation|react-redux|@reduxjs|redux|redux-thunk|reselect|immer|@standard-schema)/)',
  ],
  // Lucide's react-native entry is .mjs, which the preset doesn't transform; its CommonJS build works as is.
  moduleNameMapper: {
    '^lucide-react-native$': '<rootDir>/node_modules/lucide-react-native/dist/cjs/lucide-react-native.js',
  },
  setupFiles: ['<rootDir>/jest.setup.js'],
};
