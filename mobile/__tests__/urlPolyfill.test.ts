// supabase-js sets URL.protocol when the client is created; React Native's built-in URL has a
// read-only protocol, so without the polyfill the app crashes on start. Jest runs on Node's URL,
// which allows it, so this checks the wiring: index.js must load the polyfill before the app.
const mockLoadOrder: string[] = [];

jest.mock('react-native-url-polyfill/auto', () => {
  mockLoadOrder.push('polyfill');
});
jest.mock('../src/App', () => {
  mockLoadOrder.push('app');
  return { __esModule: true, default: () => null };
});

test('index.js loads the URL polyfill before the app', () => {
  require('../index');

  expect(mockLoadOrder).toEqual(['polyfill', 'app']);
});
